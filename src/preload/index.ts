// src/preload/index.ts - Typed preload facade (single source of truth)

// CRITICAL: Install EPIPE protection FIRST, before any console.log calls
import { installPreloadEPIPEProtection } from './epipe-protection'
installPreloadEPIPEProtection()

import { contextBridge, ipcRenderer } from 'electron'
import type { PuffinAPI, ResultEnvelope } from '../types/api'

console.log('[Preload] Starting typed facade initialization...')

// =============================================================================
// SECURE IPC WRAPPER - Enforces result envelope pattern
// =============================================================================

// Custom error class for IPC timeouts
class IPCTimeoutError extends Error {
  constructor(
    message: string,
    public readonly channel: string,
    public readonly timeout: number
  ) {
    super(message)
    this.name = 'IPCTimeoutError'
  }
}
async function secureInvoke<T = any>(channel: string, ...args: any[]): Promise<ResultEnvelope<T>> {
  console.log('🧪 DEBUG: secureInvoke called with channel:', channel, 'args:', args);
  // IPC timeout configuration - different timeouts for different operations
  const getTimeoutForChannel = (channelName: string): number => {
    if (channelName.startsWith('canvas:')) return 15000      // Canvas operations: 15s
    if (channelName.startsWith('memory:')) return 30000      // Memory operations: 30s 
    if (channelName.startsWith('chat:')) return 120000       // Chat operations: 120s to accommodate model latency
    return 10000  // Default: 10s for other operations
  }
  
  const timeout = getTimeoutForChannel(channel)
  
  try {
    // Simplified timeout implementation without scoping issues
    const createTimeoutPromise = (ms: number) => {
      let timeoutHandle: NodeJS.Timeout
      const promise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new IPCTimeoutError(
            `IPC timeout after ${ms}ms for channel: ${channel}`,
            channel,
            ms
          ))
        }, ms)
      })
      return { promise, cleanup: () => clearTimeout(timeoutHandle) }
    }

    const timeoutObj = createTimeoutPromise(timeout)
    
    // Race between actual IPC call and timeout
    const result = await Promise.race([
      ipcRenderer.invoke(channel, ...args),
      timeoutObj.promise
    ]).finally(() => {
      // Always cleanup timeout
      timeoutObj.cleanup()
    })
    
    console.log('🧪 DEBUG: secureInvoke result:', result);
    
    // Ensure all responses follow ResultEnvelope pattern
    if (typeof result === 'object' && result !== null && 'success' in result) {
      return result as ResultEnvelope<T>
    }
    
    // Wrap non-envelope responses for backwards compatibility
    return { success: true, data: result }
  } catch (error: any) {
    // Enhanced error handling with error categorization
    let errorCategory = 'unknown'
    let errorMessage = error.message || 'IPC call failed'
    
    if (error instanceof IPCTimeoutError) {
      errorCategory = 'timeout'
      errorMessage = `Request timeout: ${error.message}`
    } else if (error.code === 'ECONNRESET') {
      errorCategory = 'connection'
      errorMessage = 'Connection lost to main process'
    } else if (error.code === 'EPERM') {
      errorCategory = 'permission'
      errorMessage = 'Permission denied for operation'
    }
    
    console.error(`[Preload] IPC Error [${errorCategory}] on ${channel}:`, error)
    
    // Emit telemetry for monitoring IPC health (use globalThis for Node-safe typing)
    const g: any = (typeof globalThis !== 'undefined') ? (globalThis as any) : undefined
    if (g && g.__telemetry) {
      g.__telemetry.emit('ipc_error', {
        channel,
        category: errorCategory,
        timeout,
        args: args.length,
        timestamp: Date.now()
      })
    }
    
    return { success: false, error: errorMessage }
  }
}

