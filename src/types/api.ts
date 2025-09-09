// src/types/api.ts - Single source of truth for all IPC APIs
import { z } from 'zod'

// =============================================================================
// RESULT ENVELOPE - ALL APIs MUST RETURN THIS FORMAT
// =============================================================================
export const ResultEnvelopeSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional()
})

export type ResultEnvelope<T = any> = {
  success: boolean
  data?: T
  error?: string
}

// =============================================================================
// DOMAIN: CHAT/STREAM
// =============================================================================
export const ChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  createdAt: z.number(),
  model: z.string().optional(),
  metadata: z.record(z.any()).optional()
})

export const ChatRequestSchema = z.object({
  message: z.string().min(1),
  model: z.string().min(1),
  systemPrompt: z.string().optional(),
  
  // Core sampling parameters
  temperature: z.number().min(0).max(2).optional(),
  topP: z.number().min(0).max(1).optional(),
  topK: z.number().min(0).max(100).optional(),
  repeatPenalty: z.number().min(0).max(2).optional(),
  seed: z.number().int().optional(),
  stop: z.array(z.string()).optional(),
  maxTokens: z.number().positive().optional(),
  
  // Advanced Ollama parameters
  numCtx: z.number().min(512).max(32768).optional(),
  repeatLastN: z.number().min(-1).max(2048).optional(),
  presencePenalty: z.number().min(-2).max(2).optional(),
  frequencyPenalty: z.number().min(-2).max(2).optional(),
  tfsZ: z.number().min(0).max(1).optional(),
  typicalP: z.number().min(0).max(1).optional(),
  mirostat: z.number().min(0).max(2).optional(),
  mirostatEta: z.number().min(0).max(1).optional(),
  mirostatTau: z.number().min(0).max(10).optional(),
  penalizeNewline: z.boolean().optional(),
  
  stream: z.boolean().optional()
})

export interface ChatAPI {
  chatWithAI: (request: z.infer<typeof ChatRequestSchema>) => Promise<ResultEnvelope<{ response: string; tokens?: number }>>
  startChatStream: (request: z.infer<typeof ChatRequestSchema>) => Promise<ResultEnvelope<{ streamId: string }>>
  stopChatStream: (streamId: string) => Promise<ResultEnvelope>
  // Strict aliases (Phase 2)
  startStream?: (request: z.infer<typeof ChatRequestSchema>) => Promise<ResultEnvelope<{ streamId: string }>>
  abort?: (streamId: string) => Promise<ResultEnvelope>
  getStatus?: () => Promise<ResultEnvelope<{ activeStreams: number; streams: Array<{ id: string; model: string; startedAt: number; elapsed: number; lastActivityAt: number; chunks: number; bytesSent: number }> }>>
  onChatStreamChunk: (callback: (data: { streamId: string; chunk: string; metadata?: any }) => void) => (() => void)
  onChatStreamComplete: (callback: (data?: { streamId: string; totalDuration?: number; tokenCount?: number; metadata?: any }) => void) => (() => void)
  onChatStreamError: (callback: (data: { streamId: string; error: string; code?: string } | string) => void) => (() => void)
}

// =============================================================================
// DOMAIN: MODELS
// =============================================================================
export const ModelSchema = z.object({
  name: z.string(),
  size: z.number(),
  digest: z.string(),
  details: z.object({
    format: z.string(),
    family: z.string(),
    parameter_size: z.string(),
    quantization_level: z.string()
  })
})

export interface ModelsAPI {
  getOllamaModels: () => Promise<ResultEnvelope<z.infer<typeof ModelSchema>[]>>
  setActiveModel: (modelName: string) => Promise<ResultEnvelope>
  checkOllamaStatus: () => Promise<ResultEnvelope<{ connected: boolean; version?: string }>>
  pullModel: (modelName: string) => Promise<ResultEnvelope>
  deleteModel: (modelName: string) => Promise<ResultEnvelope>
  startOllama: () => Promise<ResultEnvelope>
  createModelFromFile: (name: string, modelfile: string) => Promise<ResultEnvelope>
}

