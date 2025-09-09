# Puffin AI Assistant - System Architecture

## Overview
Puffin is a privacy-first AI assistant built with Electron, featuring local AI models via Ollama, vector search with ChromaDB, and a visual programming canvas interface.

## High-Level Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Renderer      │    │   Main Process  │    │  External APIs  │
│   (React UI)    │◄──►│  (Node.js)     │◄──►│  Ollama/Chroma  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## Process Architecture

### Main Process (`src/main/`)
**Entry Point:** `index.ts` - Secure main process with Phase 3 production systems

**Core Systems:**
- **System Manager** (`core/system-manager.ts`) - Coordinates all background services
- **Security** (`security.ts`) - CSP headers, sandbox configuration, preload validation
- **IPC Handlers** (`handlers/`) - Typed request/response with streaming support
- **Services** (`services/`) - ChromaDB, Ollama, memory management, database
- **Canvas Workspace** (`canvasWorkspace.ts`) - File watching, live reload

### Renderer Process (`src/renderer/src/`)
**Entry Point:** `main.tsx` → `App.tsx` - React application with error boundaries

**State Management:**
- **Zustand Stores** (`stores/`) - Reactive state with persistence
- **Canvas Store** - File operations, Monaco editor state
- **Ollama Store** - AI model management, streaming conversations  
- **Memory Store** - RAG integration with ChromaDB
- **Settings Store** - User preferences, themes

**UI Components:**
- **AppLayout** - Main container with sidebar and content panels
- **Canvas Components** (`components/canvas/`) - Visual programming interface
- **Chat Interface** - AI conversation UI with streaming
- **Memory Controls** - RAG memory management interface

### Preload Script (`src/preload/`)
**Security Bridge:** Exposes safe APIs to renderer via `contextBridge`
- IPC method proxies with validation
- Canvas file operation schemas
- EPIPE protection for logging

## Data Flow Patterns

### 1. AI Conversation Flow
```
User Input → MessageStore → IPC → OllamaService → Streaming Response → UI Update
```

### 2. Canvas Operations Flow  
```
File Edit → CanvasStore → IPC → FileWatcher → Live Reload → Monaco Editor
```

### 3. Memory/RAG Flow
```
Search/Append → MemoryService → Atomic FS → Snapshots → (Optional) Summarizer → UI Hydration
```

### 4. Settings Persistence Flow
```
UI Change → SettingsStore → IPC → Storage Service → File System
```

## Key Dependencies

### External Services
- **Ollama** - Local AI model inference (llama3.2, codestral, etc.)
- **ChromaDB** - Vector embeddings for RAG memory system
- **Monaco Editor** - Code editing with IntelliSense in canvas

### Core Libraries  
- **Electron** - Desktop application framework
- **React** - UI rendering with hooks and functional components
- **Zustand** - State management with persistence
- **TypeScript** - Strict typing throughout codebase
- **Tailwind CSS** - Utility-first styling

## Security Model

### Process Isolation
- **Sandbox enabled**: Renderer runs in a restricted sandbox with `sandbox: true` (see `src/main/security.ts`).
- **Context isolation**: `contextIsolation: true` prevents the renderer from reaching privileged objects.
- **Node disabled in renderer**: `nodeIntegration: false` ensures no Node APIs in the renderer; TypeScript excludes Node types in `tsconfig.web.json`.
- **No Node polyfills**: Renderer build does not include Node polyfills; importing `fs`, `path`, or `child_process` in `src/renderer/src/**` will fail CI and build.
- **Locked preload**: Only `contextBridge.exposeInMainWorld('api', …)` is used in `src/preload/index.ts`; no other globals are exposed.
- **CSP enforcement**: Strict Content-Security-Policy applied via `applySecurityHeaders()` (see `src/main/security.ts`).
- **Window creation**: `BrowserWindow` always uses the validated security config from `getSecurityConfig()`.

### Renderer Node-Free Guarantees
- **Type-level guard**: `tsconfig.web.json` excludes Node types; usage of `process`, `Buffer`, `__dirname` will typecheck fail.
- **Source scan**: CI runs `scripts/check-renderer-node.sh` against `src/renderer/**` to block Node imports (`fs`, `path`, `child_process`).
- **Bundle scan**: After build, CI runs `scripts/scan-renderer-bundle.sh` to reject unguarded occurrences of `process`, `Buffer`, or `__dirname` in `out/renderer/**`.
- **Allowlist**: `config/renderer-allowlist.txt` contains precise regex exceptions for Monaco/VSCode defensive checks only (e.g., `typeof process !== 'undefined'`). Additions require review.

### Data Protection
- **Local-first** - All data stays on user's machine
- **No cloud dependencies** - Models and embeddings are local
- **Encrypted storage** - User data protected with keytar

## Performance Characteristics

### Hot Paths (< 16ms target)
- Canvas file operations with debouncing
- AI streaming response handling  
- Store updates with batched renders

### Background Processing
- ChromaDB embedding generation
- Model loading and caching
- File system watching

### Memory Management
- Store cleanup on component unmount
- IPC handler lifecycle management
- Model memory pooling

## Development vs Production

### Development Features
- **Hot reload** - Canvas and UI changes refresh automatically
- **Debug tools** - Redux DevTools for Zustand, canvas debugger
- **Detailed logging** - All operations logged with context
- **Error boundaries** - Graceful error handling with recovery

### Production Optimizations
- **Bundling** - Code splitting and tree shaking via Vite
- **Security hardening** - CSP enforcement, no dev tools
- **Telemetry** - Performance monitoring and crash reporting
- **Auto-updater** - Seamless application updates