// =============================================================================
// DOMAIN: CHAT/STREAM
// =============================================================================
const chatAPI = {
  chatWithAI: async (request) => secureInvoke('chat:with-ai', request),
  startChatStream: async (request) => {
    if (process.env.NODE_ENV === 'development') console.warn('[Preload] DEPRECATED: api.chat.startChatStream → use api.chat.start instead')
    return secureInvoke('chat:start-stream', request)
  },
  start: async (request) => secureInvoke('chat:start-stream', request),
  stopChatStream: async (streamId) => {
    if (process.env.NODE_ENV === 'development') console.warn('[Preload] DEPRECATED: api.chat.stopChatStream → use api.chat.abort instead')
    return secureInvoke('chat:stop-stream', streamId)
  },
  abort: async (streamId) => secureInvoke('chat:stop-stream', streamId),
  getStatus: async () => secureInvoke('chat:get-status'),
  onChatStreamChunk: (callback) => {
    ipcRenderer.on('chat:stream-chunk', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('chat:stream-chunk')
  },
  onChatStreamComplete: (callback) => {
    ipcRenderer.on('chat:stream-complete', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('chat:stream-complete')
  },
  onChatStreamError: (callback) => {
    ipcRenderer.on('chat:stream-error', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('chat:stream-error')
  },
  // Debug API (DEV only)
  ...(process.env.NODE_ENV === 'development' ? {
    debugLastParams: async (traceId) => secureInvoke('chat:debug-last-params', traceId),
    onDebugParams: (callback) => {
      ipcRenderer.on('chat:debug-params', (_, data) => callback(data))
      return () => ipcRenderer.removeAllListeners('chat:debug-params')
    }
  } : {}),
  // Telemetry event listeners
  onParamsApplied: (callback) => {
    ipcRenderer.on('chat:params-applied', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('chat:params-applied')
  },
  onParamsRejected: (callback) => {
    ipcRenderer.on('chat:params-rejected', (_, data) => callback(data))
    return () => ipcRenderer.removeAllListeners('chat:params-rejected')
  }
}

// =============================================================================
// DOMAIN: MODELS
// =============================================================================
const modelsAPI = {
  getOllamaModels: async () => secureInvoke('models:get-ollama'),
  list: async () => secureInvoke('models:get-ollama'),
  setActiveModel: async (modelName) => secureInvoke('models:set-active', modelName),
  checkOllamaStatus: async () => secureInvoke('models:check-ollama-status'),
  health: async () => secureInvoke('models:health'),
  pullModel: async (modelName) => secureInvoke('models:pull', modelName),
  deleteModel: async (modelName) => secureInvoke('models:delete', modelName),
  startOllama: async () => secureInvoke('models:start-ollama'),
  createModelFromFile: async (name, modelfile) => secureInvoke('models:create', { name, modelfile })
}

// =============================================================================
// DOMAIN: MEMORY
// =============================================================================
const memoryAPI = {
  // New session APIs
  getSession: async (id) => secureInvoke('memory:get-session', id),
  list: async (limit) => secureInvoke('memory:list', limit),
  append: async (id, turn) => secureInvoke('memory:append', id, turn),
  export: async (arg) => {
    if (typeof arg === 'string') return secureInvoke('memory:export', arg)
    return secureInvoke('memory:export', arg)
  },
  import: async (srcPath) => secureInvoke('memory:import', srcPath),
  wipe: async () => secureInvoke('memory:wipe'),
  stats: async () => secureInvoke('memory:stats'),
  summarizeIfNeeded: async (sessionId, thresholdTokens, debounceMs) => secureInvoke('memory:summarize', { sessionId, thresholdTokens, debounceMs }),
  prune: async (opts) => secureInvoke('memory:prune', opts),
  // Legacy retained
  searchMemory: async (query, limit) => secureInvoke('memory:search', query, limit),
  setMemoryEnabled: async (enabled) => secureInvoke('memory:set-enabled', enabled),
  resetMemory: async () => secureInvoke('memory:reset'),
  getMemoryStats: async () => secureInvoke('memory:get-stats'),
  checkChromaStatus: async () => secureInvoke('memory:check-chroma-status'),
  startChroma: async () => secureInvoke('memory:start-chroma'),
  addMemorySummary: async (content, metadata) => secureInvoke('memory:add-summary', content, metadata),
  createMemorySummary: async (messages) => secureInvoke('memory:create-summary', messages),
  enrichWithMemory: async (content) => secureInvoke('memory:enrich', content),
  clearMemory: async () => secureInvoke('memory:clear'),
  updateMemorySettings: async (settings) => secureInvoke('memory:update-settings', settings),
  getMemoryStore: async () => secureInvoke('memory:get-store'),
  searchContext: async (query) => secureInvoke('memory:search-context', query),
  getContextDebugInfo: async () => secureInvoke('memory:get-debug-info')
}

// =============================================================================
// DOMAIN: CHROMA
// =============================================================================
type ChromaStats = { collections: number; documents: number };

const chromaAPI = {
  waitUntilReady: async (): Promise<boolean> => {
    const result = await secureInvoke('memory:wait-until-ready');
    return result.success;
  },
  stats: async (): Promise<ChromaStats> => {
    const result = await secureInvoke<ChromaStats>('memory:chroma-stats');
    if (!result.success) throw new Error(result.error || 'Failed to get Chroma stats');
    return result.data!;
  },
};

// =============================================================================
// DOMAIN: CONTEXT
// =============================================================================
const contextAPI = {
  index: async (items) => secureInvoke('context:index', items),
  remove: async (payload) => secureInvoke('context:remove', payload),
  search: async (payload) => secureInvoke('context:search', payload),
  onProgress: (callback) => {
    ipcRenderer.on('context:index:progress', (_, event) => callback(event));
    return () => ipcRenderer.removeAllListeners('context:index:progress');
  }
}

// =============================================================================
// DOMAIN: FILESYSTEM
// =============================================================================
const fileSystemAPI = {
  fsReadFile: async (path) => secureInvoke('fs:read-file', path),
  fsCreateFile: async (path, content) => secureInvoke('fs:create-file', path, content),
  fsCreateDirectory: async (path) => secureInvoke('fs:create-directory', path),
  fsDelete: async (path) => secureInvoke('fs:delete', path),
  fsRename: async (oldPath, newPath) => secureInvoke('fs:rename', oldPath, newPath),
  fsCopy: async (srcPath, destPath) => secureInvoke('fs:copy', srcPath, destPath),
  listDirectory: async (path) => secureInvoke('fs:list-directory', path),
  getFileInfo: async (path) => secureInvoke('fs:get-file-info', path),
  openFileDialog: async (options) => secureInvoke('fs:open-file-dialog', options),
  fsSaveFileDialog: async (filename, content) => secureInvoke('fs:save-file-dialog', filename, content),
  onContextMenuCommand: (callback) => {
    ipcRenderer.on('fs:context-menu-command', (_, command, path) => callback(command, path))
  }
}

// =============================================================================
// DOMAIN: CANVAS
// =============================================================================

// B1 Canvas Workspace API (immutable, frozen)
// This is the specific API required by the B1 specification
const canvasWorkspaceAPI = Object.freeze({
  // ===== PHASE 4A - CANVAS DOCUMENT API =====
  
  // Document operations (Phase 4A)
  open: async (docId?: string) => {
    const result = await secureInvoke('canvas:open', { docId })
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to open document')
    }
  },
  
  save: async (doc: any) => {
    const result = await secureInvoke('canvas:save', { doc })
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to save document')
    }
  },
  
  saveAs: async (doc: any, title?: string) => {
    const result = await secureInvoke('canvas:saveAs', { doc, title })
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to save document as new')
    }
  },
  
  listRecentDocs: async () => {
    const result = await secureInvoke('canvas:listRecentDocs')
    if (result.success) {
      return result.data || []
    } else {
      throw new Error(result.error || 'Failed to list recent documents')
    }
  },
  
  exportDoc: async (docId: string, format: 'canvas' | 'markdown' = 'canvas') => {
    const result = await secureInvoke('canvas:exportDoc', { docId, format })
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to export document')
    }
  },
  
  importDoc: async (content: string, title?: string) => {
    const result = await secureInvoke('canvas:importDoc', { content, title })
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to import document')
    }
  },
  
  getRecovery: async (docId?: string) => {
    const result = await secureInvoke('canvas:getRecovery', docId)
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to get recovery data')
    }
  },
  
  clearRecovery: async (docId: string) => {
    const result = await secureInvoke('canvas:clearRecovery', docId)
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to clear recovery data')
    }
  },

  // ===== EXISTING FILE-LEVEL API (BACKWARD COMPATIBILITY) =====
  
  list: async () => {
    const result = await secureInvoke('canvas:list')
    // Unwrap the result envelope and return the data directly
    if (result.success) {
      return result.data || []
    } else {
      throw new Error(result.error || 'Failed to list canvas files')
    }
  },
  read: async (path: string) => {
    const result = await secureInvoke('canvas:read', path)
    // Unwrap the result envelope and return the data directly  
    if (result.success) {
      return result.data || { content: '', language: undefined }
    } else {
      throw new Error(result.error || 'Failed to read canvas file')
    }
  },
  write: async (path: string, content: string) => {
    const result = await secureInvoke('canvas:write', path, content)
    if (!result.success) {
      throw new Error(result.error || 'Failed to write canvas file')
    }
  },
  delete: async (path: string) => {
    const result = await secureInvoke('canvas:delete', path)
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete canvas file')
    }
  },
  onUpdated: (callback: (event: { eventType: string; filename: string; timestamp: number }) => void) => {
    // Listen for filesystem change events from main process
    
    const handler = (_event: any, data: { eventType: string; filename: string; timestamp: number }) => {
      callback(data)
    }
    
    ipcRenderer.on('canvas:updated', handler)
    
    // Return cleanup function
    return () => {
      ipcRenderer.off('canvas:updated', handler)
    }
  },
  rename: async (oldPath: string, newPath: string) => {
    const result = await secureInvoke('canvas:rename', { oldPath, newPath })
    if (!result.success) {
      throw new Error(result.error || 'Failed to rename')
    }
    return result.data
  },
  move: async (paths: string[], newDir: string) => {
    const result = await secureInvoke('canvas:move', { paths, newDir })
    if (!result.success) {
      throw new Error(result.error || 'Failed to move')
    }
    return result.data
  },
  mkdir: async (dir: string) => {
    const result = await secureInvoke('canvas:mkdir', dir)
    if (!result.success) {
      throw new Error(result.error || 'Failed to create directory')
    }
    return result.data
  },
  writeVersioned: async (path: string, content: string) => {
    const result = await secureInvoke('canvas:writeVersioned', path, content)
    if (!result.success) {
      throw new Error(result.error || 'Failed to write (versioned)')
    }
    return result.data
  },
  applySuggestion: async (payload: { 
    suggestionId: string
    content: string
    language: string
    targetPath?: string
    preview?: boolean
  }) => {
    const result = await secureInvoke('canvas:applySuggestion', payload)
    if (!result.success) {
      throw new Error(result.error || 'Failed to apply suggestion')
    }
    return result.data
  },
  onSuggestionApplied: (callback: (event: { 
    suggestionId: string
    path: string
    preview: boolean
    timestamp: number
  }) => void) => {
    const handler = (_event: any, data: { 
      suggestionId: string
      path: string
      preview: boolean
      timestamp: number
    }) => {
      callback(data)
    }
    
    ipcRenderer.on('canvas:suggestionApplied', handler)
    
    // Return cleanup function
    return () => {
      ipcRenderer.off('canvas:suggestionApplied', handler)
    }
  },
  listRecent: async () => {
    const result = await secureInvoke('canvas:listRecent')
    if (result.success) {
      return result.data || []
    } else {
      throw new Error(result.error || 'Failed to list recent files')
    }
  },
  export: async (payload: { 
    files?: string[]; 
    format?: 'canvas' | 'markdown'; 
    metadata?: Record<string, any> 
  } = {}) => {
    const result = await secureInvoke('canvas:export', payload)
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to export canvas')
    }
  },
  import: async (payload: { 
    content: string; 
    overwrite?: boolean; 
    targetDir?: string 
  }) => {
    const result = await secureInvoke('canvas:import', payload)
    if (result.success) {
      return result.data
    } else {
      throw new Error(result.error || 'Failed to import canvas document')
    }
  }
})

