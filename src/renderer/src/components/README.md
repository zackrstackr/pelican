# Puffin Components - UI Architecture & Integration

## Overview  
Puffin's React component hierarchy follows a domain-driven architecture with clear separation between presentation and business logic. Components integrate with Zustand stores and communicate via props, context, and custom hooks.

## Component Hierarchy

```
App (Error Boundary + Store Initialization)
└── AppLayout (Main Layout Container)
    ├── Sidebar
    │   ├── ModelSelector (AI Model Management)
    │   └── NetworkStatus (Service Health)
    ├── Main Content Area
    │   ├── ChatInterface (AI Conversations)  
    │   │   ├── ChatMessageList (Message Display)
    │   │   └── InputBar (User Input)
    │   └── UnifiedCanvasPanel (Visual Programming)
    │       ├── EnhancedFileTree (File Browser)
    │       ├── MonacoCanvasEditor (Code Editor)
    │       ├── CanvasView (Preview/Visualization)
    │       ├── AIDiffOverlay (Change Suggestions)
    │       └── ContextMenu (Right-click Actions)
    └── UserToolbar (Settings & User Controls)
        ├── MemoryControls (RAG Management)
        └── MemoryManager (Memory Administration)
```

## Domain-Specific Component Groups

### 1. Chat Domain Components

#### ChatInterface (`ChatInterface.tsx`)
**Purpose:** Main chat container orchestrating AI conversations

```typescript
interface ChatInterfaceProps {
  conversationId?: string
  model?: string
  systemPrompt?: string
  onMessageSent?: (message: string) => void
}

// Store Integration
const ChatInterface: React.FC<ChatInterfaceProps> = (props) => {
  const { sendMessage, isStreaming } = useEnhancedOllamaStore()
  const { messages } = useEnhancedMessageStore()
  const { searchMemories } = useMemoryStore()
  
  // Component coordinates message flow with RAG context
}
```

**Key Responsibilities:**
- Message flow coordination
- Streaming response handling
- Context integration (RAG)
- Error state management

**Child Components:**
- `ChatMessageList` - Message rendering with syntax highlighting
- `InputBar` - User input with suggestions and shortcuts

**Integration Points:**
- `enhancedOllamaStore` - AI model communication
- `enhancedMessageStore` - Message persistence
- `memoryStore` - Context retrieval for RAG

#### ChatMessageList (`ChatMessageList.tsx`)
**Purpose:** Renders conversation messages with rich formatting

```typescript
interface ChatMessageListProps {
  messages: ChatMessage[]
  isLoading?: boolean
  onMessageAction?: (messageId: string, action: string) => void
}

// Features
const ChatMessageList = ({ messages, isLoading }: ChatMessageListProps) => {
  // Virtual scrolling for performance with large conversations
  const { virtualItems } = useVirtual(containerRef, messages)
  
  // Code syntax highlighting
  const renderMessage = useCallback((message: ChatMessage) => {
    return <ReactMarkdown components={{ code: CodeBlock }} />
  }, [])
}
```

**Key Features:**
- Virtual scrolling for performance
- Code syntax highlighting with Prism.js  
- Copy/edit/regenerate message actions
- Markdown rendering with custom components
- Responsive design for mobile/desktop

#### InputBar (`InputBar.tsx`)
**Purpose:** User input interface with enhanced features

```typescript
interface InputBarProps {
  onSubmit: (message: string) => void
  placeholder?: string
  disabled?: boolean
  suggestions?: string[]
}

// Advanced Input Features
const InputBar = ({ onSubmit }: InputBarProps) => {
  const [value, setValue] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  
  // Auto-completion based on context
  const { suggestions } = useAutoComplete(value)
  
  // Keyboard shortcuts
  useHotkeys('ctrl+enter', () => onSubmit(value))
  useHotkeys('escape', () => setValue(''))
}
```

**Key Features:**
- Multi-line text input with auto-resize
- Context-aware auto-completion
- Keyboard shortcuts (Ctrl+Enter to send)
- File drag & drop for context
- Voice input integration

### 2. Canvas Domain Components

#### UnifiedCanvasPanel (`UnifiedCanvasPanel.tsx`)
**Purpose:** Main orchestrator for visual programming interface

```typescript
interface UnifiedCanvasPanelProps {
  initialFile?: string
  mode?: CanvasMode
  onFileChange?: (path: string, content: string) => void
}

const UnifiedCanvasPanel = (props: UnifiedCanvasPanelProps) => {
  // Store integrations
  const canvasState = useCanvasStore()
  const { mode, panelSizes } = useCanvasModeStore() 
  
  // Layout management
  const [layout, setLayout] = useResizableLayout(panelSizes)
  
  // File operations
  const handleFileSelect = useCallback(async (path: string) => {
    await canvasState.loadFile(path)
    canvasState.setCurrentFile(path)
  }, [canvasState])
}
```

