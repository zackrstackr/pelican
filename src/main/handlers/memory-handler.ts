// src/main/handlers/memory-handler.ts - Memory & vector storage with enhanced reliability
import { EnhancedBaseHandler } from './enhanced-base-handler'
import { MemoryStatsSchema, MemorySearchResultSchema, MemorySessionSchema, MemoryTurnSchema, MemoryStatsSchemaV2 } from '../../shared/ipc-schemas'
import { chromaService } from '../services/chromaService'
import { z } from 'zod'
import { log } from '../utils/safeLogger'
import { memoryService } from '../services/memoryService'

export class MemoryHandler extends EnhancedBaseHandler {
  private memoryEnabled: boolean = true

  constructor() {
    super('memory')
  }

  register(): void {
    // Phase 3B: File-backed session lifecycle
    this.registerEnhancedHandler('get-session', z.string(), MemorySessionSchema, async (id) => {
      const s = await memoryService.getSession(id)
      if (!s) throw new Error('Session not found')
      return s
    })
    this.registerEnhancedHandler('list', z.number().optional(), z.array(z.object({ id: z.string(), createdAt: z.number(), updatedAt: z.number(), model: z.string().optional() })), async (limit=20) => {
      return await memoryService.getRecentSessions(limit)
    })
    this.registerEnhancedHandler('append', z.tuple([z.string(), MemoryTurnSchema]), MemorySessionSchema, async ([id, turn]) => {
      return await memoryService.appendTurn(id, turn)
    })
    this.registerEnhancedHandler('export', z.union([z.string(), z.object({ destPath: z.string(), extras: z.any().optional() })]), z.object({}), async (arg) => {
      if (typeof arg === 'string') {
        await memoryService.exportToFile(arg)
      } else {
        await memoryService.exportToFile(arg.destPath, arg.extras)
      }
      return {}
    })
    this.registerEnhancedHandler('import', z.string(), z.object({ extras: z.any().optional() }), async (srcPath) => {
      const res = await memoryService.importFromFile(srcPath)
      return { extras: res.extras }
    })
    this.registerEnhancedHandler('wipe', null, z.object({}), async () => { await memoryService.wipe(); return {} })
    this.registerEnhancedHandler('stats', null, MemoryStatsSchemaV2.extend({ prune: z.object({ lastRunAt: z.number().nullable(), removedSessions: z.number() }) }), async () => {
      const base = await memoryService.stats()
      const prune = memoryService.getLastPruneInfo()
      return { ...base, prune }
    })
    this.registerEnhancedHandler('summarize', z.object({ sessionId: z.string(), thresholdTokens: z.number().optional(), debounceMs: z.number().optional() }), z.object({ summarized: z.boolean() }), async (req) => {
      const summarized = await memoryService.summarizeIfNeeded(req.sessionId, req.thresholdTokens ?? 1500, req.debounceMs ?? 2000)
      return { summarized }
    })
    this.registerEnhancedHandler('prune', z.object({ maxSessions: z.number().optional(), maxSizeMB: z.number().optional(), maxAgeDays: z.number().optional(), excludeIds: z.array(z.string()).optional() }), z.object({ removed: z.number(), at: z.number() }), async (req) => {
      return await memoryService.prune(req)
    })
    // Search memory - Enhanced with retry logic for ChromaDB
    this.registerEnhancedHandler(
      'search',
      z.tuple([z.string(), z.number().optional()]),
      z.array(MemorySearchResultSchema),
      async ([query, limit = 10]) => {
        log.info('Component', `[Memory] Searching for: "${query}" (limit: ${limit})`)
        
        if (!this.memoryEnabled) {
          return []
        }

        const results = await chromaService.searchMemory(query, limit)
        
        // Convert to API format
        return results.map(result => ({
          id: result.id,
          content: result.content,
          score: result.score,
          metadata: result.metadata
        }))
      },
      {
        // ChromaDB-specific retry policy
        maxAttempts: 3,
        baseDelay: 1000,
        retryCondition: (error: any) => {
          // Retry on connection issues but not on invalid queries
          return error.message?.includes('connection') || 
                 error.message?.includes('timeout') ||
                 error.code === 'ECONNREFUSED'
        }
      }
    )

    // Set memory enabled
    this.registerHandler(
      'set-enabled',
      z.boolean(),
      z.object({}),
      async (enabled) => {
        log.info('Component', `[Memory] Setting memory enabled: ${enabled}`)
        this.memoryEnabled = enabled
        return {}
      }
    )

    // Reset memory - Enhanced with comprehensive retry
    this.registerEnhancedHandler(
      'reset',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Memory] Resetting memory store`)
        
        // Clear ChromaDB collections
        const collections = await chromaService.getCollections()
        
        for (const collection of collections) {
          await chromaService.deleteCollection(collection.name)
        }
        
        // Reinitialize
        await chromaService.initialize()
        
        log.info('Component', `[Memory] Memory reset successfully`)
        return {}
      },
      {
        // Critical operation - more aggressive retry
        maxAttempts: 5,
        baseDelay: 2000,
        maxDelay: 30000,
        retryCondition: (error: any) => {
          // Retry most errors for critical reset operation
          return !error.message?.includes('permission') &&
                 !error.message?.includes('unauthorized')
        }
      }
    )

    // Get memory stats
    this.registerHandler(
      'get-stats',
      null,
      MemoryStatsSchema,
      async () => {
        log.info('Component', `[Memory] Getting memory stats`)
        
        try {
          const analytics = await chromaService.getMemoryAnalytics()
          const status = await chromaService.checkStatus()
          
          // Calculate total items and size from analytics
          let totalItems = 0
          let totalSize = 0
          
          if (analytics.collections) {
            totalItems = analytics.collections.reduce((sum: number, col: any) => sum + (col.count || 0), 0)
            totalSize = totalItems * 100 // Rough estimate
          }
          
          const health: "good" | "warning" | "full" | "offline" = status.connected ? 'good' : 'offline';

          return {
            totalItems,
            totalSize,
            health,
            lastAccess: new Date().toISOString()
          } as const
        } catch (error: any) {
          log.error('[Memory] Failed to get stats:', '[Memory] Failed to get stats:', error)
          return {
            totalItems: 0,
            totalSize: 0,
            health: 'offline' as const,
            lastAccess: new Date().toISOString()
          }
        }
      }
    )

    // Check ChromaDB status
    this.registerHandler(
      'check-chroma-status',
      null,
      z.object({
        connected: z.boolean()
      }),
      async () => {
        log.info('Component', `[Memory] Checking ChromaDB status`)
        
        try {
          const health = await chromaService.healthCheck()
          return { connected: health.connected }
        } catch (error: any) {
          log.error('[Memory] ChromaDB status check failed:', '[Memory] ChromaDB status check failed:', error)
          return { connected: false }
        }
      }
    )

    // Start ChromaDB
    this.registerHandler(
      'start-chroma',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Memory] Starting ChromaDB service`)
        