// =============================================================================
// DOMAIN: AGENTS
// =============================================================================
const agentsAPI = {
  agentCreate: async (agent) => secureInvoke('agents:create', agent),
  agentStart: async (agentId) => secureInvoke('agents:start', agentId),
  agentStop: async (agentId) => secureInvoke('agents:stop', agentId),
  agentDelete: async (agentId) => secureInvoke('agents:delete', agentId),
  agentGet: async (agentId) => secureInvoke('agents:get', agentId),
  agentList: async () => secureInvoke('agents:list'),
  agentGetStatus: async (agentId) => secureInvoke('agents:get-status', agentId),
  agentGetSystemStatus: async () => secureInvoke('agents:get-system-status'),
  agentExecuteTask: async (agentId, task) => secureInvoke('agents:execute-task', agentId, task),
  getAgentRegistry: async () => secureInvoke('agents:get-registry'),
  getActiveAgent: async () => secureInvoke('agents:get-active'),
  updateAgent: async (agentId, updates) => secureInvoke('agents:update', agentId, updates),
  setActiveAgent: async (agentId) => secureInvoke('agents:set-active', agentId),
  cloneAgent: async (agentId, newName) => secureInvoke('agents:clone', agentId, newName),
  executeAgentTool: async (agentId, toolName, params) => secureInvoke('agents:execute-tool', agentId, toolName, params),
  getAvailableTools: async () => secureInvoke('agents:get-available-tools'),
  getAllToolsWithSecurity: async () => secureInvoke('agents:get-all-tools-with-security'),
  getToolSecurityInfo: async (toolName) => secureInvoke('agents:get-tool-security-info', toolName),
  getSecurityConfig: async () => secureInvoke('agents:get-security-config'),
  updateSecurityConfig: async (config) => secureInvoke('agents:update-security-config', config),
  getAgentAuditLog: async (agentId) => secureInvoke('agents:get-audit-log', agentId)
}