**Layout Modes:**
- **Split View:** File tree + editor + preview (default)
- **Fullscreen:** Editor only for focused coding
- **Preview:** Live preview of visual content

**Key Responsibilities:**
- Component coordination and layout
- File operation orchestration  
- Mode switching and persistence
- Panel resizing and responsive design

#### MonacoCanvasEditor (`MonacoCanvasEditor.tsx`)
**Purpose:** Code editor integration with Monaco

```typescript
interface MonacoEditorProps {
  value: string
  language: string
  onChange: (value: string) => void
  onSave?: () => void
  readOnly?: boolean
}

const MonacoCanvasEditor = (props: MonacoEditorProps) => {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor>()
  const { theme, fontSize, tabSize } = useSettingsStore()
  
  // Monaco configuration
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.updateOptions({
        theme,
        fontSize,
        tabSize,
        wordWrap: 'on',
        minimap: { enabled: true }
      })
    }
  }, [theme, fontSize, tabSize])
}
```

**Features:**
- IntelliSense and auto-completion
- Multi-cursor editing
- Code folding and minimap
- Custom themes and keybindings  
- Real-time error highlighting

#### EnhancedFileTree (`EnhancedFileTree.tsx`)
**Purpose:** Hierarchical file system browser

```typescript
interface FileTreeProps {
  rootPath: string
  selectedPath?: string
  onFileSelect: (path: string) => void
  onFileAction: (path: string, action: FileAction) => void
}

const EnhancedFileTree = (props: FileTreeProps) => {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  
  // Lazy loading for large directories
  const { data: fileTree } = useAsyncFileTree(props.rootPath)
  
  // Drag and drop support
  const { dragHandlers, dropHandlers } = useDragAndDrop({
    onMove: handleFileMove,
    onCopy: handleFileCopy
  })
}
```

**Features:**
- Lazy loading for performance
- Drag & drop file operations
- Context menu integration
- Search and filtering
- Git status indicators

#### AIDiffOverlay (`AIDiffOverlay.tsx`)
**Purpose:** AI-suggested code changes visualization

```typescript
interface AIDiffOverlayProps {
  originalContent: string
  suggestedContent: string
  onAccept: (ranges?: DiffRange[]) => void
  onReject: () => void
}

const AIDiffOverlay = (props: AIDiffOverlayProps) => {
  // Diff calculation
  const diffResult = useMemo(() => 
    calculateDiff(props.originalContent, props.suggestedContent), 
    [props.originalContent, props.suggestedContent]
  )
  
  // Granular selection
  const [selectedRanges, setSelectedRanges] = useState<DiffRange[]>([])
  
  return (
    <DiffViewer
      oldValue={props.originalContent}
      newValue={props.suggestedContent}
      splitView={true}
      onSelectionChange={setSelectedRanges}
    />
  )
}
```

**Features:**
- Side-by-side diff visualization
- Granular accept/reject of changes
- Syntax-aware highlighting
- Conflict resolution interface
- Explanation tooltips for changes

### 3. Memory/RAG Domain Components

#### MemoryControls (`memory/MemoryControls.tsx`)
**Purpose:** User interface for RAG memory operations

```typescript
interface MemoryControlsProps {
  onMemoryAdded?: (memory: MemoryItem) => void
  onSearch?: (query: string) => void
}

const MemoryControls = (props: MemoryControlsProps) => {
  const { addMemory, searchMemories, isIndexing } = useMemoryStore()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  
  // File processing for memory addition
  const handleFileUpload = useCallback(async (files: File[]) => {
    for (const file of files) {
      const content = await file.text()
      await addMemory(content, { 
        fileName: file.name,
        fileType: file.type,
        uploadedAt: Date.now()
      })
    }
  }, [addMemory])
}
```

**Features:**
- Text input for manual memory addition
- File upload with processing
- Real-time search with results
- Memory organization and tagging
- Bulk operations (import/export)

#### MemoryManager (`memory/MemoryManager.tsx`)  
**Purpose:** Advanced memory administration interface

```typescript
const MemoryManager = () => {
  const { 
    memories, 
    collections, 
    deleteMemory, 
    createCollection 
  } = useMemoryStore()
  
  // Batch operations
  const [selectedMemories, setSelectedMemories] = useState<Set<string>>(new Set())
  
  // Collection management
  const handleCreateCollection = useCallback(async (name: string) => {
    await createCollection(name)
    // Organize memories into collection
  }, [createCollection])
}
```

**Features:**
- Memory browsing and search
- Collection organization
- Batch delete/move operations  
- Memory analytics and insights
- Export/import functionality

## Component Integration Patterns

### 1. Store-to-Component Binding
```typescript
// Pattern: Selective store subscriptions
const ChatInterface = () => {
  // Subscribe only to needed state slices
  const isStreaming = useEnhancedOllamaStore(state => state.isStreaming)
  const currentModel = useEnhancedOllamaStore(state => state.currentModel)
  const messages = useEnhancedMessageStore(state => 
    state.getConversationMessages(conversationId)
  )
  
  // Avoid whole store subscriptions
  // const store = useEnhancedOllamaStore() // ❌ Causes unnecessary renders
}
```