        try {
          await chromaService.initialize()
          log.info('Component', `[Memory] ChromaDB started successfully`)
          return {}
        } catch (error: any) {
          log.error('[Memory] Failed to start ChromaDB:', '[Memory] Failed to start ChromaDB:', error)
          throw new Error(`Failed to start ChromaDB: ${error.message}`)
        }
      }
    )

    // Add memory summary
    this.registerHandler(
      'add-summary',
      z.tuple([z.string(), z.record(z.any()).optional()]),
      z.object({}),
      async ([content, metadata = {}]) => {
        log.info('Component', `[Memory] Adding memory summary`)
        
        if (!this.memoryEnabled) {
          throw new Error('Memory is disabled')
        }

        try {
          const conversationId = metadata.conversationId || `summary_${Date.now()}`
          
          await chromaService.storeChatConversation(conversationId, content, {
            source: 'summary',
            type: 'context',
            ...metadata
          })
          
          log.info('Component', `[Memory] Summary added successfully`)
          return {}
        } catch (error: any) {
          log.error('[Memory] Failed to add summary:', '[Memory] Failed to add summary:', error)
          throw new Error(`Failed to add memory summary: ${error.message}`)
        }
      }
    )

    // Create memory summary from messages
    this.registerHandler(
      'create-summary',
      z.array(z.any()),
      z.object({}),
      async (messages) => {
        log.info('Component', `[Memory] Creating summary from ${messages.length} messages`)
        
        if (!this.memoryEnabled) {
          throw new Error('Memory is disabled')
        }

        try {
          // Create a meaningful summary from messages
          const conversationSummary = this.generateConversationSummary(messages)
          const conversationId = `conv_${Date.now()}`
          
          await chromaService.storeChatConversation(conversationId, conversationSummary, {
            source: 'conversation',
            type: 'chat',
            messageCount: messages.length
          })
          
          log.info('Component', `[Memory] Summary created successfully`)
          return {}
        } catch (error: any) {
          log.error('[Memory] Failed to create summary:', '[Memory] Failed to create summary:', error)
          throw new Error(`Failed to create memory summary: ${error.message}`)
        }
      }
    )

    // Enrich content with memory
    this.registerHandler(
      'enrich',
      z.string(),
      z.string(),
      async (content) => {
        log.info('Component', `[Memory] Enriching content with memory context`)
        
        if (!this.memoryEnabled) {
          return content
        }

        try {
          // Search for relevant memories
          const relevantMemories = await chromaService.searchMemory(content, 3)
          
          if (relevantMemories.length === 0) {
            return content
          }
          
          // Add context to content
          const contextSections = relevantMemories
            .filter(memory => memory.score > 0.7) // Only high relevance
            .map(memory => `• ${memory.content.substring(0, 200)}...`)
            .join('\n')
          
          if (contextSections) {
            const enrichedContent = `${content}\n\n[Relevant Context from Memory]\n${contextSections}`
            log.info('Component', `[Memory] Content enriched with ${relevantMemories.length} relevant memories`)
            return enrichedContent
          }
          
          return content
        } catch (error: any) {
          log.error('[Memory] Failed to enrich content:', '[Memory] Failed to enrich content:', error)
          return content // Return original content on failure
        }
      }
    )

    // Clear memory
    this.registerHandler(
      'clear',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Memory] Clearing all memory`)
        
        try {
          const collections = await chromaService.getCollections()
          
          for (const collection of collections) {
            await chromaService.deleteCollection(collection.name)
          }
          
          log.info('Component', `[Memory] Memory cleared successfully`)
          return {}
        } catch (error: any) {
          log.error('[Memory] Failed to clear memory:', '[Memory] Failed to clear memory:', error)
          throw new Error(`Failed to clear memory: ${error.message}`)
        }
      }
    )

    // Update memory settings
    this.registerHandler(
      'update-settings',
      z.record(z.any()),
      z.object({}),
      async (settings) => {
        log.info('[Memory] Updating memory settings:', '[Memory] Updating memory settings:', Object.keys(settings))
        
        try {
          if ('enabled' in settings) {
            this.memoryEnabled = Boolean(settings.enabled)
          }
          
          log.info('Component', `[Memory] Settings updated successfully`)
          return {}
        } catch (error: any) {
          log.error('[Memory] Failed to update settings:', '[Memory] Failed to update settings:', error)
          throw new Error(`Failed to update memory settings: ${error.message}`)
        }
      }
    )

    // Get memory store
    this.registerHandler(
      'get-store',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Memory] Getting memory store info`)
        
        try {
          const analytics = await chromaService.getMemoryAnalytics()
          const status = await chromaService.checkStatus()
          
          return {
            enabled: this.memoryEnabled,
            connected: status.connected,
            initialized: status.initialized,
            collections: analytics.collections || [],
            totalCollections: analytics.totalCollections || 0
          }
        } catch (error: any) {
          log.error('[Memory] Failed to get store info:', '[Memory] Failed to get store info:', error)
          return {
            enabled: this.memoryEnabled,
            connected: false,
            initialized: false,
            collections: [],
            totalCollections: 0
          }
        }
      }
    )

    // Search context
    this.registerHandler(
      'search-context',
      z.string(),
      z.object({}),
      async (query) => {
        log.info('Component', `[Memory] Searching context for: "${query}"`)
        
        try {
          const results = await chromaService.searchChatHistory(query, 10)
          
          return {
            results: results.map(r => ({
              content: r.content,
              score: r.score,
              metadata: r.metadata
            })),
            query,
            timestamp: Date.now(),
            count: results.length
          }
        } catch (error: any) {
          log.error('[Memory] Context search failed:', '[Memory] Context search failed:', error)
          return {
            results: [],
            query,
            timestamp: Date.now(),
            count: 0,
            error: error.message
          }
        }
      }
    )

    // Get context debug info
    this.registerHandler(
      'get-debug-info',
      null,
      z.object({}),
      async () => {
        log.info('Component', `[Memory] Getting context debug info`)
        
        try {
          const analytics = await chromaService.getMemoryAnalytics()
          const status = await chromaService.checkStatus()
          const health = await chromaService.healthCheck()
          
          return {
            memoryEnabled: this.memoryEnabled,
            chromaStatus: status,
            chromaHealth: health,
            analytics,
            performance: {
              cacheHitRate: chromaService.getCacheHitRate(),
              averageLatency: chromaService.getAverageLatency()
            }
          }
        } catch (error: any) {
          log.error('[Memory] Failed to get debug info:', '[Memory] Failed to get debug info:', error)
          return {
            memoryEnabled: this.memoryEnabled,
            error: error.message
          }
        }
      }
    )

    // ChromaDB wait until ready (for compatibility with existing UI)
    this.registerHandler(
      'wait-until-ready',
      null,
      z.boolean(),
      async () => {
        log.info('Component', '[Memory] Waiting for ChromaDB to be ready')
        
        try {
          await chromaService.waitUntilReady()
          return true
        } catch (error: any) {
          log.error('[Memory] ChromaDB not ready:', '[Memory] ChromaDB not ready:', error)
          return false
        }
      }
    )

    // ChromaDB stats (for compatibility with existing UI)
    this.registerHandler(
      'chroma-stats',
      null,
      z.object({
        collections: z.number(),
        documents: z.number()
      }),
      async () => {
        log.info('Component', '[Memory] Getting ChromaDB stats')
        
        try {
          const analytics = await chromaService.getMemoryAnalytics()
          const collectionsCount = analytics.collections?.length || 0
          const documentsCount = analytics.collections?.reduce((sum: number, col: any) => sum + (col.count || 0), 0) || 0
          
          return {
            collections: collectionsCount,
            documents: documentsCount
          }
        } catch (error: any) {
          log.error('[Memory] Failed to get ChromaDB stats:', '[Memory] Failed to get ChromaDB stats:', error)
          return {
            collections: 0,
            documents: 0
          }
        }
      }
    )
  }

  // Helper method to generate conversation summary
  private generateConversationSummary(messages: any[]): string {
    if (messages.length === 0) return 'Empty conversation'
    
    const userMessages = messages.filter(m => m.role === 'user')
    const assistantMessages = messages.filter(m => m.role === 'assistant')
    
    const topics = userMessages
      .map(m => m.content.substring(0, 100))
      .join(' ')
    
    return `Conversation with ${userMessages.length} user messages and ${assistantMessages.length} responses. Topics discussed: ${topics}`
  }

  // Getter for memory enabled status (for other handlers)
  isMemoryEnabled(): boolean {
    return this.memoryEnabled
  }

  // Initialize ChromaDB when handler starts
  async initialize(): Promise<void> {
    try {
      await chromaService.initialize()
      log.info('Component', '[Memory] Handler initialized with ChromaDB')
    } catch (error) {
      log.error('[Memory] Failed to initialize ChromaDB:', '[Memory] Failed to initialize ChromaDB:', error)
      // Don't throw - allow app to start without ChromaDB
    }
  }
}
