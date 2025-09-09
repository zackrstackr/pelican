// src/main/handlers/plugins-handler.ts - Plugins domain (placeholder)
import { BaseHandler } from './base-handler'
import { PluginSchema } from '../../shared/ipc-schemas'
import { z } from 'zod'

export class PluginsHandler extends BaseHandler {
  private plugins: any[] = []

  constructor() {
    super('plugins')
  }

  register(): void {
    // List installed plugins
    this.registerHandler(
      'list-installed',
      null,
      z.array(PluginSchema),
      async () => {
        console.log(`[Plugins] Listing ${this.plugins.length} plugins`)
        return this.plugins
      }
    )

    // All other plugin methods as placeholders
    const placeholderMethods = [
      'get-state', 'install', 'uninstall', 'enable', 'disable', 'update',
      'search-registry', 'execute', 'get-config', 'set-config'
    ]

    placeholderMethods.forEach(method => {
      this.registerSimpleHandler(method, async (...args) => {
        console.log(`[Plugins] Placeholder for ${method}:`, args)
        return { placeholder: true, method, args }
      })
    })
  }
}