// =============================================================================
// DOMAIN: MEMORY
// =============================================================================
export const MemoryStatsSchema = z.object({
  totalItems: z.number().optional(),
  totalSize: z.number().optional(),
  health: z.enum(['good', 'warning', 'full', 'offline']).optional(),
  lastAccess: z.string().optional()
})

export const MemorySearchResultSchema = z.object({
  id: z.string(),
  content: z.string(),
  score: z.number(),
  metadata: z.record(z.any()).optional()
})

export interface MemoryAPI {
  searchMemory: (query: string, limit?: number) => Promise<ResultEnvelope<z.infer<typeof MemorySearchResultSchema>[]>>
  setMemoryEnabled: (enabled: boolean) => Promise<ResultEnvelope>
  resetMemory: () => Promise<ResultEnvelope>
  getMemoryStats: () => Promise<ResultEnvelope<z.infer<typeof MemoryStatsSchema>>>
  checkChromaStatus: () => Promise<ResultEnvelope<{ connected: boolean }>>
  startChroma: () => Promise<ResultEnvelope>
  addMemorySummary: (content: string, metadata?: Record<string, any>) => Promise<ResultEnvelope>
  createMemorySummary: (messages: any[]) => Promise<ResultEnvelope>
  enrichWithMemory: (content: string) => Promise<ResultEnvelope<string>>
  clearMemory: () => Promise<ResultEnvelope>
  updateMemorySettings: (settings: Record<string, any>) => Promise<ResultEnvelope>
  getMemoryStore: () => Promise<ResultEnvelope>
  searchContext: (query: string) => Promise<ResultEnvelope>
  getContextDebugInfo: () => Promise<ResultEnvelope>
}

// =============================================================================
// DOMAIN: CHROMA
// =============================================================================
export const ChromaStatsSchema = z.object({
  collections: z.number(),
  documents: z.number()
})

export type ChromaStats = z.infer<typeof ChromaStatsSchema>

export interface ChromaAPI {
  waitUntilReady: () => Promise<boolean>
  stats: () => Promise<ChromaStats>
}

// =============================================================================
// DOMAIN: CONTEXT
// =============================================================================
export const ContextFileStatusSchema = z.enum(['pending', 'indexing', 'indexed', 'failed'])

export const ContextIndexItemSchema = z.object({
  name: z.string(),
  sha256: z.string().optional(),
  size: z.number(),
  path: z.string().optional(),
  content: z.string().optional()
})

export const ContextIndexRequestSchema = z.object({
  items: z.array(ContextIndexItemSchema)
})

export const ContextRemoveRequestSchema = z.object({
  sha256: z.string()
})

export const ContextSearchRequestSchema = z.object({
  query: z.string(),
  topK: z.number()
})

export const ContextSearchResultSchema = z.object({
  id: z.string(),
  text: z.string(),
  score: z.number(),
  sourceName: z.string().optional(),
  sha256: z.string().optional()
})

export const ContextSearchResponseSchema = z.object({
  items: z.array(ContextSearchResultSchema)
})

export interface ContextAPI {
  index: (request: z.infer<typeof ContextIndexRequestSchema>) => Promise<ResultEnvelope>
  remove: (request: z.infer<typeof ContextRemoveRequestSchema>) => Promise<ResultEnvelope>
  search: (request: z.infer<typeof ContextSearchRequestSchema>) => Promise<ResultEnvelope<z.infer<typeof ContextSearchResponseSchema>>>
  onProgress: (callback: (event: any) => void) => () => void
}

// =============================================================================
// DOMAIN: FILESYSTEM
// =============================================================================
export const FileInfoSchema = z.object({
  name: z.string(),
  path: z.string(),
  size: z.number(),
  isDirectory: z.boolean(),
  lastModified: z.number()
})

