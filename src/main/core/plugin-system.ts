// Plugin System - Phase 3 Production
import { log } from '../utils/safeLogger'
import { EventEmitter } from 'events'

export interface Plugin {
  name: string
  version: string
  description: string
  enabled: boolean
  initialize?: () => Promise<void>
  shutdown?: () => Promise<void>
}

export class PluginSystem extends EventEmitter {
  private plugins: Map<string, Plugin> = new Map()
  private initialized: boolean = false

  constructor() {
    super()
  }

  async initialize(): Promise<void> {
    this.initialized = true
    log.info('$1', 'initialized')
  }

  async loadPlugin(plugin: Plugin): Promise<void> {
    if (!this.initialized) {
      throw new Error('Plugin system not initialized')
    }

    this.plugins.set(plugin.name, plugin)
    
    if (plugin.initialize && plugin.enabled) {
      await plugin.initialize()
    }

    log.info('$1', 'initialized')
    this.emit('plugin-enabled', plugin)
  }

  getPlugin(name: string): Plugin | undefined {
    return this.plugins.get(name)
  }

  getEnabledPlugins(): Plugin[] {
    return Array.from(this.plugins.values()).filter(p => p.enabled)
  }

  async enablePlugin(name: string): Promise<void> {
    const plugin = this.plugins.get(name)
    if (!plugin) {
      throw new Error(`Plugin not found: ${name}`)
    }

    plugin.enabled = true
    if (plugin.initialize) {
      await plugin.initialize()
    }

    log.info('$1', 'initialized')
  }

  async disablePlugin(name: string): Promise<void> {
    const plugin = this.plugins.get(name)
    if (!plugin) {
      throw new Error(`Plugin not found: ${name}`)
    }

    plugin.enabled = false
    if (plugin.shutdown) {
      await plugin.shutdown()
    }

    log.info('$1', 'initialized')
    this.emit('plugin-disabled', plugin)
  }

  async shutdown(): Promise<void> {
    for (const plugin of this.getEnabledPlugins()) {
      if (plugin.shutdown) {
        await plugin.shutdown()
      }
    }
    this.plugins.clear()
    log.info('$1', 'initialized')
  }

  getSystemStats(): Record<string, any> {
    return {
      total: this.plugins.size,
      enabled: this.getEnabledPlugins().length,
      disabled: Array.from(this.plugins.values()).filter(p => !p.enabled).length
    }
  }

  getInstalledPlugins(): Plugin[] {
    return Array.from(this.plugins.values())
  }

  async executePlugin(pluginId: string, method: string, _params: any): Promise<any> {
    const plugin = this.plugins.get(pluginId)
    if (!plugin) throw new Error(`Plugin not found: ${pluginId}`)
    // Stub: method routing not implemented
    log.info('PluginSystem', `executePlugin ${pluginId}.${method}`)
    return { ok: true }
  }
}

export const pluginSystem = new PluginSystem()
