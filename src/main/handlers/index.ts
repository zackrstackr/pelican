// src/main/handlers/index.ts - Handler registry with window support
import { BrowserWindow } from 'electron'
import { ChatHandler } from './chat-handler'
import { ModelsHandler } from './models-handler'
import { MemoryHandler } from './memory-handler'
import { ContextHandler } from './context-handler'
import { FileSystemHandler } from './filesystem-handler'
import { AgentsHandler } from './agents-handler'
import { PluginsHandler } from './plugins-handler'
import { ToolsHandler } from './tools-handler'
import { SystemHandler } from './system-handler'
import { Phase3SystemHandler } from './phase3-system-handler'
import { log } from '../utils/safeLogger'

/**
 * MASTER HANDLER REGISTRY WITH WINDOW SUPPORT
 * 
 * This is the single source of truth for all IPC handlers.
 * Each handler maps to a domain in the PuffinAPI interface.
 * 
 * IMPORTANT: Every method in PuffinAPI must have a corresponding
 * handler registered here, or the parity check will fail.
 */
export class HandlerRegistry {
  private handlers: Map<string, any> = new Map()
  private mainWindow: BrowserWindow | null = null
  private isRegistered = false // Prevent multiple registration

  constructor() {
    log.info('HandlerRegistry', 'Initializing handler registry')
  }

  /**
   * Set the main window reference for all handlers
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window
    
    // Update all existing handlers
    for (const handler of this.handlers.values()) {
      if (handler.setMainWindow) {
        handler.setMainWindow(window)
      }
    }
    
    log.debug('HandlerRegistry', 'Main window reference set for all handlers')
  }

  /**
   * Register all domain handlers
   */
  async registerAllHandlers(): Promise<void> {
    // CRITICAL FIX: Prevent multiple registration
    if (this.isRegistered) {
      log.warn('HandlerRegistry', 'Handlers already registered, skipping duplicate registration')
      return
    }

    log.info('HandlerRegistry', 'Registering all domain handlers')

    // Initialize all domain handlers
    const handlerInstances = [
      new ChatHandler(),
      new ModelsHandler(),
      new MemoryHandler(),
      new ContextHandler(),
      new FileSystemHandler(),
      new AgentsHandler(),
      new PluginsHandler(),
      new ToolsHandler(),
      new SystemHandler(),
      new Phase3SystemHandler()
    ]

    // Register each handler and store reference
    for (const handler of handlerInstances) {
      const domain = (handler as any).domain
      log.debug('HandlerRegistry', `Registering ${domain} handler`)
      
      // Set window reference if available
      if (this.mainWindow && handler.setMainWindow) {
        handler.setMainWindow(this.mainWindow)
      }
      
      handler.register()
      this.handlers.set(domain, handler)
      
      // Initialize memory handler with ChromaDB
      if (domain === 'memory' && (handler as any).initialize) {
        try {
          await (handler as any).initialize()
        } catch (error) {
          console.warn(`[HandlerRegistry] Failed to initialize ${domain} handler:`, error)
          // Don't fail the entire startup process
        }
      }
      
      log.debug('HandlerRegistry', `${domain} handler registered`)
    }

    // Register canvas workspace handlers (B1-B4 implementation) - SINGLE REGISTRATION
    try {
      const { registerCanvasWorkspaceHandlers } = await import('../ipc')
      registerCanvasWorkspaceHandlers()
      log.debug('HandlerRegistry', 'Canvas workspace handlers registered successfully')
    } catch (error) {
      log.error('HandlerRegistry', 'Failed to register canvas workspace handlers:', error)
    }

    this.isRegistered = true // Mark as registered
    
    log.info('HandlerRegistry', `All ${this.handlers.size} domain handlers registered successfully`)
    
    // Log registered domains for debugging
    const domains = Array.from(this.handlers.keys())
    log.debug('HandlerRegistry', 'Registered domains', { domains: domains.join(', ') })
  }

  /**
   * Get a specific handler instance (for cross-handler communication)
   */
  getHandler<T>(domain: string): T | null {
    return this.handlers.get(domain) || null
  }

  /**
   * Get all registered domains
   */
  getRegisteredDomains(): string[] {
    return Array.from(this.handlers.keys())
  }

  /**
   * Check if a domain is registered
   */
  isDomainRegistered(domain: string): boolean {
    return this.handlers.has(domain)
  }

  /**
   * Get handler registry stats
   */
  getStats() {
    return {
      totalHandlers: this.handlers.size,
      domains: this.getRegisteredDomains(),
      hasMainWindow: !!this.mainWindow,
      isRegistered: this.isRegistered,
      timestamp: Date.now()
    }
  }

  /**
   * Reset the registry (for testing/cleanup)
   */
  reset(): void {
    this.handlers.clear()
    this.mainWindow = null
    this.isRegistered = false
    
    // Clear base handler registrations
    try {
      const { BaseHandler } = require('./base-handler')
      const { EnhancedBaseHandler } = require('./enhanced-base-handler')
      BaseHandler.clearRegisteredChannels?.()
      EnhancedBaseHandler.clearRegisteredChannels?.()
    } catch (error) {
      // Ignore if methods don't exist
    }
    
    log.info('HandlerRegistry', 'Registry reset successfully')
  }
}

// Export singleton instance
export const handlerRegistry = new HandlerRegistry()