// src/renderer/src/hooks/useCanvasChatIntegration.ts
import { useEffect, useCallback, useRef, useState } from 'react'
import { useCanvasModeStore } from '@/stores/useCanvasModeStore'
import { useCanvasStore } from '@/stores'
import { detectCodeInMessage, shouldSuggestCanvas, getBestCodeSuggestion } from '@/utils/codeDetection'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'
import CanvasFeatureFlags from '@/utils/canvasFeatureFlags'

import { Message } from '@/types/chat';

interface CanvasIntegrationOptions {
  enableAutoTrigger: boolean
  enableContextSharing: boolean
  enableCodeSuggestions: boolean
  securityLevel: 'strict' | 'standard' | 'permissive'
}

/**
 * Canvas-Chat Integration Hook
 * Provides bidirectional integration between chat and Canvas mode
 * Handles auto-triggering, context sharing, and code suggestions
 */
interface AnalysisResult {
  handled: boolean
  files: Array<{ path: string; content: string; language: string }>
  narration: string // Fences stripped
}

// Enhanced idempotency guard with TTL-based cleanup
class MessageHandlerCache {
  private cache = new Map<string, number>()
  private readonly TTL = 1000 * 60 * 60 // 1 hour TTL
  private readonly MAX_SIZE = 1000
  private cleanupTimer: NodeJS.Timeout | null = null

  constructor() {
    this.startCleanup()
  }

  has(messageId: string): boolean {
    const timestamp = this.cache.get(messageId)
    if (!timestamp) return false
    
    // Check if expired
    if (Date.now() - timestamp > this.TTL) {
      this.cache.delete(messageId)
      return false
    }
    return true
  }

  add(messageId: string): void {
    // Implement simple LRU by removing oldest entries when at capacity
    if (this.cache.size >= this.MAX_SIZE) {
      const firstKey = this.cache.keys().next().value
      if (firstKey) this.cache.delete(firstKey)
    }
    this.cache.set(messageId, Date.now())
  }

  private startCleanup(): void {
    // Clean up expired entries every 10 minutes
    this.cleanupTimer = setInterval(() => {
      const now = Date.now()
      for (const [messageId, timestamp] of this.cache.entries()) {
        if (now - timestamp > this.TTL) {
          this.cache.delete(messageId)
        }
      }
    }, 1000 * 60 * 10)
  }

  clear(): void {
    this.cache.clear()
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }
  }
}

// Global instance with automatic cleanup
const handledMessages = new MessageHandlerCache()

/**
 * Canvas Pipeline V2 - Chat Integration Hook
 * ONE analyzer that pulls live flags via getState() to avoid stale closures
 */