## IPC Validation

- **Central schemas**: IPC request/response schemas live in `src/shared/ipc-schemas.ts` (Zod-based) to keep channel contracts consistent.
- **Handler validation**: All main-process handlers validate inputs/outputs using Zod via `EnhancedBaseHandler`/`BaseHandler` in `src/main/handlers/*`.
- **Standard envelope**: Main returns a standard envelope `{ type, code, message, data?, traceId }` with back-compat fields `{ success, error }`. Helpers live in `src/main/ipc/index.ts`.

## Scalability Considerations

### Concurrent Operations
- **IPC streaming** - Handle multiple simultaneous requests
- **Background queuing** - ChromaDB operations don't block UI
- **Resource pooling** - Service connection management

### Storage Growth
- **Chunked storage** - Large conversations split efficiently
- **Index management** - ChromaDB automatic cleanup
- **Memory bounds** - Store size limits prevent memory leaks

## Extensibility Points

### Plugin System (`core/plugin-system.ts`)
- **Dynamic loading** - Plugins loaded at runtime
- **Sandbox isolation** - Plugins run in restricted environment
- **API surface** - Defined interfaces for plugin integration

### Workflow Engine (`core/workflow-engine.ts`)
- **Automation** - User-defined task automation
- **Triggers** - File changes, AI responses, time-based
- **Actions** - Canvas operations, AI queries, notifications

This architecture enables Puffin to be both powerful and secure while maintaining excellent developer experience and user privacy.

## Ollama Parameter Normalization & Limits

### Parameter Flow Architecture

Puffin implements a robust parameter normalization system that ensures consistent AI model behavior across all interaction modes. The flow follows this pattern:

```
UI Controls (ModelSettings) → IPC (ChatRequestSchema) → Handler Validation → Ollama HTTP API
```

### Normalization Pipeline

**1. Input Validation (`chat-handler.ts`)**
- All parameters validated at handler boundary using Zod schemas
- Type coercion applied (e.g., `seed` rounded to integer)
- Range clamping with warning emission for out-of-bounds values

**2. Parameter Mapping**
- UI parameter names mapped to Ollama API equivalents
- Consistent transformation across both streaming and single-response paths
- Example: `topP` → `top_p`, `maxTokens` → `num_predict`

**3. Safety Limits**
- **Context Size**: `num_ctx` clamped to 32,768 (GPU memory protection)
- **Output Length**: `num_predict` clamped to 8,192 (response length control)
- **Stop Sequences**: Maximum 10 sequences, 256 characters each
- **Repeat Window**: `repeat_last_n` clamped to 2,048 (performance optimization)

### Validation Rules

| Parameter | Range | Default | Clamp Behavior |
|-----------|-------|---------|----------------|
| `temperature` | 0-2 | 0.7 | Hard clamp with warning |
| `topP` | 0-1 | - | Hard clamp with warning |
| `topK` | 0-100 | - | Hard clamp with warning |
| `numCtx` | 512-32768 | - | Hard clamp with warning |
| `maxTokens` | 16-8192 | 1024 | Hard clamp with warning |
| `stop[]` | Max 10, 256 chars each | [] | Truncate with warning |

### Determinism Mode

When `seed` parameter is provided:
- **Reproducibility**: All sampling parameters locked for consistent output
- **Metadata Flag**: `determinism: true` added to response metadata
- **Retry Prevention**: Retry-with-different-seed disabled unless user changes seed
- **Debug Tracking**: Deterministic runs tracked in telemetry

### Debug & Telemetry (DEV Mode)

**Runtime Verification:**
```typescript
// DEV-only parameter echo
const debugPayload = await window.api.chat.debugLastParams(traceId)
// Returns: { traceId, model, options, stop, determinism, keysApplied[], validationWarnings[] }
```

**Telemetry Events:**
- `chat:params-applied` - Parameters successfully applied to request
- `chat:params-rejected` - Parameters clamped or rejected due to validation
- `chat:debug-params` - Complete parameter payload (DEV only)

### Performance Considerations

**Validation Cost:**
- Parameter normalization adds ~1ms overhead per request
- Clamping operations are O(1) for all parameter types
- Debug storage limited to 100 most recent traces (DEV only)

**Memory Protection:**
- `num_ctx` limits prevent GPU memory exhaustion
- Stop sequence limits prevent request payload bloat
- Parameter validation prevents infinite loops in sampling

### Error Handling

**Validation Errors:**
```typescript
// Range violations trigger warnings, not errors
{ validationWarnings: ["temperature clamped from 3.0 to 2.0"] }

// Invalid types trigger hard errors
{ success: false, error: "VALIDATION_ERROR: topP must be number" }
```

**Fallback Behavior:**
- Missing parameters filled with documented defaults
- Invalid parameters replaced with safe defaults
- Critical failures fail-fast with descriptive error messages

This normalization system ensures that AI model behavior is predictable, safe, and consistent regardless of how users configure their model settings through the UI.

## Persistence Design


- Base directory: `${userData}/memory/`
  - `sessions/`: One JSON per session `{ id, createdAt, updatedAt, turns[], model, version }`
  - `summaries/`: Per-session summary JSON with debounced updates
  - `snapshots/`: Rolling last 3 snapshots per session for crash recovery
- Atomic writes: temp → fsync → rename swap; fsync parent dir to reduce partial writes on Windows.
- Recovery: On parse failure, restore newest snapshot automatically.
- Export/Import: JSON manifest (`type: puffin-memory`, `version`) containing all sessions; wipe preserves schema version file.
- Prune policy (service-level): caps by count, size (MB), and age (days); oldest-first eviction.
