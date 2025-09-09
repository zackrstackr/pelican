# Puffin AI Assistant - IPC API Reference

## Overview
All communication between renderer and main process happens via typed IPC channels. Each domain has dedicated handlers with consistent request/response patterns.

Note on envelopes (Phase 1): The main process now standardizes replies using a canonical envelope `{ type, code, message, data?, traceId }` with back-compat fields `{ success, error }`. Parsing will move to the dedicated ipc-client in P2 to simplify renderer usage and deprecate direct `ipcRenderer.invoke` wrapping in preload.

## IPC Channel Naming Convention
```
{domain}:{operation}[:{stream}]

Examples:
- chat:sendMessage
- canvas:save  
- memory:search
- system:getHealth
- models:stream (streaming response)
```

## Handler Domains

### 1. Chat Domain (`chat-handler.ts`)
**Purpose:** AI conversation management and streaming

#### `chat:with-ai` (Single Response)
```typescript
Request: ChatRequestSchema {
  message: string
  model: string
  systemPrompt?: string
  
  // Core sampling parameters
  temperature?: number        // Range: 0-2, Default: 0.7
  topP?: number              // Range: 0-1, Default: 0.9
  topK?: number              // Range: 0-100, Default: 40
  repeatPenalty?: number     // Range: 0-2, Default: 1.1
  seed?: number              // Integer, Default: null (random)
  stop?: string[]            // Max 10 sequences, Default: []
  maxTokens?: number         // Range: 16-8192, Default: 1024
  
  // Advanced Ollama parameters
  numCtx?: number            // Range: 512-32768, Default: 2048
  repeatLastN?: number       // Range: -1-2048, Default: 64
  presencePenalty?: number   // Range: -2-2, Default: 0.0
  frequencyPenalty?: number  // Range: -2-2, Default: 0.0
  tfsZ?: number              // Range: 0-1, Default: 1.0 (disabled)
  typicalP?: number          // Range: 0-1, Default: 1.0 (disabled)
  mirostat?: number          // Range: 0-2, Default: 0 (disabled)
  mirostatEta?: number       // Range: 0-1, Default: 0.1
  mirostatTau?: number       // Range: 0-10, Default: 5.0
  penalizeNewline?: boolean  // Default: false
}

Response: {
  response: string
  tokens?: number
}
```

#### `chat:start-stream` (Streaming Response)
```typescript
Request: ChatRequestSchema (same as above)

Response: {
  streamId: string
}

Events:
- chat:stream-chunk { streamId, chunk, traceId?, metadata? }
- chat:stream-complete { streamId, totalDuration?, tokenCount?, traceId? }
- chat:stream-error { streamId, error, code?, traceId? }
```

#### `chat:stop-stream`
```typescript
Request: string // streamId

Response: {}
```

#### `chat:get-status`
```typescript
Request: null

Response: {
  activeStreams: number
  streams: Array<{
    id: string
    model: string
    startedAt: number
    elapsed: number
    lastActivityAt: number
    chunks: number
    bytesSent: number
  }>
  closed: Array<{
    id: string
    model: string
    startedAt: number
    lastActivityAt: number
    chunks: number
    bytesSent: number
    closedReason?: string
    traceId: string
  }>
}
```

## Chat Parameter Mapping (UI → IPC → Ollama HTTP)

This table shows the canonical parameter transformation from UI controls through IPC to the final Ollama HTTP request:

