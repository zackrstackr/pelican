# Puffin Stores - State Management Architecture

## Overview
Puffin uses Zustand for reactive state management with persistence, type safety, and cross-component coordination. Each store manages a specific domain with clear boundaries and integration points.

## Store Architecture Map

```mermaid
graph TB
    A[App Component] --> B[Store Layer]
    
    subgraph "Store Layer"
        C[canvasStore<br/>File Operations]
        D[enhancedOllamaStore<br/>AI Models]  
        E[enhancedMessageStore<br/>Chat History]
        F[memoryStore<br/>RAG System]
        G[settingsStore<br/>User Preferences]
        H[canvasModeStore<br/>UI Layout]
    end
    
    subgraph "Integration Layer"
        I[IPC Handlers<br/>Main Process]
        J[Monaco Editor<br/>Code Editor]
        K[ChromaDB<br/>Vector Store]
        L[Ollama<br/>AI Models]
    end
    
    C --> I
    C --> J
    D --> I
    D --> L  
    E --> I
    F --> I
    F --> K
    G --> I
```

## Core Stores

### 1. Canvas Store (`canvasStore.ts`)
**Domain:** Visual programming workspace and file operations

```typescript
interface CanvasStoreState {
  // File Management
  currentFile: string | null
  files: Map<string, FileMetadata>
  fileContents: Map<string, string>
  unsavedChanges: Set<string>
  workspaceRoot: string
  
  // Editor State
  editorConfig: MonacoConfig
  cursorPositions: Map<string, Position>
  
  // Actions
  loadFile: (path: string) => Promise<void>
  saveFile: (path: string, content?: string) => Promise<void>
  createFile: (path: string, type: 'file' | 'directory') => Promise<void>
  setCurrentFile: (path: string | null) => void
}
```

**Key Responsibilities:**
- File system operations through IPC
- Monaco Editor integration and configuration
- Workspace state persistence
- Unsaved changes tracking

**Integration Points:**
- `UnifiedCanvasPanel` - Main UI coordination
- `MonacoCanvasEditor` - Real-time content sync
- `EnhancedFileTree` - File browser operations
- IPC `canvas:*` - Backend file operations

### 2. Enhanced Ollama Store (`enhancedOllamaStore.ts`)  
**Domain:** AI model management and conversation handling

```typescript
interface EnhancedOllamaStoreState {
  // Model Management
  models: OllamaModel[]
  currentModel: string | null
  modelStatus: ModelStatus
  
  // Conversation State
  conversations: Map<string, Conversation>
  activeConversationId: string | null
  streamingState: StreamingState
  
  // Actions  
  loadModels: () => Promise<void>
  switchModel: (modelName: string) => Promise<void>
  sendMessage: (message: string, conversationId?: string) => Promise<void>
  createConversation: (title?: string) => string
}
```

**Key Responsibilities:**
- Ollama service integration and health monitoring
- Model switching and configuration
- Conversation lifecycle management  
- Streaming response coordination

**Integration Points:**
- `ChatInterface` - Message sending and display
- `ModelSelector` - Model switching UI
- IPC `models:*` - Backend model operations
- `enhancedMessageStore` - Message persistence

### 3. Enhanced Message Store (`enhancedMessageStore.ts`)
**Domain:** Chat history and message formatting

```typescript  
interface EnhancedMessageStoreState {
  // Message Management
  messages: Map<string, ChatMessage>
  conversationMessages: Map<string, string[]>
  totalMessages: number
  
  // UI State
  isLoading: boolean
  error: string | null
  selectedMessage: string | null
  
  // Actions
  addMessage: (message: Omit<ChatMessage, 'id'>) => string
  updateMessage: (id: string, updates: Partial<ChatMessage>) => void
  deleteMessage: (id: string) => void
  getConversationMessages: (conversationId: string) => ChatMessage[]
}
```

**Key Responsibilities:**
- Message persistence and retrieval
- Conversation threading and organization
- Message formatting and metadata
- Search and filtering capabilities

