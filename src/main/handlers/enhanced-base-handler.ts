// src/main/handlers/enhanced-base-handler.ts - Production-ready base handler with retry logic and telemetry
import { ipcMain, BrowserWindow } from 'electron'
import { z } from 'zod'
import { isAllowedChannel } from '../../shared/ipc-schemas'
import { telemetry } from '../core/telemetry'
import { createHash } from 'crypto'
import { buildSuccessEnvelope, buildErrorEnvelope } from '../ipc'

interface RetryOptions {
  maxAttempts?: number
  baseDelay?: number
  maxDelay?: number
  exponentialBackoff?: boolean
  retryCondition?: (error: any) => boolean
}

interface PerformanceMetrics {
  handlerName: string
  method: string
  executionTime: number
  success: boolean
  attemptCount: number
  error?: string
  inputSize?: number
  outputSize?: number
}

// Track registered channels to prevent duplicates
const registeredChannels = new Set<string>()

export abstract class EnhancedBaseHandler {
  protected readonly domain: string
  protected mainWindow: BrowserWindow | null = null
  private readonly defaultRetryOptions: RetryOptions = {
    maxAttempts: 3,
    baseDelay: 1000,
    maxDelay: 10000,
    exponentialBackoff: true,
    retryCondition: (error: any) => {
      // Retry on network errors, timeouts, service unavailable
      return error.code === 'ECONNREFUSED' || 
             error.code === 'ENOTFOUND' ||
             error.code === 'ECONNABORTED' ||
             error.message?.includes('timeout') ||
             error.message?.includes('service unavailable')
    }
  }

  constructor(domain: string) {
    this.domain = domain
  }