// =============================================================================
// DOMAIN: PLUGINS
// =============================================================================
const pluginsAPI = {
  pluginListInstalled: async () => secureInvoke('plugins:list-installed'),
  pluginGetState: async (pluginId) => secureInvoke('plugins:get-state', pluginId),
  pluginInstall: async (pluginId) => secureInvoke('plugins:install', pluginId),
  pluginUninstall: async (pluginId) => secureInvoke('plugins:uninstall', pluginId),
  pluginEnable: async (pluginId) => secureInvoke('plugins:enable', pluginId),
  pluginDisable: async (pluginId) => secureInvoke('plugins:disable', pluginId),
  pluginUpdate: async (pluginId) => secureInvoke('plugins:update', pluginId),
  pluginSearchRegistry: async (query) => secureInvoke('plugins:search-registry', query),
  pluginExecute: async (pluginId, method, params) => secureInvoke('plugins:execute', pluginId, method, params),
  pluginGetConfig: async (pluginId) => secureInvoke('plugins:get-config', pluginId),
  pluginSetConfig: async (pluginId, config) => secureInvoke('plugins:set-config', pluginId, config)
}

// =============================================================================
// DOMAIN: TOOLS & WORKFLOWS
// =============================================================================
const toolsAPI = {
  // Tuning
  getAvailableModelsForTuning: async () => secureInvoke('tools:get-available-models-for-tuning'),
  getAllTuningDatasets: async () => secureInvoke('tools:get-all-tuning-datasets'),
  getAllTuningJobs: async () => secureInvoke('tools:get-all-tuning-jobs'),
  createTuningDataset: async (dataset) => secureInvoke('tools:create-tuning-dataset', dataset),
  updateTuningDataset: async (datasetId, updates) => secureInvoke('tools:update-tuning-dataset', datasetId, updates),
  exportTuningDataset: async (datasetId) => secureInvoke('tools:export-tuning-dataset', datasetId),
  exportDataset: async (datasetId) => secureInvoke('tools:export-dataset', datasetId),
  deleteDataset: async (datasetId) => secureInvoke('tools:delete-dataset', datasetId),
  startTuningJob: async (config) => secureInvoke('tools:start-tuning-job', config),
  cancelTuningJob: async (jobId) => secureInvoke('tools:cancel-tuning-job', jobId),
  deleteTuningJob: async (jobId) => secureInvoke('tools:delete-tuning-job', jobId),
  
  // Code Generation
  getAvailableModels: async () => secureInvoke('tools:get-available-models'),
  selectBestCodeModel: async () => secureInvoke('tools:select-best-code-model'),
  generateCode: async (prompt, language) => secureInvoke('tools:generate-code', prompt, language),
  
  // Workflows
  workflowGetAll: async () => secureInvoke('tools:workflow-get-all'),
  workflowGetStats: async () => secureInvoke('tools:workflow-get-stats'),
  workflowGetTemplates: async () => secureInvoke('tools:workflow-get-templates'),
  workflowGetExecutions: async () => secureInvoke('tools:workflow-get-executions'),
  workflowCreate: async (workflow) => secureInvoke('tools:workflow-create', workflow),
  workflowCreateFromTemplate: async (templateId, params) => secureInvoke('tools:workflow-create-from-template', templateId, params),
  workflowTrigger: async (workflowId, input) => secureInvoke('tools:workflow-trigger', workflowId, input),
  workflowDelete: async (workflowId) => secureInvoke('tools:workflow-delete', workflowId),
  workflowUpdate: async (workflowId, updates) => secureInvoke('tools:workflow-update', workflowId, updates),
  
  // Browser
  browserCreateSession: async (options) => secureInvoke('tools:browser-create-session', options),
  
  // Reddit
  redditGetStatus: async () => secureInvoke('tools:reddit-get-status'),
  redditAgentGetConfig: async () => secureInvoke('tools:reddit-agent-get-config'),
  redditAgentGetStats: async () => secureInvoke('tools:reddit-agent-get-stats'),
  redditAuthenticate: async (credentials) => secureInvoke('tools:reddit-authenticate', credentials),
  redditAgentStart: async () => secureInvoke('tools:reddit-agent-start'),
  redditAgentStop: async () => secureInvoke('tools:reddit-agent-stop'),
  redditAgentUpdateConfig: async (config) => secureInvoke('tools:reddit-agent-update-config', config),
  redditDisconnect: async () => secureInvoke('tools:reddit-disconnect'),
  
  // Model UI
  getModelAvatar: async (modelName) => secureInvoke('tools:get-model-avatar', modelName),
  uploadModelAvatar: async (modelName, imagePath) => secureInvoke('tools:upload-model-avatar', modelName, imagePath),
  removeModelAvatar: async (modelName) => secureInvoke('tools:remove-model-avatar', modelName),
  
  // UMSL
  umslStoreMemory: async (content, metadata) => secureInvoke('tools:umsl-store-memory', content, metadata),
  umslRetrieveContext: async (query) => secureInvoke('tools:umsl-retrieve-context', query),
  umslAdvancedSearch: async (query, filters) => secureInvoke('tools:umsl-advanced-search', query, filters),
  umslCreateThread: async (name) => secureInvoke('tools:umsl-create-thread', name),
  umslAddToThread: async (threadId, content) => secureInvoke('tools:umsl-add-to-thread', threadId, content),
  umslGetThread: async (threadId) => secureInvoke('tools:umsl-get-thread', threadId),
  umslRegisterModel: async (modelName, config) => secureInvoke('tools:umsl-register-model', modelName, config),
  umslLoadModel: async (modelName) => secureInvoke('tools:umsl-load-model', modelName),
  umslUnloadModel: async (modelName) => secureInvoke('tools:umsl-unload-model', modelName),
  umslExecuteModel: async (modelName, input) => secureInvoke('tools:umsl-execute-model', modelName, input),
  umslPrefetchModels: async (modelNames) => secureInvoke('tools:umsl-prefetch-models', modelNames),
  umslUpdateResourceQuota: async (quota) => secureInvoke('tools:umsl-update-resource-quota', quota),
  umslGetModelStats: async (modelName) => secureInvoke('tools:umsl-get-model-stats', modelName),
  umslGetResourceUsage: async () => secureInvoke('tools:umsl-get-resource-usage'),
  umslGetMemoryStats: async () => secureInvoke('tools:umsl-get-memory-stats')
}

