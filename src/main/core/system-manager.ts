// src/main/core/system-manager.ts - Centralized system management for Phase 3 components
import { EventEmitter } from 'events'
import { telemetry } from './telemetry'
import { servicePoolManager } from './service-pools'
import { advancedRAGService } from './advanced-rag'
import { pluginSystem } from './plugin-system'
import { workflowEngine } from './workflow-engine'
import { app } from 'electron'
import { log } from '../utils/safeLogger'

interface SystemConfig {
  telemetry: {
    enabled: boolean
    flushInterval: number
  }
  servicePools: {
    chromaUrl?: string
    ollamaUrl?: string
    enableChroma: boolean
    enableOllama: boolean
  }
  advancedRAG: {
    maxResults: number
    enableHybridSearch: boolean
    enableReranking: boolean
  }
  plugins: {
    enabled: boolean
    autoload: boolean
  }
  workflows: {
    enabled: boolean
    maxConcurrentExecutions: number
  }
}

interface SystemHealth {
  telemetry: { status: 'healthy' | 'degraded' | 'error', details?: any }
  servicePools: { status: 'healthy' | 'degraded' | 'error', details?: any }
  advancedRAG: { status: 'healthy' | 'degraded' | 'error', details?: any }
  plugins: { status: 'healthy' | 'degraded' | 'error', details?: any }
  workflows: { status: 'healthy' | 'degraded' | 'error', details?: any }
  overall: 'healthy' | 'degraded' | 'error'
}

export class SystemManager extends EventEmitter {
  private config: SystemConfig
  private initialized: boolean = false
  private startTime: number = 0

  constructor() {
    super()
    
    this.config = {
      telemetry: {
        enabled: true,
        flushInterval: 30000
      },
      servicePools: {
        chromaUrl: 'http://localhost:8000',
        ollamaUrl: 'http://127.0.0.1:11434',
        enableChroma: true,
        enableOllama: true
      },
      advancedRAG: {
        maxResults: 20,
        enableHybridSearch: true,
        enableReranking: true
      },
      plugins: {
        enabled: true,
        autoload: true
      },
      workflows: {
        enabled: true,
        maxConcurrentExecutions: 10
      }
    }
  }

  /**
   * Initialize all Phase 3 systems in the correct order
   */
  async initialize(customConfig?: Partial<SystemConfig>): Promise<void> {
    if (this.initialized) {
      log.info('Component', '[SystemManager] Already initialized')
      return
    }

    this.startTime = Date.now()
    this.config = { ...this.config, ...customConfig }

    log.info('Component', '[SystemManager] 🚀 Initializing Phase 3 production systems...')

    try {
      // Step 1: Initialize telemetry (must be first)
      await this.initializeTelemetry()

      // Step 2: Initialize service pools
      await this.initializeServicePools()

      // Step 3: Initialize advanced RAG
      await this.initializeAdvancedRAG()

      // Step 4: Initialize plugin system
      await this.initializePluginSystem()

      // Step 5: Initialize workflow engine
      await this.initializeWorkflowEngine()

      // Step 6: Setup graceful shutdown handlers
      this.setupShutdownHandlers()

      // Step 7: Start health monitoring
      this.startHealthMonitoring()

      this.initialized = true
      const initTime = Date.now() - this.startTime

      telemetry.trackEvent({
        type: 'system_event',
        category: 'system_manager',
        action: 'initialization_complete',
        value: initTime,
        metadata: {
          config: this.config,
          initializationTime: initTime
        }
      })

      log.info('Component', `[SystemManager] ✅ All Phase 3 systems initialized successfully (${initTime}ms)`)
      this.emit('initialized', { config: this.config, initTime })

    } catch (error) {
      const initTime = Date.now() - this.startTime

      log.error('[SystemManager] ❌ System initialization failed:', '[SystemManager] ❌ System initialization failed:', error)

      telemetry.trackEvent({
        type: 'error',
        category: 'system_manager',
        action: 'initialization_failed',
        metadata: {
          error: (error as Error).message,
          initializationTime: initTime,
          config: this.config
        }
      })

      throw error
    }
  }