export const useCanvasChatIntegration = () => {
  
  // Helper: Check if message has complete fenced blocks
  const hasCompleteFencedBlocks = useCallback((content: string): boolean => {
    const fenceMatches = content.match(/```[\s\S]*?```/g)
    return fenceMatches !== null && fenceMatches.length > 0
  }, [])
  
  // Helper: Extract narration (content without fenced blocks)
  const extractNarration = useCallback((content: string): string => {
    return content.replace(/```[\s\S]*?```/g, '').trim()
  }, [])
  
  // Main Canvas integration function - single decision point
  const processMessageForCanvas = useCallback(async (
    message: string,
    messageId: string,
    conversationId: string
  ): Promise<AnalysisResult | null> => {
    
    // Idempotency check
    if (handledMessages.has(messageId)) {
      console.log(`Canvas: Message ${messageId} already processed`)
      return null
    }
    
    try {
      // Step 1: Parse message using standalone analyzer
      const { analyzeMessageForCanvas } = await import('@/utils/standaloneCanvasAnalyzer')
      const analysis = await analyzeMessageForCanvas(message, messageId)
      
      if (!analysis?.handled) {
        return null
      }
      
      // Step 2: Ensure Canvas session
      const canvasStore = useCanvasStore.getState()
      await canvasStore.startSession(conversationId)
      
      // Step 3: Register paths for each block
      const files: Array<{ path: string; content: string; language: string }> = []
      
      for (const block of analysis.blocks) {
        const path = canvasStore.registerPath({
          language: block.language,
          hint: block.hint
        })
        
        files.push({
          path,
          content: block.content,
          language: block.language
        })
      }
      
      // Step 4: Write files to Canvas
      const finalCanvasState = useCanvasStore.getState()
      if (finalCanvasState.fileId) {
        await useCanvasStore.getState().canvasWriteFiles({
          fileId: finalCanvasState.fileId,
          files
        })
      }
      
      // Step 5: Mark as handled
      handledMessages.add(messageId)
      
      // Step 6: Store debug info
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
        window.__lastCanvasWrite = {
          messageId,
          files,
          timestamp: Date.now()
        }
      }
      
      return {
        handled: true,
        files,
        narration: analysis.narration
      }
      
    } catch (error) {
      console.error('Canvas processing failed:', error)
      return null
    }
  }, [])
  
  // Helper: Extract code blocks with metadata
  const extractCodeBlocks = useCallback((content: string) => {
    const blocks: Array<{ content: string; language: string; confidence: number }> = []
    const fenceRegex = /```(\w+)?\n?([\s\S]*?)```/g; // Fixed for downlevelIteration
    
    // Use exec loop instead of for..of to avoid downlevelIteration
    
    let match
    
    while ((match = fenceRegex.exec(content)) !== null) {
      const language = match[1] || 'text'
      const code = match[2] || ''
      
      // Compute confidence based on language and content
      let confidence = 0.3 // Base confidence
      
      if (language && language !== 'text') {
        confidence += 0.4 // Has explicit language
      }
      
      if (code.length > 50) {
        confidence += 0.2 // Substantial content
      }
      
      if (code.includes('function') || code.includes('class') || code.includes('import')) {
        confidence += 0.1 // Code patterns
      }
      
      blocks.push({
        content: code,
        language,
        confidence: Math.min(1.0, confidence)
      })
    }
    
    return blocks
  }, [])
  
  // Helper: Create file path from language
  const createFilePath = useCallback((language: string, index: number = 0): string => {
    const extensions: Record<string, string> = {
      javascript: 'js',
      typescript: 'ts', 
      python: 'py',
      java: 'java',
      html: 'html',
      css: 'css',
      json: 'json',
      xml: 'xml',
      sql: 'sql',
      bash: 'sh',
      shell: 'sh',
      text: 'txt'
    }
    
    const ext = extensions[language.toLowerCase()] || 'txt'
    const suffix = index > 0 ? `-${index + 1}` : ''
    return `code${suffix}.${ext}`
  }, [])
  
  // Main analyzer function - pulls live flags via getState()
  const analyzeMessageForCanvas = useCallback(async (
    message: string, 
    messageId: string
  ): Promise<AnalysisResult | null> => {
    
    // Canvas Pipeline V2: Check feature flags first
    if (!CanvasFeatureFlags.canvasV2Available) {
      console.log('Canvas Pipeline V2 disabled by feature flag')
      return null
    }
    
    if (!CanvasFeatureFlags.autoTriggerEnabled) {
      console.log('Canvas auto-trigger disabled by feature flag')
      return null
    }
    
    // CRITICAL: Pull live flags via getState() - no closure dependencies
    const { autoTriggerEnabled, autoTriggerThreshold } = useCanvasModeStore.getState()
    const canvasStore = useCanvasStore.getState()
    
    // Early exit if auto-trigger disabled
    if (!autoTriggerEnabled) {
      return null
    }
    
    // Detect complete triple fences only
    if (!hasCompleteFencedBlocks(message)) {
      return null
    }
    
    // Extract and analyze code blocks
    const codeBlocks = extractCodeBlocks(message)
    if (codeBlocks.length === 0) {
      return null
    }
    
    // Compute highest confidence
    const highestConfidence = Math.max(...codeBlocks.map(block => block.confidence))
    
    // Check threshold
    if (highestConfidence < autoTriggerThreshold) {
      return null
    }
    
    // Emit telemetry
    if (window.__telemetry) {
      const startTime = performance.now()
      const analysisMs = performance.now() - startTime
      window.__telemetry.emit('canvas_analysis', {
        confidence: highestConfidence,
        handled: true,
        analysisMs
      })
    }
    
    try {
      // Prepare files for Canvas
      const files = codeBlocks.map((block, index) => ({
        path: createFilePath(block.language, index),
        content: block.content,
        language: block.language
      }))
      
      // Canvas operations
      canvasStore.setInFlight(true)
      const operationStart = performance.now()
      
      let result
      if (!canvasStore.fileId) {
        // CREATE: New artifact
        canvasStore.setPendingCreate(true)
        result = await useCanvasStore.getState().canvasOpenOrCreate({
          content: files[0].content,
          language: files[0].language
        })
        
        if (result.success && result.data?.fileId) {
          canvasStore.setFileId(result.data.fileId)
          canvasStore.openCanvas(result.data.fileId)
          
          // Emit telemetry
          if (window.__telemetry) {
            const createMs = performance.now() - operationStart
            window.__telemetry.emit('canvas_create', { files: files.length, createMs })
          }
        }
      } else {
        // UPDATE/REWRITE: Existing artifact
        result = await useCanvasStore.getState().canvasWriteFiles(files)
        
        if (result.success) {
          // Emit telemetry  
          if (window.__telemetry) {
            const writeMs = performance.now() - operationStart
            window.__telemetry.emit('canvas_write', { files: files.length, writeMs })
          }
        }
      }
      
      if (!result.success) {
        // Emit error telemetry
        if (window.__telemetry) {
          window.__telemetry.emit('canvas_write_error', {
            error: result.error,
            fileId: canvasStore.fileId
          })
        }
        
        console.error('Canvas operation failed:', result.error)
        return null
      }
      
      // Update dev taps
      if (process.env.NODE_ENV === 'development') {
        window.__lastCanvasWrite = {
          fileId: canvasStore.fileId,
          files,
          timestamp: Date.now()
        }
      }
      
      // Return analysis result
      return {
        handled: true,
        files,
        narration: extractNarration(message)
      }
      
    } catch (error) {
      console.error('Canvas analyzer error:', error)
      
      // Emit error telemetry
      if (window.__telemetry) {
        window.__telemetry.emit('canvas_write_error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          fileId: canvasStore.fileId
        })
      }
      
      return null
    } finally {
      canvasStore.setInFlight(false)
      canvasStore.setPendingCreate(false)
    }
  }, [hasCompleteFencedBlocks, extractCodeBlocks, extractNarration, createFilePath])
  
  return {
    processMessageForCanvas,
    analyzeMessageForCanvas // Keep for backward compatibility
  }
}