// =============================================================================
// DOMAIN: SYSTEM
// =============================================================================
const systemAPI = {
  settings: {
    get: async () => secureInvoke('system:get-settings'),
    set: async (settings) => secureInvoke('system:save-settings', settings)
  },
  getSystemHealth: async () => secureInvoke('system:get-health'),
  getSystemDiagnostics: async () => secureInvoke('system:get-diagnostics'),
  searchLogs: async (query) => secureInvoke('system:search-logs', query),
  exportTelemetry: async () => secureInvoke('system:export-telemetry'),
  exportAudit: async () => secureInvoke('system:export-audit'),
  getSettings: async () => secureInvoke('system:get-settings'),
  saveSettings: async (settings) => secureInvoke('system:save-settings', settings),
  trackChatPerformance: async (metrics) => secureInvoke('system:track-chat-performance', metrics),
  trackChatError: async (error) => secureInvoke('system:track-chat-error', error),
  sendOllamaMessage: async (message) => secureInvoke('system:send-ollama-message', message),
  getGooglePerformanceMetrics: async () => secureInvoke('system:get-google-performance-metrics'),
  memoryManager: async (action, params) => secureInvoke('system:memory-manager', action, params),
  
  // Legacy support - gradually phase out
  invoke: async (channel, ...args) => {
    console.warn(`[Preload] DEPRECATED: Direct invoke call to ${channel}. Use typed API instead.`)
    return ipcRenderer.invoke(channel, ...args)
  }
}

