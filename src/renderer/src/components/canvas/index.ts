/**
 * CANVAS COMPONENTS - Visual Programming Interface
 * 
 * COMPONENT ARCHITECTURE:
 * - UnifiedCanvasPanel: Main container, coordinates all canvas functionality
 * - MonacoCanvasEditor: Code editor with syntax highlighting and IntelliSense
 * - EnhancedFileTree: Workspace file explorer with context menu actions
 * - AIDiffOverlay: Shows AI-suggested code changes with accept/reject UI
 * - CanvasView: Display layer for rendered canvas content 
 * - CanvasResizer: Draggable panels for responsive layout
 * - ContextMenu: Right-click actions for files and code blocks
 * 
 * INTEGRATION POINTS:
 * - canvasStore: File state, editor content, UI modes
 * - IPC canvasHandlers: File I/O, workspace operations
 * - Monaco Editor: Syntax highlighting, autocomplete, themes
 */

// Core canvas container - coordinates all functionality
export { default as UnifiedCanvasPanel } from './FsMonacoPanel';

// Code editing with Monaco integration  
export { default as MonacoCanvasEditor } from './MonacoCanvasEditor';

// File system navigation and management
export { default as EnhancedFileTree } from './EnhancedFileTree';

// AI-assisted code suggestions and diffs
export { default as AIDiffOverlay } from './AIDiffOverlay';

// Crash recovery and session restoration
export { default as RecoveryDialog } from './RecoveryDialog';

// Canvas content visualization and interaction
export { default as CanvasView } from './CanvasView';

// Layout management and responsive panels
export { default as CanvasResizer } from './CanvasResizer';

// User interaction menus and commands
export { default as ContextMenu } from './ContextMenu';