export interface FileSystemAPI {
  fsReadFile: (path: string) => Promise<ResultEnvelope<string>>
  fsCreateFile: (path: string, content: string) => Promise<ResultEnvelope>
  fsCreateDirectory: (path: string) => Promise<ResultEnvelope>
  fsDelete: (path: string) => Promise<ResultEnvelope>
  fsRename: (oldPath: string, newPath: string) => Promise<ResultEnvelope>
  fsCopy: (srcPath: string, destPath: string) => Promise<ResultEnvelope>
  listDirectory: (path: string) => Promise<ResultEnvelope<z.infer<typeof FileInfoSchema>[]>>
  getFileInfo: (path: string) => Promise<ResultEnvelope<z.infer<typeof FileInfoSchema>>>
  openFileDialog: (options?: any) => Promise<ResultEnvelope<string[]>>
  fsSaveFileDialog: (filename: string, content: string) => Promise<ResultEnvelope<{ filePath: string }>>
  onContextMenuCommand: (callback: (command: string, path: string) => void) => void
}

// =============================================================================
// DOMAIN: AGENTS
// =============================================================================
export const AgentSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  model: z.string(),
  systemPrompt: z.string(),
  tools: z.array(z.string()),
  isActive: z.boolean(),
  createdAt: z.number()
})

export interface AgentsAPI {
  agentCreate: (agent: Omit<z.infer<typeof AgentSchema>, 'id' | 'createdAt'>) => Promise<ResultEnvelope<z.infer<typeof AgentSchema>>>
  agentStart: (agentId: string) => Promise<ResultEnvelope>
  agentStop: (agentId: string) => Promise<ResultEnvelope>
  agentDelete: (agentId: string) => Promise<ResultEnvelope>
  agentGet: (agentId: string) => Promise<ResultEnvelope<z.infer<typeof AgentSchema>>>
  agentList: () => Promise<ResultEnvelope<z.infer<typeof AgentSchema>[]>>
  agentGetStatus: (agentId: string) => Promise<ResultEnvelope<{ status: string; uptime: number }>>
  agentGetSystemStatus: () => Promise<ResultEnvelope>
  agentExecuteTask: (agentId: string, task: string) => Promise<ResultEnvelope>
  getAgentRegistry: () => Promise<ResultEnvelope>
  getActiveAgent: () => Promise<ResultEnvelope<z.infer<typeof AgentSchema>>>
  updateAgent: (agentId: string, updates: Partial<z.infer<typeof AgentSchema>>) => Promise<ResultEnvelope>
  setActiveAgent: (agentId: string) => Promise<ResultEnvelope>
  cloneAgent: (agentId: string, newName: string) => Promise<ResultEnvelope>
  executeAgentTool: (agentId: string, toolName: string, params: Record<string, any>) => Promise<ResultEnvelope>
  getAvailableTools: () => Promise<ResultEnvelope<string[]>>
  getAllToolsWithSecurity: () => Promise<ResultEnvelope>
  getToolSecurityInfo: (toolName: string) => Promise<ResultEnvelope>
  getSecurityConfig: () => Promise<ResultEnvelope>
  updateSecurityConfig: (config: Record<string, any>) => Promise<ResultEnvelope>
  getAgentAuditLog: (agentId?: string) => Promise<ResultEnvelope>
}

// =============================================================================
// DOMAIN: PLUGINS
// =============================================================================
export const PluginSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string(),
  author: z.string(),
  enabled: z.boolean(),
  installed: z.boolean()
})

export interface PluginsAPI {
  pluginListInstalled: () => Promise<ResultEnvelope<z.infer<typeof PluginSchema>[]>>
  pluginGetState: (pluginId: string) => Promise<ResultEnvelope<z.infer<typeof PluginSchema>>>
  pluginInstall: (pluginId: string) => Promise<ResultEnvelope>
  pluginUninstall: (pluginId: string) => Promise<ResultEnvelope>
  pluginEnable: (pluginId: string) => Promise<ResultEnvelope>
  pluginDisable: (pluginId: string) => Promise<ResultEnvelope>
  pluginUpdate: (pluginId: string) => Promise<ResultEnvelope>
  pluginSearchRegistry: (query: string) => Promise<ResultEnvelope<z.infer<typeof PluginSchema>[]>>
  pluginExecute: (pluginId: string, method: string, params: Record<string, any>) => Promise<ResultEnvelope>
  pluginGetConfig: (pluginId: string) => Promise<ResultEnvelope>
  pluginSetConfig: (pluginId: string, config: Record<string, any>) => Promise<ResultEnvelope>
}