  /**
   * Get comprehensive system health status
   */
  async getSystemHealth(): Promise<SystemHealth> {
    const health: SystemHealth = {
      telemetry: { status: 'healthy' },
      servicePools: { status: 'healthy' },
      advancedRAG: { status: 'healthy' },
      plugins: { status: 'healthy' },
      workflows: { status: 'healthy' },
      overall: 'healthy'
    }

    try {
      // Check telemetry
      try {
        const telemetryStats = await telemetry.getTelemetrySummary()
        health.telemetry = {
          status: telemetryStats ? 'healthy' : 'degraded',
          details: telemetryStats
        }
      } catch (error) {
        health.telemetry = {
          status: 'error',
          details: { error: (error as Error).message }
        }
      }

      // Check service pools
      try {
        const poolStats = await servicePoolManager.getPoolStats()
        const hasHealthyPools = poolStats.chroma || poolStats.ollama
        health.servicePools = {
          status: hasHealthyPools ? 'healthy' : 'degraded',
          details: poolStats
        }
      } catch (error) {
        health.servicePools = {
          status: 'error',
          details: { error: (error as Error).message }
        }
      }

      // Check advanced RAG
      try {
        const ragConfig = advancedRAGService.getConfig()
        health.advancedRAG = {
          status: 'healthy',
          details: ragConfig
        }
      } catch (error) {
        health.advancedRAG = {
          status: 'error',
          details: { error: (error as Error).message }
        }
      }

      // Check plugins
      try {
        const pluginStats = pluginSystem.getSystemStats()
        health.plugins = {
          status: 'healthy',
          details: pluginStats
        }
      } catch (error) {
        health.plugins = {
          status: 'error',
          details: { error: (error as Error).message }
        }
      }

      // Check workflows
      try {
        const workflowStats = workflowEngine.getWorkflowStats()
        health.workflows = {
          status: 'healthy',
          details: workflowStats
        }
      } catch (error) {
        health.workflows = {
          status: 'error',
          details: { error: (error as Error).message }
        }
      }

      // Determine overall health
      const systems = [health.telemetry, health.servicePools, health.advancedRAG, health.plugins, health.workflows]
      const errorCount = systems.filter(s => s.status === 'error').length
      const degradedCount = systems.filter(s => s.status === 'degraded').length

      if (errorCount > 0) {
        health.overall = 'error'
      } else if (degradedCount > 0) {
        health.overall = 'degraded'
      } else {
        health.overall = 'healthy'
      }

      return health

    } catch (error) {
      log.error('[SystemManager] Health check failed:', '[SystemManager] Health check failed:', error)
      return {
        ...health,
        overall: 'error'
      }
    }
  }

  /**
   * Get comprehensive system metrics
   */
  async getSystemMetrics(): Promise<any> {
    try {
      const [
        telemetryStats,
        poolStats,
        ragConfig,
        pluginStats,
        workflowStats,
        systemHealth
      ] = await Promise.all([
        telemetry.getTelemetrySummary(),
        servicePoolManager.getPoolStats(),
        advancedRAGService.getConfig(),
        pluginSystem.getSystemStats(),
        workflowEngine.getWorkflowStats(),
        this.getSystemHealth()
      ])

      return {
        uptime: Date.now() - this.startTime,
        memoryUsage: process.memoryUsage(),
        cpuUsage: process.cpuUsage(),
        health: systemHealth,
        telemetry: telemetryStats,
        servicePools: poolStats,
        advancedRAG: ragConfig,
        plugins: pluginStats,
        workflows: workflowStats,
        timestamp: Date.now()
      }
    } catch (error) {
      log.error('[SystemManager] Failed to get system metrics:', '[SystemManager] Failed to get system metrics:', error)
      throw error
    }
  }

  /**
   * Update system configuration
   */
  async updateConfig(newConfig: Partial<SystemConfig>): Promise<void> {
    const oldConfig = { ...this.config }
    this.config = { ...this.config, ...newConfig }

    telemetry.trackEvent({
      type: 'operation',
      category: 'system_manager',
      action: 'config_updated',
      metadata: {
        oldConfig,
        newConfig: this.config
      }
    })

    // Apply configuration changes
    if (newConfig.advancedRAG) {
      advancedRAGService.updateConfig(newConfig.advancedRAG)
    }

    if (newConfig.telemetry) {
      telemetry.setEnabled(newConfig.telemetry.enabled)
    }

    log.info('Component', '[SystemManager] ✅ Configuration updated')
    this.emit('config-updated', { oldConfig, newConfig: this.config })
  }

  /**
   * Graceful shutdown of all systems
   */
  async shutdown(): Promise<void> {
    if (!this.initialized) return

    log.info('Component', '[SystemManager] 🛑 Shutting down all Phase 3 systems...')
    const shutdownStart = Date.now()

    try {
      // Shutdown in reverse order of initialization
      const shutdownPromises = [
        workflowEngine.shutdown(),
        pluginSystem.shutdown(),
        servicePoolManager.shutdown(),
        telemetry.shutdown()
      ]

      await Promise.allSettled(shutdownPromises)

      const shutdownTime = Date.now() - shutdownStart
      this.initialized = false

      log.info('Component', `[SystemManager] ✅ All systems shut down gracefully (${shutdownTime}ms)`)
      this.emit('shutdown', { shutdownTime })

    } catch (error) {
      log.error('[SystemManager] ❌ Error during shutdown:', '[SystemManager] ❌ Error during shutdown:', error)
      throw error
    }
  }

