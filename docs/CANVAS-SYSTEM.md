# Puffin Canvas System - Visual Programming Architecture

## Overview
The Canvas system is Puffin's visual programming interface, combining Monaco Editor with AI-powered code generation, real-time file watching, and collaborative editing features.

## System Components

### Frontend (Renderer Process)

#### Core Canvas Components (`src/renderer/src/components/canvas/`)

**UnifiedCanvasPanel** - Main orchestration component
```typescript
interface UnifiedCanvasPanelProps {
  initialPath?: string
  mode?: 'split' | 'fullscreen' | 'preview'
  onFileChange?: (path: string, content: string) => void
}
```
- Coordinates all canvas functionality
- Manages layout modes and panel resizing  
- Handles file operations and state synchronization
- Integration point for AI diff overlay

**MonacoCanvasEditor** - Code editing interface
```typescript
interface MonacoEditorProps {
  value: string
  language: string
  theme?: 'vs-dark' | 'vs-light'
  onChange: (value: string) => void
  onSave: () => Promise<void>
}
```
- Monaco Editor integration with IntelliSense
- Syntax highlighting for 50+ languages
- Real-time collaboration cursors
- Custom themes and key bindings

**EnhancedFileTree** - Workspace navigation
```typescript
interface FileTreeProps {
  rootPath: string
  selectedFile?: string
  onFileSelect: (path: string) => void
  onFileCreate: (path: string, type: 'file' | 'directory') => void
}
```
- Hierarchical file browser with lazy loading
- Context menu operations (create, delete, rename)
- Drag & drop file organization
- Search and filtering capabilities

**AIDiffOverlay** - AI-suggested changes
```typescript
interface AIDiffOverlayProps {
  originalContent: string
  suggestedContent: string
  onAccept: () => void
  onReject: () => void
  onPartialAccept: (ranges: Range[]) => void
}
```
- Side-by-side diff visualization
- Granular accept/reject of changes
- Conflict resolution interface
- Integration with AI conversation context

### State Management (`src/renderer/src/stores/`)

#### Canvas Store (`canvasStore.ts`)
```typescript
interface CanvasState {
  // File Management
  currentFile: string | null
  files: Map<string, FileMetadata>
  fileContents: Map<string, string>
  unsavedChanges: Set<string>
  
  // Editor State  
  editorState: EditorConfiguration
  cursorPositions: Map<string, Position>
  selections: Map<string, Selection[]>
  
  // UI State
  layoutMode: 'split' | 'fullscreen' | 'preview'
  panelSizes: PanelDimensions
  activePanel: 'editor' | 'preview' | 'files'
  
  // Actions
  loadFile: (path: string) => Promise<void>
  saveFile: (path: string, content: string) => Promise<void>
  createFile: (path: string, type: 'file' | 'directory') => Promise<void>
  deleteFile: (path: string) => Promise<void>
}
```

### Backend (Main Process)

#### Canvas Workspace (`src/main/canvasWorkspace.ts`)
```typescript
class CanvasWorkspace {
  private workspaceDir: string
  private fileWatcher: FSWatcher
  
  async initialize(workspaceDir: string): Promise<void>
  async loadFile(path: string): Promise<FileContent>
  async saveFile(path: string, content: string): Promise<void>
  async watchFiles(patterns: string[]): Promise<void>
  async getFileTree(rootPath: string): Promise<FileTreeNode>
}
```
- File system operations with validation
- Real-time file watching and change propagation
- Project structure management
- Security: restricted to workspace directory

#### Canvas IPC Handlers (`src/main/ipc/canvasHandlers.ts`)
```typescript
const canvasHandlers = {
  'canvas:load': handleFileLoad,
  'canvas:save': handleFileSave, 
  'canvas:create': handleFileCreate,
  'canvas:delete': handleFileDelete,
  'canvas:watch': handleFileWatch,
  'canvas:getTree': handleGetFileTree
}
```

## Data Flow Architecture

### 1. File Loading Flow
```mermaid
graph TD
    A[User clicks file] --> B[FileTree component]
    B --> C[canvasStore.loadFile]
    C --> D[IPC canvas:load]
    D --> E[Main process file read]
    E --> F[Content returned to renderer]
    F --> G[Monaco Editor updated]
    G --> H[Store state synchronized]
```

### 2. Real-time Editing Flow
```mermaid
graph TD
    A[User types in Monaco] --> B[onChange handler]
    B --> C[canvasStore.updateContent]
    C --> D[Debounced save trigger]
    D --> E[IPC canvas:save]
    E --> F[File written to disk]
    F --> G[File watcher detects change]
    G --> H[Other instances notified]
```