**Integration Points:**
- `ChatMessageList` - Message rendering
- `enhancedOllamaStore` - New message creation
- IPC `chat:*` - Message persistence
- `memoryStore` - Context integration

### 4. Memory Store (`useMemoryStore.ts`)
**Domain:** RAG memory management and ChromaDB integration

```typescript
interface MemoryStoreState {
  // Memory Collections
  memories: MemoryItem[]
  collections: ChromaCollection[]
  searchResults: SearchResult[]
  
  // State
  isIndexing: boolean
  searchQuery: string
  selectedMemory: MemoryItem | null
  
  // Actions
  addMemory: (content: string, metadata?: Record<string, any>) => Promise<void>
  searchMemories: (query: string, limit?: number) => Promise<SearchResult[]>
  deleteMemory: (id: string) => Promise<void>
  createCollection: (name: string) => Promise<void>
}
```

**Key Responsibilities:**
- Vector embedding generation and storage
- Semantic search and retrieval
- Memory organization and tagging
- ChromaDB collection management

**Integration Points:**
- `MemoryControls` - Memory management UI
- `MemoryManager` - Collection administration
- IPC `memory:*` - ChromaDB operations
- `enhancedOllamaStore` - RAG context injection

### 5. Settings Store (`useSettingsStore.ts`)
**Domain:** User preferences and application configuration

```typescript
interface SettingsStoreState {
  // UI Preferences
  theme: 'light' | 'dark' | 'auto'
  fontSize: number
  language: string
  
  // AI Configuration
  defaultModel: string
  temperature: number
  systemPrompt: string
  
  // Canvas Settings
  autoSave: boolean
  tabSize: number
  wordWrap: boolean
  
  // Actions
  updateTheme: (theme: ThemeMode) => void
  updateAISettings: (settings: Partial<AISettings>) => void
  updateCanvasSettings: (settings: Partial<CanvasSettings>) => void
  resetToDefaults: () => void
}
```

**Key Responsibilities:**
- Persistent user preference storage
- Theme and appearance management
- AI model default configuration
- Canvas editor preferences

**Integration Points:**
- `AppLayout` - Theme application  
- `UserToolbar` - Settings UI
- `MonacoCanvasEditor` - Editor configuration
- IPC `settings:*` - Persistence

### 6. Canvas Mode Store (`useCanvasModeStore.ts`)
**Domain:** Canvas UI layout and interaction modes

```typescript
interface CanvasModeStoreState {
  // Layout State
  mode: 'split' | 'fullscreen' | 'preview'
  panelSizes: PanelDimensions
  activePanel: 'editor' | 'files' | 'preview'
  
  // UI State
  showFileTree: boolean
  showMinimap: boolean
  showLineNumbers: boolean
  
  // Actions  
  setMode: (mode: CanvasMode) => void
  setPanelSize: (panel: string, size: number) => void
  togglePanel: (panel: string) => void
}
```

**Key Responsibilities:**
- Canvas layout mode management
- Panel sizing and visibility
- UI state persistence
- Responsive layout coordination

**Integration Points:**
- `UnifiedCanvasPanel` - Layout coordination
- `CanvasResizer` - Panel sizing
- `CanvasView` - Mode switching

## Store Integration Patterns

### 1. Cross-Store Communication
```typescript
// Pattern: Store subscription for reactive updates
useEffect(() => {
  const unsubscribeOllama = useEnhancedOllamaStore.subscribe(
    (state) => state.activeConversationId,
    (conversationId) => {
      // Update message store when conversation changes
      useEnhancedMessageStore.getState().loadConversation(conversationId)
    }
  )
  return unsubscribeOllama
}, [])
```