  // Private initialization methods
  private async initializeTelemetry(): Promise<void> {
    try {
      if (this.config.telemetry.enabled) {
        // Telemetry is auto-initialized on import
        log.info('Component', '[SystemManager] ✅ Telemetry system initialized')
      } else {
        telemetry.setEnabled(false)
        log.info('Component', '[SystemManager] ⚠️ Telemetry disabled by configuration')
      }
    } catch (error) {
      log.error('[SystemManager] ❌ Telemetry initialization failed:', '[SystemManager] ❌ Telemetry initialization failed:', error)
      throw error
    }
  }

  private async initializeServicePools(): Promise<void> {
    try {
      await servicePoolManager.initialize(this.config.servicePools)
      log.info('Component', '[SystemManager] ✅ Service pools initialized')
    } catch (error) {
      log.warn('[SystemManager] ⚠️ Service pools initialization failed:', '[SystemManager] ⚠️ Service pools initialization failed:', error)
      // Don't throw - allow app to continue without pools
    }
  }

  private async initializeAdvancedRAG(): Promise<void> {
    try {
      advancedRAGService.updateConfig(this.config.advancedRAG)
      log.info('Component', '[SystemManager] ✅ Advanced RAG initialized')
    } catch (error) {
      log.error('[SystemManager] ❌ Advanced RAG initialization failed:', '[SystemManager] ❌ Advanced RAG initialization failed:', error)
      throw error
    }
  }

  private async initializePluginSystem(): Promise<void> {
    try {
      if (this.config.plugins.enabled) {
        await pluginSystem.initialize()
        log.info('Component', '[SystemManager] ✅ Plugin system initialized')
      } else {
        log.info('Component', '[SystemManager] ⚠️ Plugin system disabled by configuration')
      }
    } catch (error) {
      log.warn('[SystemManager] ⚠️ Plugin system initialization failed:', '[SystemManager] ⚠️ Plugin system initialization failed:', error)
      // Don't throw - allow app to continue without plugins
    }
  }

  private async initializeWorkflowEngine(): Promise<void> {
    try {
      if (this.config.workflows.enabled) {
        await workflowEngine.initialize()
        log.info('Component', '[SystemManager] ✅ Workflow engine initialized')
      } else {
        log.info('Component', '[SystemManager] ⚠️ Workflow engine disabled by configuration')
      }
    } catch (error) {
      log.warn('[SystemManager] ⚠️ Workflow engine initialization failed:', '[SystemManager] ⚠️ Workflow engine initialization failed:', error)
      // Don't throw - allow app to continue without workflows
    }
  }

  private setupShutdownHandlers(): void {
    const shutdownHandler = async (signal: string) => {
      log.info('Component', `[SystemManager] Received ${signal}, initiating graceful shutdown...`)
      try {
        await this.shutdown()
        process.exit(0)
      } catch (error) {
        log.error('[SystemManager] Shutdown failed:', '[SystemManager] Shutdown failed:', error)
        process.exit(1)
      }
    }

    // Handle various shutdown signals
    process.on('SIGINT', () => shutdownHandler('SIGINT'))
    process.on('SIGTERM', () => shutdownHandler('SIGTERM'))
    
    // Handle Electron app events
    app.on('before-quit', async (event) => {
      if (this.initialized) {
        event.preventDefault()
        await this.shutdown()
        app.quit()
      }
    })
  }

  private startHealthMonitoring(): void {
    // Periodic health checks every 5 minutes
    setInterval(async () => {
      try {
        const health = await this.getSystemHealth()
        
        telemetry.trackEvent({
          type: 'system_event',
          category: 'system_manager',
          action: 'health_check',
          label: health.overall,
          metadata: health
        })

        if (health.overall !== 'healthy') {
          log.warn('[SystemManager] ⚠️ System health degraded:', '[SystemManager] ⚠️ System health degraded:', health)
          this.emit('health-degraded', health)
        }
      } catch (error) {
        log.error('[SystemManager] Health monitoring failed:', '[SystemManager] Health monitoring failed:', error)
      }
    }, 300000) // 5 minutes
  }

  /**
   * Check if system is initialized
   */
  isInitialized(): boolean {
    return this.initialized
  }

  /**
   * Get current configuration
   */
  getConfig(): SystemConfig {
    return { ...this.config }
  }
}

// Export singleton instance
export const systemManager = new SystemManager()