### 3. AI Integration Flow
```mermaid
graph TD
    A[User requests AI help] --> B[Canvas context extracted]
    B --> C[Chat system with code context]
    C --> D[AI generates suggestions]
    D --> E[AIDiffOverlay displays changes]
    E --> F[User accepts/rejects]
    F --> G[Changes applied to Monaco]
    G --> H[File saved automatically]
```

## Monaco Editor Integration

### Language Support
```typescript
const SUPPORTED_LANGUAGES = [
  'typescript', 'javascript', 'python', 'rust', 'go',
  'html', 'css', 'json', 'yaml', 'markdown',
  'shell', 'sql', 'dockerfile', 'xml'
]
```

### Custom Monaco Configuration (`src/renderer/src/config/monaco-config-v2.ts`)
```typescript
export const monacoConfig = {
  // Editor settings
  theme: 'puffin-dark',
  fontSize: 14,
  tabSize: 2,
  wordWrap: 'on',
  
  // IntelliSense
  quickSuggestions: true,
  suggestOnTriggerCharacters: true,
  acceptSuggestionOnEnter: 'on',
  
  // Code formatting  
  formatOnSave: true,
  formatOnPaste: true,
  
  // Custom key bindings
  keyBindings: {
    'Ctrl+S': 'saveFile',
    'Ctrl+Shift+P': 'showCommands',
    'Ctrl+/': 'toggleComment'
  }
}
```

### Theme System
```typescript
interface CanvasTheme {
  base: 'vs' | 'vs-dark' | 'hc-black'
  colors: ThemeColors
  tokenColors: TokenColorRule[]
}

const themes = {
  'puffin-dark': darkTheme,
  'puffin-light': lightTheme,
  'puffin-contrast': highContrastTheme
}
```

## File System Integration

### Workspace Structure
```
/canvas-workspace/
├── projects/           # User projects
│   ├── project-1/
│   └── project-2/
├── templates/          # Code templates
│   ├── react-component.tsx
│   └── python-script.py
├── shared/             # Shared utilities
└── .puffin/           # Canvas metadata
    ├── settings.json
    └── recent-files.json
```

### File Watching Strategy
```typescript
const watcherConfig = {
  ignored: ['node_modules', '.git', '.DS_Store'],
  persistent: true,
  ignoreInitial: true,
  followSymlinks: false,
  
  // Performance optimization
  awaitWriteFinish: {
    stabilityThreshold: 100,
    pollInterval: 100
  }
}
```

## Performance Optimizations

### Virtual Scrolling for Large Files
```typescript
interface VirtualScrollConfig {
  itemHeight: number
  bufferSize: number
  renderWindow: number
  scrollDebounce: number
}
```

### Debounced Operations
```typescript
const debouncedSave = debounce(saveFile, 500)
const debouncedSearch = debounce(searchFiles, 300)  
const debouncedValidation = debounce(validateSyntax, 1000)
```

### Content Streaming
For very large files, content is streamed in chunks:
```typescript
interface StreamingConfig {
  chunkSize: 1024 * 100  // 100KB chunks
  maxPreviewSize: 1024 * 1024  // 1MB max preview
  loadOnDemand: true
}
```

## AI Integration Features

### Context-Aware Code Generation
```typescript
interface CodeContext {
  currentFile: string
  selectedText: string
  cursorPosition: Position
  projectStructure: FileTreeNode
  imports: ImportStatement[]
  nearbyFunctions: FunctionDeclaration[]
}
```

### Smart Diff Visualization
```typescript
interface DiffVisualization {
  additions: LineRange[]
  deletions: LineRange[]
  modifications: LineRange[]
  conflictMarkers: ConflictMarker[]
  
  // Interactive features
  acceptPartial: (range: LineRange) => void
  rejectPartial: (range: LineRange) => void
  explainChange: (range: LineRange) => Promise<string>
}
```

## Security Considerations

### Workspace Sandboxing
- Files restricted to workspace directory
- No access to system files or parent directories
- Path traversal protection with comprehensive validation

### Code Execution Safety  
- No automatic code execution
- User must explicitly run/preview code
- Sandboxed preview environment for web content

### AI Safety
- Code review prompts for potentially dangerous operations
- Automatic detection of system calls and file operations
- User confirmation required for destructive changes

## Extension Points

### Custom File Types
```typescript
interface FileTypeHandler {
  extensions: string[]
  language: string
  preview: (content: string) => ReactNode
  validate: (content: string) => ValidationResult[]
  format: (content: string) => string
}
```

### Plugin Integration
```typescript
interface CanvasPlugin {
  id: string
  name: string
  version: string
  
  // Lifecycle
  activate: (context: CanvasContext) => void
  deactivate: () => void
  
  // Features
  commands: Command[]
  contextMenuItems: ContextMenuItem[]
  themes: Theme[]
}
```

The Canvas system provides a powerful, secure, and extensible visual programming environment that seamlessly integrates with Puffin's AI capabilities.