### 2. Cross-Component Communication
```typescript
// Pattern: Custom hooks for component coordination  
const useCanvasIntegration = () => {
  const canvasStore = useCanvasStore()
  const messageStore = useEnhancedMessageStore()
  
  // Coordinate canvas and chat for code assistance
  const requestCodeHelp = useCallback(async (selectedCode: string) => {
    const context = canvasStore.currentFile
    const message = `Help with this code from ${context}:\n\`\`\`\n${selectedCode}\n\`\`\``
    
    return messageStore.addMessage({
      content: message,
      role: 'user',
      metadata: { codeContext: context }
    })
  }, [canvasStore, messageStore])
  
  return { requestCodeHelp }
}
```

### 3. Event-Driven Updates  
```typescript
// Pattern: Component event coordination
const useCanvasSync = () => {
  const canvasStore = useCanvasStore()
  
  useEffect(() => {
    // Listen for file system changes
    const handleFileChange = (path: string, content: string) => {
      if (path === canvasStore.currentFile) {
        // Update editor if current file changed externally
        canvasStore.updateFileContent(path, content)
      }
    }
    
    window.puffin.on('canvas:fileChanged', handleFileChange)
    return () => window.puffin.off('canvas:fileChanged', handleFileChange)
  }, [canvasStore])
}
```

## Performance Optimization Patterns

### 1. Virtual Scrolling for Large Lists
```typescript
// Pattern: Efficient rendering of large datasets
const VirtualizedMessageList = ({ messages }: { messages: ChatMessage[] }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  
  const { virtualItems, totalSize } = useVirtual({
    size: messages.length,
    parentRef: containerRef,
    estimateSize: useCallback(() => 80, []), // Average message height
    overscan: 5
  })
  
  return (
    <div ref={containerRef} style={{ height: '400px', overflow: 'auto' }}>
      <div style={{ height: `${totalSize}px`, position: 'relative' }}>
        {virtualItems.map(virtualRow => (
          <MessageComponent 
            key={virtualRow.key}
            message={messages[virtualRow.index]}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${virtualRow.start}px)`
            }}
          />
        ))}
      </div>
    </div>
  )
}
```

### 2. Memoization for Expensive Operations
```typescript
// Pattern: Prevent unnecessary re-computations
const CodeBlock = ({ code, language }: CodeBlockProps) => {
  // Expensive syntax highlighting
  const highlightedCode = useMemo(() => {
    return Prism.highlight(code, Prism.languages[language] || Prism.languages.plain, language)
  }, [code, language])
  
  return <pre dangerouslySetInnerHTML={{ __html: highlightedCode }} />
}

// Pattern: Memoize entire components when props are stable
export default memo(CodeBlock, (prevProps, nextProps) => {
  return prevProps.code === nextProps.code && prevProps.language === nextProps.language
})
```

### 3. Debounced Operations
```typescript
// Pattern: Debounce expensive operations
const SearchInput = ({ onSearch }: { onSearch: (query: string) => void }) => {
  const [query, setQuery] = useState('')
  
  // Debounce search to avoid excessive API calls
  const debouncedSearch = useMemo(
    () => debounce(onSearch, 300),
    [onSearch]
  )
  
  useEffect(() => {
    if (query.trim()) {
      debouncedSearch(query)
    }
  }, [query, debouncedSearch])
  
  return (
    <input 
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      placeholder="Search memories..."
    />
  )
}
```

## Error Handling Patterns

### 1. Component-Level Error Boundaries
```typescript
// Pattern: Localized error handling
const CanvasErrorBoundary = ({ children }: { children: ReactNode }) => {
  return (
    <ErrorBoundary
      fallback={({ error, resetErrorBoundary }) => (
        <div className="error-canvas">
          <h2>Canvas Error</h2>
          <p>{error.message}</p>
          <button onClick={resetErrorBoundary}>Reload Canvas</button>
        </div>
      )}
      onError={(error, errorInfo) => {
        console.error('Canvas error:', error, errorInfo)
        // Send to telemetry
      }}
    >
      {children}
    </ErrorBoundary>
  )
}
```

### 2. Async Error Handling  
```typescript
// Pattern: Graceful async error handling
const useAsyncOperation = () => {
  const [state, setState] = useState<AsyncState>({
    loading: false,
    error: null,
    data: null
  })
  
  const executeAsync = useCallback(async (operation: () => Promise<any>) => {
    setState(prev => ({ ...prev, loading: true, error: null }))
    
    try {
      const data = await operation()
      setState({ loading: false, error: null, data })
      return data
    } catch (error) {
      setState({ loading: false, error: error as Error, data: null })
      throw error
    }
  }, [])
  
  return [state, executeAsync] as const
}
```

This component architecture ensures maintainable, performant, and type-safe UI development while enabling rich integration between different application domains.