| UI Parameter (ModelSettings) | IPC Schema (ChatRequestSchema) | Ollama HTTP (options) | Range/Type | Default | Notes |
|------------------------------|-------------------------------|----------------------|------------|---------|-------|
| `temperature` | `temperature` | `temperature` | 0-2 (number) | 0.7 | Controls randomness |
| `topP` | `topP` | `top_p` | 0-1 (number) | 0.9 | Nucleus sampling |
| `topK` | `topK` | `top_k` | 0-100 (number) | 40 | Top-K sampling |
| `repeatPenalty` | `repeatPenalty` | `repeat_penalty` | 0-2 (number) | 1.1 | Repetition penalty |
| `maxTokens` | `maxTokens` | `num_predict` | 16-8192 (number) | 1024 | Max output tokens |
| `seed` | `seed` | `seed` | integer \| null | null | Deterministic generation |
| `stop` | `stop` | `stop` (top-level) | string[] (max 10) | [] | Stop sequences |
| `numCtx` | `numCtx` | `num_ctx` | 512-32768 (number) | 2048 | Context window size |
| `repeatLastN` | `repeatLastN` | `repeat_last_n` | -1-2048 (number) | 64 | Tokens for repeat penalty |
| `presencePenalty` | `presencePenalty` | `presence_penalty` | -2-2 (number) | 0.0 | Presence penalty |
| `frequencyPenalty` | `frequencyPenalty` | `frequency_penalty` | -2-2 (number) | 0.0 | Frequency penalty |
| `tfsZ` | `tfsZ` | `tfs_z` | 0-1 (number) | 1.0 | Tail free sampling |
| `typicalP` | `typicalP` | `typical_p` | 0-1 (number) | 1.0 | Typical sampling |
| `mirostat` | `mirostat` | `mirostat` | 0-2 (number) | 0 | Mirostat algorithm |
| `mirostatEta` | `mirostatEta` | `mirostat_eta` | 0-1 (number) | 0.1 | Mirostat learning rate |
| `mirostatTau` | `mirostatTau` | `mirostat_tau` | 0-10 (number) | 5.0 | Mirostat target entropy |
| `penalizeNewline` | `penalizeNewline` | `penalize_newline` | boolean | false | Penalize newlines |

### Parameter Validation & Clamping

All parameters are validated at the handler boundary:

- **Out-of-range values**: Clamped to valid range with `VALIDATION_WARNING`
- **Invalid types**: Rejected with `VALIDATION_ERROR` 
- **Missing values**: Filled with documented defaults
- **Stop sequences**: Deduplicated, truncated to max 10, limited to 256 chars each

### Determinism Mode

When `seed` is provided:
- `determinism: true` added to response metadata
- Retry-with-different-seed disabled unless user changes seed
- Sampling parameters locked for reproducibility

### Performance Limits

- `num_ctx`: Max 32768 (GPU memory protection)
- `num_predict`: Max 8192 (reasonable response length)
- `repeat_last_n`: Max 2048 (performance optimization)
- `stop[]`: Max 10 sequences, 256 chars each

### Example Requests

**Creative Writing (High Randomness)**
```typescript
{
  message: "Write a creative story",
  model: "llama3.2:latest",
  temperature: 0.9,
  topP: 0.95,
  topK: 60,
  repeatPenalty: 1.2,
  maxTokens: 2048
}
```

**Code Generation (Low Randomness)**
```typescript
{
  message: "Write a Python function",
  model: "codellama:7b",
  temperature: 0.2,
  topP: 0.8,
  topK: 20,
  repeatPenalty: 1.05,
  maxTokens: 1024,
  stop: ["```", "def ", "class "]
}
```

**Deterministic (Reproducible)**
```typescript
{
  message: "Explain quantum computing",
  model: "llama3.2:latest",
  temperature: 0.7,
  seed: 42,
  maxTokens: 1024
}
```

### 2. Models Domain (`models-handler.ts`) 
**Purpose:** Ollama model management

#### `models:list`
```typescript
Request: {}

Response: {
  models: Array<{
    name: string
    size: number
    modified: string
    digest: string
  }>
}
```

#### `models:pull`
```typescript
Request: {
  name: string
}

Response: {
  success: boolean
  error?: string
}

Streaming: models:pullProgress
```

#### `models:getStatus`
```typescript
Request: {}

Response: {
  connected: boolean
  version?: string
  error?: string
  activeModel?: string
}
```

#### `models:create`
```typescript
Request: {
  name: string
  modelfile: string // Contents of an Ollama Modelfile
}

Response: {
  success: boolean
  error?: string
}
```

### 3. Canvas Domain (`canvasHandlers.ts`)
**Purpose:** Visual programming workspace operations

#### `canvas:save`
```typescript
Request: {
  path: string
  content: string
  encoding?: 'utf8' | 'binary'
}

Response: {
  success: boolean
  error?: string
  timestamp: number
}
```

#### `canvas:load`
```typescript
Request: {
  path: string
}

Response: {
  content: string
  exists: boolean
  modified?: number
  error?: string
}
```

#### `canvas:listFiles`
```typescript
Request: {
  directory: string
  recursive?: boolean
}

Response: {
  files: Array<{
    name: string
    path: string
    isDirectory: boolean
    size?: number
    modified?: number
  }>
}
```

#### `canvas:watchFiles`
```typescript
Request: {
  paths: string[]
}

Response: {
  watchId: string
}