// =============================================================================
// DOMAIN: TOOLS & WORKFLOWS
// =============================================================================
export interface ToolsAPI {
  // Tuning
  getAvailableModelsForTuning: () => Promise<ResultEnvelope<string[]>>
  getAllTuningDatasets: () => Promise<ResultEnvelope>
  getAllTuningJobs: () => Promise<ResultEnvelope>
  createTuningDataset: (dataset: any) => Promise<ResultEnvelope>
  updateTuningDataset: (datasetId: string, updates: any) => Promise<ResultEnvelope>
  exportTuningDataset: (datasetId: string) => Promise<ResultEnvelope>
  exportDataset: (datasetId: string) => Promise<ResultEnvelope>
  deleteDataset: (datasetId: string) => Promise<ResultEnvelope>
  startTuningJob: (config: any) => Promise<ResultEnvelope>
  cancelTuningJob: (jobId: string) => Promise<ResultEnvelope>
  deleteTuningJob: (jobId: string) => Promise<ResultEnvelope>
  
  // Code Generation
  getAvailableModels: () => Promise<ResultEnvelope<string[]>>
  selectBestCodeModel: () => Promise<ResultEnvelope<string>>
  generateCode: (prompt: string, language: string) => Promise<ResultEnvelope<string>>
  
  // Workflows
  workflowGetAll: () => Promise<ResultEnvelope>
  workflowGetStats: () => Promise<ResultEnvelope>
  workflowGetTemplates: () => Promise<ResultEnvelope>
  workflowGetExecutions: () => Promise<ResultEnvelope>
  workflowCreate: (workflow: any) => Promise<ResultEnvelope>
  workflowCreateFromTemplate: (templateId: string, params: any) => Promise<ResultEnvelope>
  workflowTrigger: (workflowId: string, input: any) => Promise<ResultEnvelope>
  workflowDelete: (workflowId: string) => Promise<ResultEnvelope>
  workflowUpdate: (workflowId: string, updates: any) => Promise<ResultEnvelope>
  
  // Browser
  browserCreateSession: (options: { url: string }) => Promise<ResultEnvelope>
  
  // Reddit
  redditGetStatus: () => Promise<ResultEnvelope>
  redditAgentGetConfig: () => Promise<ResultEnvelope>
  redditAgentGetStats: () => Promise<ResultEnvelope>
  redditAuthenticate: (credentials: any) => Promise<ResultEnvelope>
  redditAgentStart: () => Promise<ResultEnvelope>
  redditAgentStop: () => Promise<ResultEnvelope>
  redditAgentUpdateConfig: (config: any) => Promise<ResultEnvelope>
  redditDisconnect: () => Promise<ResultEnvelope>
  
  // Model UI
  getModelAvatar: (modelName: string) => Promise<ResultEnvelope<string>>
  uploadModelAvatar: (modelName: string, imagePath: string) => Promise<ResultEnvelope>
  removeModelAvatar: (modelName: string) => Promise<ResultEnvelope>
  
  // UMSL (Universal Memory Storage Layer)
  umslStoreMemory: (content: string, metadata: any) => Promise<ResultEnvelope>
  umslRetrieveContext: (query: string) => Promise<ResultEnvelope>
  umslAdvancedSearch: (query: string, filters: any) => Promise<ResultEnvelope>
  umslCreateThread: (name: string) => Promise<ResultEnvelope>
  umslAddToThread: (threadId: string, content: string) => Promise<ResultEnvelope>
  umslGetThread: (threadId: string) => Promise<ResultEnvelope>
  umslRegisterModel: (modelName: string, config: any) => Promise<ResultEnvelope>
  umslLoadModel: (modelName: string) => Promise<ResultEnvelope>
  umslUnloadModel: (modelName: string) => Promise<ResultEnvelope>
  umslExecuteModel: (modelName: string, input: any) => Promise<ResultEnvelope>
  umslPrefetchModels: (modelNames: string[]) => Promise<ResultEnvelope>
  umslUpdateResourceQuota: (quota: any) => Promise<ResultEnvelope>
  umslGetModelStats: (modelName?: string) => Promise<ResultEnvelope>
  umslGetResourceUsage: () => Promise<ResultEnvelope>
  umslGetMemoryStats: () => Promise<ResultEnvelope>
}