### 2. Computed State Patterns
```typescript
// Pattern: Derived state selectors
const useConversationWithMessages = (conversationId: string) => {
  const conversation = useEnhancedOllamaStore(state => 
    state.conversations.get(conversationId)
  )
  const messages = useEnhancedMessageStore(state =>
    state.getConversationMessages(conversationId)
  )
  
  return useMemo(() => ({
    ...conversation,
    messages,
    messageCount: messages.length
  }), [conversation, messages])
}
```

### 3. Async Action Coordination
```typescript
// Pattern: Multi-store async operations
const sendMessageWithContext = async (content: string) => {
  const { currentModel } = useEnhancedOllamaStore.getState()
  const { searchMemories } = useMemoryStore.getState()
  const { addMessage } = useEnhancedMessageStore.getState()
  
  // 1. Search for relevant context
  const context = await searchMemories(content, 5)
  
  // 2. Create user message
  const messageId = addMessage({ 
    content, 
    role: 'user',
    timestamp: Date.now()
  })
  
  // 3. Send to AI with context
  const response = await sendMessage(content, {
    context: context.map(r => r.content),
    conversationId: 'current'
  })
  
  // 4. Add AI response  
  addMessage({
    content: response,
    role: 'assistant', 
    timestamp: Date.now()
  })
}
```

## Persistence Strategy

### Local Storage Integration
```typescript
// Pattern: Automatic persistence with selective sync
const persistConfig = {
  name: 'puffin-settings',
  storage: createJSONStorage(() => localStorage),
  
  // Only persist specific fields
  partialize: (state) => ({
    theme: state.theme,
    defaultModel: state.defaultModel,
    canvasSettings: state.canvasSettings
  })
}
```

### IPC Persistence
```typescript
// Pattern: Main process persistence for sensitive data
const persistToMain = async (storeName: string, data: any) => {
  await window.puffin.storage.save(storeName, data)
}

// Triggered on store changes
useEffect(() => {
  const unsubscribe = useSettingsStore.subscribe(
    (state) => state,
    (settings) => persistToMain('settings', settings)
  )
  return unsubscribe
}, [])
```

## Performance Optimizations

### Selective Subscriptions
```typescript
// Pattern: Subscribe only to specific state slices
const currentFile = useCanvasStore(state => state.currentFile)
const fileContent = useCanvasStore(state => 
  state.currentFile ? state.fileContents.get(state.currentFile) : null
)

// Avoid subscribing to entire store
const wholStore = useCanvasStore() // ❌ Causes unnecessary re-renders
```

### Batched Updates  
```typescript
// Pattern: Batch multiple store updates
const batchUpdateCanvas = (updates: CanvasUpdates) => {
  useCanvasStore.setState(state => ({
    ...state,
    currentFile: updates.currentFile,
    fileContents: new Map([...state.fileContents, ...updates.fileContents]),
    unsavedChanges: new Set([...state.unsavedChanges, ...updates.unsavedChanges])
  }))
}
```

### Memory Management
```typescript
// Pattern: Cleanup subscriptions and large objects
const useMemoryOptimizedStore = () => {
  useEffect(() => {
    return () => {
      // Clear large objects on unmount
      useCanvasStore.getState().clearCache()
      useMemoryStore.getState().clearSearchResults()
    }
  }, [])
}
```

## Development Tools

### Store Debugging
```typescript
// Development-only store inspection
if (import.meta.env.DEV) {
  (window as any).__stores = {
    canvas: useCanvasStore,
    ollama: useEnhancedOllamaStore,
    messages: useEnhancedMessageStore,
    memory: useMemoryStore,
    settings: useSettingsStore,
    canvasMode: useCanvasModeStore
  }
}
```

### Redux DevTools Integration
```typescript
// Zustand + Redux DevTools for time-travel debugging
const createStoreWithDevtools = <T>(
  initializer: StateCreator<T>
) => {
  if (import.meta.env.DEV) {
    return create<T>()(
      devtools(initializer, { name: 'PuffinStore' })
    )
  }
  return create<T>()(initializer)
}
```

This store architecture enables Puffin to maintain complex application state while ensuring type safety, performance, and maintainability.
