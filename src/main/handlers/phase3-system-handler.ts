// src/main/handlers/phase3-system-handler.ts - Phase 3 system management and monitoring
import { EnhancedBaseHandler } from './enhanced-base-handler'
import { z } from 'zod'
import { systemManager } from '../core/system-manager'
import { telemetry } from '../core/telemetry'
import { servicePoolManager } from '../core/service-pools'
import { advancedRAGService } from '../core/advanced-rag'
import { pluginSystem } from '../core/plugin-system'
import { workflowEngine } from '../core/workflow-engine'
import { Diagnostics } from '../../shared/types/diagnostics'

export class Phase3SystemHandler extends EnhancedBaseHandler {
  constructor() {
    super('phase3-system')
  }

  register(): void {
    // System Health and Metrics
    this.registerEnhancedHandler(
      'get-system-health',
      null,
      z.object({
        overall: z.enum(['healthy', 'degraded', 'error']),
        telemetry: z.any(),
        servicePools: z.any(),
        advancedRAG: z.any(),
        plugins: z.any(),
        workflows: z.any()
      }),
      async () => {
        console.log('[Phase3System] Getting system health status')
        return await systemManager.getSystemHealth()
      }
    )

    this.registerEnhancedHandler(
      'get-system-metrics',
      null,
      z.any(),
      async () => {
        console.log('[Phase3System] Getting comprehensive system metrics')
        return await systemManager.getSystemMetrics()
      }
    )

    // Configuration Management
    this.registerEnhancedHandler(
      'update-system-config',
      z.record(z.any()),
      z.object({}),
      async (config) => {
        console.log('[Phase3System] Updating system configuration')
        await systemManager.updateConfig(config)
        return {}
      }
    )

    this.registerEnhancedHandler(
      'get-system-config',
      null,
      z.record(z.any()),
      async () => {
        console.log('[Phase3System] Getting system configuration')
        return systemManager.getConfig()
      }
    )

    // Advanced RAG Management
    this.registerEnhancedHandler(
      'advanced-rag-search',
      z.object({
        query: z.string(),
        context: z.object({
          conversationHistory: z.array(z.object({
            role: z.string().optional(),
            content: z.string().optional()
          })).optional(),
          sessionId: z.string().optional(),
          timestamp: z.number().optional()
        }).optional(),
        config: z.record(z.any()).optional()
      }),
      z.array(z.any()),
      async ({ query, context, config }) => {
        console.log(`[Phase3System] Advanced RAG search: "${query}"`)
        
        // Transform context to match QueryContext interface
        const queryContext = context ? {
          conversationHistory: context.conversationHistory?.filter((msg: any) => msg.role && msg.content).map((msg: any) => ({
            role: msg.role as string,
            content: msg.content as string
          })) || [],
          sessionId: context.sessionId || '',
          timestamp: context.timestamp || Date.now()
        } : {
          conversationHistory: [],
          sessionId: '',
          timestamp: Date.now()
        };
        
        return await advancedRAGService.advancedSearch(query, queryContext, config)
      }
    )

    this.registerEnhancedHandler(
      'update-rag-config',
      z.record(z.any()),
      z.object({}),
      async (config) => {
        console.log('[Phase3System] Updating RAG configuration')
        advancedRAGService.updateConfig(config)
        return {}
      }
    )

    this.registerEnhancedHandler(
      'get-rag-config',
      null,
      z.record(z.any()),
      async () => {
        console.log('[Phase3System] Getting RAG configuration')
        return advancedRAGService.getConfig()
      }
    )

    // Service Pool Management
    this.registerEnhancedHandler(
      'get-pool-stats',
      null,
      z.record(z.any()),
      async () => {
        console.log('[Phase3System] Getting service pool statistics')
        return await servicePoolManager.getPoolStats()
      }
    )

    // Plugin Management
    this.registerEnhancedHandler(
      'get-installed-plugins',
      null,
      z.array(z.any()),
      async () => {
        console.log('[Phase3System] Getting installed plugins')
        return pluginSystem.getInstalledPlugins()
      }
    )

    this.registerEnhancedHandler(
      'enable-plugin',
      z.string(),
      z.object({}),
      async (pluginId) => {
        console.log(`[Phase3System] Enabling plugin: ${pluginId}`)
        await pluginSystem.enablePlugin(pluginId)
        return {}
      }
    )

    this.registerEnhancedHandler(
      'disable-plugin',
      z.string(),
      z.object({}),
      async (pluginId) => {
        console.log(`[Phase3System] Disabling plugin: ${pluginId}`)
        await pluginSystem.disablePlugin(pluginId)
        return {}
      }
    )

    this.registerEnhancedHandler(
      'execute-plugin',
      z.object({
        pluginId: z.string(),
        method: z.string(),
        params: z.any()
      }),
      z.any(),
      async ({ pluginId, method, params }) => {
        console.log(`[Phase3System] Executing plugin: ${pluginId}.${method}`)
        return await pluginSystem.executePlugin(pluginId, method, params)
      }
    )

    this.registerEnhancedHandler(
      'get-plugin-stats',
      null,
      z.any(),
      async () => {
        console.log('[Phase3System] Getting plugin system statistics')
        return pluginSystem.getSystemStats()
      }
    )

    // Workflow Management
    this.registerEnhancedHandler(
      'get-workflows',
      null,
      z.array(z.any()),
      async () => {
        console.log('[Phase3System] Getting all workflows')
        return workflowEngine.getWorkflows()
      }
    )

    this.registerEnhancedHandler(
      'get-workflow-templates',
      null,
      z.array(z.any()),
      async () => {
        console.log('[Phase3System] Getting workflow templates')
        return workflowEngine.getTemplates()
      }
    )

    this.registerEnhancedHandler(
      'create-workflow',
      z.record(z.any()),
      z.any(),
      async (workflowData) => {
        console.log(`[Phase3System] Creating workflow: ${workflowData.name}`)
        return await workflowEngine.createWorkflow(workflowData)
      }
    )

    this.registerEnhancedHandler(
      'execute-workflow',
      z.object({
        workflowId: z.string(),
        input: z.any()
      }),
      z.any(),
      async ({ workflowId, input }) => {
        console.log(`[Phase3System] Executing workflow: ${workflowId}`)
        return await workflowEngine.executeWorkflow(workflowId, input)
      }
    )

    this.registerEnhancedHandler(
      'create-workflow-from-template',
      z.object({
        templateId: z.string(),
        customization: z.any()
      }),
      z.any(),
      async ({ templateId, customization }) => {
        console.log(`[Phase3System] Creating workflow from template: ${templateId}`)
        return await workflowEngine.createFromTemplate(templateId, customization)
      }
    )

    this.registerEnhancedHandler(
      'get-workflow-execution',
      z.string(),
      z.any(),
      async (executionId) => {
        console.log(`[Phase3System] Getting workflow execution: ${executionId}`)
        return workflowEngine.getExecution(executionId)
      }
    )

    this.registerEnhancedHandler(
      'get-workflow-executions',
      z.string(),
      z.array(z.any()),
      async (workflowId) => {
        console.log(`[Phase3System] Getting executions for workflow: ${workflowId}`)
        return workflowEngine.getWorkflowExecutions(workflowId)
      }
    )

    this.registerEnhancedHandler(
      'cancel-workflow-execution',
      z.string(),
      z.object({}),
      async (executionId) => {
        console.log(`[Phase3System] Cancelling workflow execution: ${executionId}`)
        await workflowEngine.cancelExecution(executionId)
        return {}
      }
    )

    this.registerEnhancedHandler(
      'get-workflow-stats',
      null,
      z.any(),
      async () => {
        console.log('[Phase3System] Getting workflow statistics')
        return workflowEngine.getWorkflowStats()
      }
    )

    // Telemetry and Audit
    this.registerEnhancedHandler(
      'export-telemetry',
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        types: z.array(z.string()).optional(),
        format: z.enum(['json', 'csv', 'jsonl']).optional()
      }),
      z.string(),
      async (options) => {
        console.log('[Phase3System] Exporting telemetry data')
        const exportOptions = { format: 'json' as const, ...options };
        return await telemetry.exportTelemetry(exportOptions)
      }
    )

    this.registerEnhancedHandler(
      'export-audit',
      z.object({
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        operations: z.array(z.string()).optional(),
        components: z.array(z.string()).optional(),
        format: z.enum(['json', 'csv', 'jsonl']).optional()
      }),
      z.string(),
      async (options) => {
        console.log('[Phase3System] Exporting audit data')
        const exportOptions = { format: 'json' as const, ...options };
        return await telemetry.exportAudit(exportOptions)
      }
    )

    this.registerEnhancedHandler(
      'search-logs',
      z.object({
        text: z.string().optional(),
        type: z.enum(['telemetry', 'audit', 'crash']).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        limit: z.number().optional()
      }),
      z.array(z.any()),
      async (query) => {
        console.log('[Phase3System] Searching logs')
        return await telemetry.searchLogs(query)
      }
    )

    this.registerEnhancedHandler(
      'get-telemetry-summary',
      null,
      z.any(),
      async () => {
        console.log('[Phase3System] Getting telemetry summary')
        return await telemetry.getTelemetrySummary()
      }
    )

    // Performance Testing
    this.registerEnhancedHandler(
      'run-system-diagnostics',
      null,
      z.any(),
      async () => {
        console.log('[Phase3System] Running comprehensive system diagnostics')
        
        const diagnostics: Diagnostics = {
          timestamp: Date.now(),
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpu: process.cpuUsage(),
          platform: process.platform,
          arch: process.arch,
          nodeVersion: process.version
        }

        // Test service pools
        try {
          const poolStats = await servicePoolManager.getPoolStats()
          diagnostics.servicePools = {
            status: 'healthy',
            stats: poolStats
          }
        } catch (error) {
          diagnostics.servicePools = {
            status: 'error',
            error: (error as Error).message
          }
        }

        // Test telemetry
        try {
          const telemetryStats = await telemetry.getTelemetrySummary()
          diagnostics.telemetry = {
            status: 'healthy',
            stats: telemetryStats
          }
        } catch (error) {
          diagnostics.telemetry = {
            status: 'error',
            error: (error as Error).message
          }
        }

        return diagnostics
      }
    )

    // System Control
    this.registerEnhancedHandler(
      'restart-system-component',
      z.string(),
      z.object({}),
      async (component) => {
        console.log(`[Phase3System] Restarting system component: ${component}`)
        
        switch (component) {
          case 'service-pools':
            await servicePoolManager.shutdown()
            await servicePoolManager.initialize()
            break
          case 'plugin-system':
            await pluginSystem.shutdown()
            await pluginSystem.initialize()
            break
          case 'workflow-engine':
            await workflowEngine.shutdown()
            await workflowEngine.initialize()
            break
          default:
            throw new Error(`Unknown system component: ${component}`)
        }
        
        return {}
      }
    )

    console.log('[Phase3System] ✅ All Phase 3 system handlers registered')
  }

  /**
   * Setup real-time system monitoring events
   */
  async startSystemMonitoring(): Promise<void> {
    // Send periodic system metrics to renderer
    setInterval(async () => {
      try {
        const metrics = await systemManager.getSystemMetrics()
        this.sendToRenderer('system:metrics:update', metrics)
      } catch (error) {
        console.error('[Phase3System] Failed to send system metrics:', error)
      }
    }, 30000) // Every 30 seconds

    // Forward system events to renderer
    systemManager.on('health-degraded', (health) => {
      this.sendToRenderer('system:health:degraded', health)
    })

    workflowEngine.on('execution-completed', (execution) => {
      this.sendToRenderer('workflow:execution:completed', execution)
    })

    workflowEngine.on('execution-failed', (execution) => {
      this.sendToRenderer('workflow:execution:failed', execution)
    })

    pluginSystem.on('plugin-enabled', (plugin) => {
      this.sendToRenderer('plugin:enabled', plugin)
    })

    pluginSystem.on('plugin-disabled', (plugin) => {
      this.sendToRenderer('plugin:disabled', plugin)
    })

    console.log('[Phase3System] ✅ Real-time system monitoring started')
  }
}