  /**
   * Set the main window reference for sending events to renderer
   */
  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window
  }

  /**
   * Send event to renderer window with telemetry
   */
  protected sendToRenderer(channel: string, ...args: any[]): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, ...args)
      
      telemetry.trackEvent({
        type: 'system_event',
        category: 'ipc',
        action: 'send_to_renderer',
        label: channel,
        metadata: {
          domain: this.domain,
          argCount: args.length
        }
      })
    }
  }

  /**
   * Execute operation with retry logic and telemetry
   */
  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    const config = { ...this.defaultRetryOptions, ...options }
    let lastError: any
    
    for (let attempt = 1; attempt <= config.maxAttempts!; attempt++) {
      try {
        const result = await operation()
        
        // Track successful retry if it took more than one attempt
        if (attempt > 1) {
          telemetry.trackEvent({
            type: 'performance',
            category: 'retry',
            action: 'success_after_retry',
            label: this.domain,
            value: attempt,
            metadata: { finalAttempt: attempt }
          })
        }
        
        return result
      } catch (error: any) {
        lastError = error
        
        // Check if we should retry
        if (attempt === config.maxAttempts || !config.retryCondition!(error)) {
          throw error
        }
        
        // Calculate delay with exponential backoff
        const delay = config.exponentialBackoff! 
          ? Math.min(config.baseDelay! * Math.pow(2, attempt - 1), config.maxDelay!)
          : config.baseDelay!
        
        telemetry.trackEvent({
          type: 'performance',
          category: 'retry',
          action: 'attempt_failed',
          label: this.domain,
          value: attempt,
          metadata: {
            error: error.message,
            nextDelay: delay
          }
        })
        
        await this.delay(delay)
      }
    }
    
    throw lastError
  }

  /**
   * Register a typed IPC handler with automatic validation, retry logic, and telemetry
   * PROTECTED AGAINST DUPLICATE REGISTRATION
   */
  protected registerEnhancedHandler<TInput = any, TOutput = any>(
    method: string,
    inputSchema: z.ZodSchema<TInput> | null,
    outputSchema: z.ZodSchema<TOutput> | null,
    handler: (input: TInput, event?: Electron.IpcMainInvokeEvent) => Promise<TOutput>,
    retryOptions?: RetryOptions
  ): void {
    const channel = `${this.domain}:${method}`

    // Guard: ensure channel uses an allowed prefix
    if (!isAllowedChannel(channel)) {
      throw new Error(`Blocked registration for disallowed IPC channel: ${channel}`)
    }
    
    // CRITICAL FIX: Check for duplicate registration
    if (registeredChannels.has(channel)) {
      console.warn(`[${this.domain}] ⚠️ Handler ${channel} already registered, skipping duplicate`)
      return
    }
    
    registeredChannels.add(channel)
    
    ipcMain.handle(channel, async (event, ...args) => {
      const startTime = Date.now()
      const operationId = this.generateOperationId(method, args)
      let attemptCount = 0
      
      try {
        // Track operation start
        telemetry.trackEvent({
          type: 'operation',
          category: 'ipc',
          action: 'handler_start',
          label: channel,
          metadata: {
            operationId,
            inputSize: JSON.stringify(args).length
          }
        })

        const result = await this.executeWithRetry(async () => {
          attemptCount++
          
          // Validate input if schema provided
          let validatedInput: TInput
          if (inputSchema) {
            if (args.length === 1) {
              validatedInput = inputSchema.parse(args[0])
            } else {
              validatedInput = inputSchema.parse(args)
            }
          } else {
            validatedInput = args.length === 1 ? args[0] : args
          }

          // Execute handler with event context
          const handlerResult = await handler(validatedInput, event)

          // Validate output if schema provided
          let validatedOutput: TOutput
          if (outputSchema) {
            validatedOutput = outputSchema.parse(handlerResult)
          } else {
            validatedOutput = handlerResult
          }

          return validatedOutput
        }, retryOptions)

        const executionTime = Date.now() - startTime
        
        // Track performance metrics
        this.trackPerformanceMetrics({
          handlerName: this.domain,
          method,
          executionTime,
          success: true,
          attemptCount,
          inputSize: JSON.stringify(args).length,
          outputSize: JSON.stringify(result).length
        })

        // Audit successful operation
        await telemetry.auditOperation({
          operation: method,
          component: this.domain,
          actor: 'user',
          success: true,
          duration: executionTime,
          inputHash: this.hashInput(args),
          metadata: { operationId, attemptCount }
        })

        // Return standardized envelope (with back-compat flags)
        return buildSuccessEnvelope<TOutput>(result)

      } catch (error: any) {
        const executionTime = Date.now() - startTime
        
        console.error(`[${this.domain}] Handler error on ${method}:`, error)
        
        // Track performance metrics for failed operation
        this.trackPerformanceMetrics({
          handlerName: this.domain,
          method,
          executionTime,
          success: false,
          attemptCount,
          error: error.message,
          inputSize: JSON.stringify(args).length
        })

        // Track error event
        telemetry.trackEvent({
          type: 'error',
          category: 'ipc',
          action: 'handler_error',
          label: channel,
          metadata: {
            operationId,
            error: error.message,
            stack: error.stack,
            attemptCount
          }
        })

        // Audit failed operation
        await telemetry.auditOperation({
          operation: method,
          component: this.domain,
          actor: 'user',
          success: false,
          duration: executionTime,
          inputHash: this.hashInput(args),
          metadata: { 
            operationId, 
            attemptCount,
            error: error.message 
          }
        })
        
        // Return standardized error envelope (with back-compat flags)
        return buildErrorEnvelope<TOutput>(error.message || 'Handler execution failed')
      }
    })

    console.log(`[${this.domain}] ✅ Registered enhanced handler: ${channel}`)
  }

  /**
   * Track performance metrics
   */
  private trackPerformanceMetrics(metrics: PerformanceMetrics): void {
    telemetry.trackEvent({
      type: 'performance',
      category: 'handler',
      action: metrics.success ? 'execution_success' : 'execution_failure',
      label: `${metrics.handlerName}:${metrics.method}`,
      value: metrics.executionTime,
      metadata: {
        ...metrics,
        timestamp: new Date().toISOString()
      }
    })

    // Track slow operations
    if (metrics.executionTime > 5000) {
      telemetry.trackEvent({
        type: 'performance',
        category: 'slow_operation',
        action: 'slow_handler',
        label: `${metrics.handlerName}:${metrics.method}`,
        value: metrics.executionTime,
        metadata: metrics
      })
    }
  }

  /**
   * Generate unique operation ID for tracking
   */
  private generateOperationId(method: string, args: any[]): string {
    const timestamp = Date.now()
    const hash = createHash('sha256')
      .update(`${this.domain}:${method}:${timestamp}`)
      .digest('hex')
      .substring(0, 8)
    return `${this.domain}_${method}_${hash}`
  }

  /**
   * Hash input for audit purposes
   */
  private hashInput(args: any[]): string {
    return createHash('sha256')
      .update(JSON.stringify(args))
      .digest('hex')
      .substring(0, 16)
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Register a simple handler with enhanced features
   */
  protected registerEnhancedSimpleHandler<TOutput = any>(
    method: string,
    handler: (...args: any[]) => Promise<TOutput>,
    retryOptions?: RetryOptions
  ): void {
    this.registerEnhancedHandler(
      method, 
      null, 
      null, 
      async (input) => handler(...(Array.isArray(input) ? input : [input])),
      retryOptions
    )
  }

  /**
   * Backward compatibility - regular handler registration
   */
  protected registerHandler<TInput = any, TOutput = any>(
    method: string,
    inputSchema: z.ZodSchema<TInput> | null,
    outputSchema: z.ZodSchema<TOutput> | null,
    handler: (input: TInput, event?: Electron.IpcMainInvokeEvent) => Promise<TOutput>
  ): void {
    this.registerEnhancedHandler(method, inputSchema, outputSchema, handler)
  }

  /**
   * Backward compatibility - simple handler registration
   */
  protected registerSimpleHandler<TOutput = any>(
    method: string,
    handler: (...args: any[]) => Promise<TOutput>
  ): void {
    this.registerEnhancedSimpleHandler(method, handler)
  }

  /**
   * Static method to clear all registered channels (for testing/cleanup)
   */
  static clearRegisteredChannels(): void {
    registeredChannels.clear()
  }

  /**
   * Static method to check if a channel is registered
   */
  static isChannelRegistered(channel: string): boolean {
    return registeredChannels.has(channel)
  }

  /**
   * Abstract method that each domain handler must implement
   */
  abstract register(): void
}
