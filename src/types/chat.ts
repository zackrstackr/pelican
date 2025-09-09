// Standardized Message interface - single source of truth
export interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt: number
  
  // Optional properties for enhanced functionality
  isStreaming?: boolean | undefined
  model?: string | undefined
  latency?: number | undefined
  error?: boolean | undefined
  tokens?: number | undefined
  
  // File attachments
  attachments?: Array<{
    name: string
    size: number
    type: string
  }> | undefined
  
  // Context files
  contextFiles?: Array<{
    name: string
    size: number
    type: string
  }> | undefined
  
  // Canvas integration
  canvasContext?: string | null | undefined
  displayContent?: string | undefined
  codeBlocks?: Array<any> | undefined
  wasHandledByCanvas?: boolean | undefined
  
  // Extensible metadata
  metadata?: {
    model?: string | undefined
    tokens?: number | undefined
    corrected?: boolean | undefined
    hasCodeBlocks?: boolean | undefined
    canvasContext?: any
    canvasHandled?: boolean | undefined
    files?: Array<{ path: string; content: string; language: string; }> | undefined
    [key: string]: any
  } | undefined
}

// Legacy compatibility types
export type Chat = {}

export type MemorySummary = {
  id: string
  timestamp: number
  keyFacts: string[]
  topics: string[]
  summary: string
  importance?: number | undefined
  source?: string | undefined
  metadata?: Record<string, any> | undefined
}

export type MemoryStore = {
  expiresAt: number
  expired: boolean
  memoryVersion: string
  needsMigration: boolean
  summaries: MemorySummary[]
  maxSummaries: number
  enabled: boolean
  settings: {
    enabled: boolean
    retentionDays: number
    maxSummaries: number
    version: string
    lastTruncatedAt?: number | undefined
    compressionLevel: number
  }
}

// Convenience exports
export type { Message as StandardMessage }
export type ChatMessage = Message // Alias for compatibility