// =============================================================================
// MASTER API OBJECT - SINGLE SOURCE OF TRUTH
// =============================================================================
const puffinAPI: PuffinAPI = {
  // Chat/Stream
  ...chatAPI,
  
  // Models
  ...modelsAPI,
  
  // Memory
  ...memoryAPI,
  
  // Chroma
  chroma: chromaAPI,
  
  // Context
  context: contextAPI,
  
  // FileSystem
  ...fileSystemAPI,
  
  // Canvas - B1 Canvas Workspace API (frozen)
  canvas: canvasWorkspaceAPI,
  
  // Agents
  ...agentsAPI,
  
  // Plugins
  ...pluginsAPI,
  
  // Tools & Workflows
  ...toolsAPI,
  
  // System
  ...systemAPI
}

// =============================================================================
// SECURE CONTEXT BRIDGE EXPOSURE
// =============================================================================
console.log('[Preload] Exposing typed PuffinAPI to main world...')

try {
  contextBridge.exposeInMainWorld('api', puffinAPI)
  console.log('[Preload] ✅ Typed PuffinAPI exposed successfully!')
  console.log('[Preload] 📊 API Surface:', Object.keys(puffinAPI).length, 'methods')
} catch (error) {
  console.error('[Preload] ❌ Failed to expose API:', error)
}

// =============================================================================
// DEVELOPMENT HELPERS
// =============================================================================
if (process.env.NODE_ENV === 'development') {
  // Expose API methods list for debugging
  (globalThis as any).__PUFFIN_API_METHODS__ = Object.keys(puffinAPI)
  console.log('[Preload] 🐛 Development mode: API methods list available as __PUFFIN_API_METHODS__')
}