// Development debugging interface - Use centralized standalone analyzer
if (process.env.NODE_ENV === 'development') {
  // Import and expose the standalone analyzer for development testing
  import('@/utils/standaloneCanvasAnalyzer').then(({ analyzeMessageForCanvas }) => {
    window.__autoTrigger = analyzeMessageForCanvas
    console.log('🎨 Canvas Pipeline V2: Development debugging interface ready')
  }).catch(error => {
    console.error('Failed to load Canvas development interface:', error)
  })
}

// Canvas Security Logger for comprehensive audit trail
export class CanvasSecurityLogger {
  private static logs: Array<{
    timestamp: Date
    operation: string
    userId: string
    details: any
    risk: 'low' | 'medium' | 'high' | 'critical'
  }> = []

  static log(operation: string, details: any, risk: 'low' | 'medium' | 'high' | 'critical' = 'low') {
    const logEntry = {
      timestamp: new Date(),
      operation,
      userId: 'current_user', // TODO: Get from auth system
      details: {
        ...details,
        // Sanitize sensitive content
        content: details.content ? '[CONTENT_SANITIZED]' : undefined
      },
      risk
    }
    
    this.logs.push(logEntry)
    
    // Keep only last 1000 entries
    if (this.logs.length > 1000) {
      this.logs = this.logs.slice(-1000)
    }
    
    // Log to console with appropriate level
    const logLevel = risk === 'critical' ? 'error' : risk === 'high' ? 'warn' : 'info'
    console[logLevel](`🔒 Canvas Security [${risk.toUpperCase()}]: ${operation}`, details)
    
    // Send to backend for persistent storage
    if (window.electronAPI?.logSecurityEvent) {
      window.electronAPI.logSecurityEvent(logEntry)
    }
  }

  static getLogs(filter?: { risk?: string; operation?: string; since?: Date }) {
    let filteredLogs = this.logs
    
    if (filter?.risk) {
      filteredLogs = filteredLogs.filter(log => log.risk === filter.risk)
    }
    
    if (filter?.operation) {
      filteredLogs = filteredLogs.filter(log => log.operation.includes(filter.operation))
    }
    
    if (filter?.since) {
      filteredLogs = filteredLogs.filter(log => log.timestamp >= filter.since)
    }
    
    return filteredLogs
  }

  static exportLogs() {
    const exportData = {
      generatedAt: new Date().toISOString(),
      totalEntries: this.logs.length,
      logs: this.logs
    }
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `canvas-security-log-${new Date().toISOString().split('T')[0]}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    
    console.log('📁 Canvas security logs exported')
  }
}
