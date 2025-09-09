// src/main/handlers/base-handler.ts - Base handler with zod validation and window support
import { ipcMain, BrowserWindow } from 'electron'
import { z } from 'zod'
import { isAllowedChannel } from '../../shared/ipc-schemas'
import { buildSuccessEnvelope, buildErrorEnvelope } from '../ipc'

// Track registered channels to prevent duplicates
const registeredChannels = new Set<string>()

export abstract class BaseHandler {
  protected readonly domain: string
  protected mainWindow: BrowserWindow | null = null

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
   * Send event to renderer window
   */
  protected sendToRenderer(channel: string, ...args: any[]): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, ...args)
    }
  }

  /**
   * Register a typed IPC handler with automatic validation
   * PROTECTED AGAINST DUPLICATE REGISTRATION
   */
  protected registerHandler<TInput = any, TOutput = any>(
    method: string,
    inputSchema: z.ZodSchema<TInput> | null,
    outputSchema: z.ZodSchema<TOutput> | null,
    handler: (input: TInput, event?: Electron.IpcMainInvokeEvent) => Promise<TOutput>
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
      try {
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
        const result = await handler(validatedInput, event)

        // Validate output if schema provided
        let validatedOutput: TOutput
        if (outputSchema) {
          validatedOutput = outputSchema.parse(result)
        } else {
          validatedOutput = result
        }

        // Return standardized envelope (with back-compat flags)
        return buildSuccessEnvelope<TOutput>(validatedOutput)

      } catch (error: any) {
        console.error(`[${this.domain}] Handler error on ${method}:`, error)
        
        // Return standardized error envelope (with back-compat flags)
        return buildErrorEnvelope<TOutput>(error.message || 'Handler execution failed')
      }
    })

    console.log(`[${this.domain}] ✅ Registered handler: ${channel}`)
  }

  /**
   * Register a simple handler without input/output validation
   */
  protected registerSimpleHandler<TOutput = any>(
    method: string,
    handler: (...args: any[]) => Promise<TOutput>
  ): void {
    this.registerHandler(method, null, null, async (input) => handler(...(Array.isArray(input) ? input : [input])))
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