Events: canvas:fileChanged
```

### 4. Memory Domain (`memory-handler.ts`)
**Purpose:** RAG memory and ChromaDB integration

#### `memory:search`
```typescript
Request: {
  query: string
  limit?: number
  threshold?: number
}

Response: {
  results: Array<{
    content: string
    metadata: Record<string, any>
    distance: number
  }>
  totalResults: number
}
```

#### `memory:add`
```typescript
Request: {
  content: string
  metadata?: Record<string, any>
  id?: string
}

Response: {
  id: string
  success: boolean
  error?: string
}
```

#### `memory:delete`
```typescript
Request: {
  ids: string[]
}

Response: {
  deleted: number
  failed: string[]
}
```

### 5. System Domain (`system-handler.ts`)
**Purpose:** Application health and configuration

#### `system:getHealth`
```typescript
Request: {}

Response: {
  overall: 'healthy' | 'degraded' | 'error'
  services: {
    ollama: ServiceStatus
    chroma: ServiceStatus
    storage: ServiceStatus
    canvas: ServiceStatus
  }
  uptime: number
  version: string
}
```

#### `system:getMetrics`
```typescript
Request: {}

Response: {
  memory: {
    used: number
    total: number
    percentage: number
  }
  cpu: {
    percentage: number
    loadAverage: number[]
  }
  disk: {
    used: number
    available: number
  }
}
```

### 6. Context Domain (`context-handler.ts`)
**Purpose:** Advanced RAG and semantic search

#### `context:index`
```typescript
Request: {
  documents: Array<{
    content: string
    metadata: Record<string, any>
    id?: string
  }>
}

Response: {
  indexed: number
  failed: number
  errors: string[]
}
```

#### `context:semanticSearch`
```typescript
Request: {
  query: string
  filters?: Record<string, any>
  limit?: number
  includeContent?: boolean
}

Response: {
  results: Array<{
    id: string
    content?: string
    metadata: Record<string, any>
    score: number
  }>
}
```

## Streaming Patterns

### Response Streaming
For long-running operations, handlers can stream responses:

```typescript
// Renderer side
window.puffin.models.pullModel('llama3.2')
  .on('progress', (data) => console.log(data.percentage))
  .on('complete', (result) => console.log('Done!'))
  .on('error', (error) => console.error(error))
```

### Event Broadcasting
Handlers can broadcast events to all renderer windows:

```typescript
// Main process
mainWindow.webContents.send('canvas:fileChanged', {
  path: changedFilePath,
  event: 'modified'
})

// Renderer process  
window.puffin.on('canvas:fileChanged', (event, data) => {
  // Update canvas UI
})
```

## Error Handling

### Standard Error Response
```typescript
{
  success: false,
  error: {
    code: 'CANVAS_FILE_NOT_FOUND',
    message: 'File does not exist at path: /workspace/file.js',
    context: {
      path: '/workspace/file.js',
      operation: 'load'
    }
  }
}
```

### Common Error Codes
- `VALIDATION_ERROR` - Invalid request parameters
- `SERVICE_UNAVAILABLE` - External service (Ollama/ChromaDB) not available  
- `PERMISSION_DENIED` - Security policy violation
- `RATE_LIMIT_EXCEEDED` - Too many requests
- `INTERNAL_ERROR` - Unexpected server error

## Security & Validation

### Request Validation
All IPC requests are validated using Zod schemas:

```typescript
// Example schema
const CanvasSaveSchema = z.object({
  path: z.string().min(1).regex(/^[^/].*/), // No absolute paths
  content: z.string(),
  encoding: z.enum(['utf8', 'binary']).optional()
})
```

### Content Security Policy
- No eval() or inline scripts in renderer
- Only whitelisted origins for external resources
- IPC channels are only accessible via preload script

### Sandbox Restrictions  
- Renderer cannot access Node.js APIs directly
- All file system operations go through validated IPC
- No arbitrary code execution

## Performance Considerations

### Batching
Multiple related operations can be batched:

```typescript
canvas:batchOperations: {
  operations: Array<{
    type: 'save' | 'load' | 'delete'
    params: any
  }>
}
```

### Caching
Frequently accessed data is cached in main process:
- Model metadata
- File system structure  
- Recent search results

### Rate Limiting
Prevents renderer from overwhelming main process:
- 100 requests/second per channel
- Exponential backoff for failures
- Priority queuing for user-initiated actions

This IPC architecture ensures type safety, security, and performance while enabling rich communication between Electron processes.