// =============================================================================
// DOMAIN: CANVAS
// =============================================================================
export const CanvasFileSchema = z.object({
  name: z.string(),
  type: z.enum(['file', 'folder']),
  path: z.string(),
  size: z.number().optional(),
  modified: z.date().optional(),
  children: z.array(z.any()).optional()
})

// B1 Canvas Workspace Types
export const CanvasFileMetaSchema = z.object({
  path: z.string(),
  size: z.number(),
  mtime: z.number(),
  language: z.string().optional()
}).strict()

export const CanvasReadResultSchema = z.object({
  content: z.string(),
  language: z.string().optional()
}).strict()

export type CanvasPath = string // relative to workspace
export type CanvasFileMeta = z.infer<typeof CanvasFileMetaSchema>
export type CanvasReadResult = z.infer<typeof CanvasReadResultSchema>

export interface CanvasAPI {
  // B1 Canvas Workspace API (frozen immutable)
  list(): Promise<CanvasFileMeta[]>
  read(path: string): Promise<CanvasReadResult>
  write(path: string, content: string): Promise<void>
  delete(path: string): Promise<void>
  rename(oldPath: string, newPath: string): Promise<{ renamed: true }>
  move(paths: string[], newDir: string): Promise<{ moved: true }>
  mkdir(dir: string): Promise<{ created: true }>
  writeVersioned(path: string, content: string): Promise<{ path: string }>
  applySuggestion(payload: { suggestionId: string; content: string; language: string; targetPath?: string; preview?: boolean }): Promise<{ applied: true; path: string }>
  onSuggestionApplied(callback: (event: { suggestionId: string; path: string; preview: boolean; timestamp: number }) => void): () => void
  onUpdated(callback: (event: { eventType: string; filename: string; timestamp: number }) => void): () => void
}

// =============================================================================
// DOMAIN: SYSTEM
// =============================================================================
export interface SystemAPI {
  getSystemHealth: () => Promise<ResultEnvelope>
  getSystemDiagnostics: () => Promise<ResultEnvelope>
  searchLogs: (query: string) => Promise<ResultEnvelope>
  exportTelemetry: () => Promise<ResultEnvelope>
  exportAudit: () => Promise<ResultEnvelope>
  getSettings: () => Promise<ResultEnvelope>
  saveSettings: (settings: Record<string, any>) => Promise<ResultEnvelope>
  trackChatPerformance: (metrics: any) => Promise<ResultEnvelope>
  trackChatError: (error: any) => Promise<ResultEnvelope>
  sendOllamaMessage: (message: any) => Promise<ResultEnvelope>
  getGooglePerformanceMetrics: () => Promise<ResultEnvelope>
  memoryManager: (action: string, params?: any) => Promise<ResultEnvelope>
  
  // Legacy/deprecated
  invoke: (channel: string, ...args: any[]) => Promise<any>
}

// =============================================================================
// MASTER API INTERFACE - SINGLE SOURCE OF TRUTH
// =============================================================================
export interface PuffinAPI extends 
  ChatAPI,
  ModelsAPI, 
  MemoryAPI,
  FileSystemAPI,
  AgentsAPI,
  PluginsAPI,
  ToolsAPI,
  SystemAPI {
  
  // Domain-specific APIs  
  chroma: ChromaAPI
  context: ContextAPI
  canvas: CanvasAPI
}

// =============================================================================
// GLOBAL WINDOW TYPE EXTENSION
// =============================================================================
declare global {
  interface Window {
    api: PuffinAPI
  }
}
