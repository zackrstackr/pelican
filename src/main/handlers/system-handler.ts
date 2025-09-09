// src/main/handlers/system-handler.ts - System domain (placeholder)
import { BaseHandler } from './base-handler'
import { z } from 'zod'

export class SystemHandler extends BaseHandler {
  private settings: Record<string, any> = {}

  constructor() {
    super('system')
  }

  register(): void {
    // Get settings
    this.registerHandler(
      'get-settings',
      null,
      z.record(z.any()),
      async () => {
        console.log(`[System] Getting settings`)
        return this.settings
      }
    )

    // Save settings
    this.registerHandler(
      'save-settings',
      z.record(z.any()),
      z.object({}),
      async (newSettings) => {
        console.log(`[System] Saving settings:`, Object.keys(newSettings))
        this.settings = { ...this.settings, ...newSettings }
        return {}
      }
    )

    // All other system methods as placeholders
    const placeholderMethods = [
      'get-health', 'get-diagnostics', 'search-logs', 'export-telemetry',
      'export-audit', 'track-chat-performance', 'track-chat-error',
      'send-ollama-message', 'get-google-performance-metrics', 'memory-manager'
    ]

    placeholderMethods.forEach(method => {
      this.registerSimpleHandler(method, async (...args) => {
        console.log(`[System] Placeholder for ${method}:`, args)
        return { placeholder: true, method, args }
      })
    })

    // Legacy invoke handler
    this.registerSimpleHandler('invoke', async (channel, ...args) => {
      console.warn(`[System] DEPRECATED: Legacy invoke call to ${channel}`)
      return { deprecated: true, channel, args }
    })
  }
}