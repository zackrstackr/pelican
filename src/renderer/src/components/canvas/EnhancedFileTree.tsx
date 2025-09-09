// Enhanced File Tree - Phase 4B Canvas Workspace integration
import React, { useMemo, useCallback, useState, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'
import { 
  FileText, 
  Folder, 
  RefreshCw,
  AlertCircle,
  Loader2,
  Pencil,
  FolderPlus,
  ArrowRight,
  Trash2,
  Plus
} from 'lucide-react'
import { Button } from '@/components/ui/button'

// Phase 4B: Recent file data structure from api.canvas.listRecentDocs()
interface RecentFile {
  id: string
  path: string
  title: string
  updatedAt: string
  size?: number
  language?: string
}

interface EnhancedFileTreeProps {
  className?: string
}

export const EnhancedFileTree: React.FC<EnhancedFileTreeProps> = ({ 
  className
}) => {
  // Phase 4B: Local state for recent files (memoized view model)
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isRenaming, setIsRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  
  // Canvas slice integration for selection state (isolated)
  const {
    setSelectedFile,
    setLastOpened,
    getSelectedFile,
    clearAutosave,
    setDirty
  } = useEnhancedMessageStore()
  
  const selectedFileId = getSelectedFile()
  const listRef = useRef<HTMLDivElement>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)

  // Load recent files via Phase 4B API
  const loadRecentFiles = useCallback(async () => {
    setLoading(true)
    setError(null)
    
    try {
      // Emit telemetry (dev-safe, redacted)
      const traceId = `recent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      window.dispatchEvent(new CustomEvent('canvas:recent_loaded', {
        detail: { traceId, count: 0 } // Will update with actual count after load
      }))
      
      const files = await (window.api.canvas as any).listRecentDocs()
      
      // Transform API response to view model, sorted by updatedAt desc
      const transformed: RecentFile[] = (files || [])
        .map((file: any) => ({
          id: file.id || file.path,
          path: file.path || file.id,
          title: file.title || file.path?.split('/').pop() || 'Untitled',
          updatedAt: file.updatedAt || file.lastModified || new Date().toISOString(),
          size: file.size,
          language: file.language
        }))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      
      setRecentFiles(transformed)
      
      // Update telemetry with actual count
      window.dispatchEvent(new CustomEvent('canvas:recent_loaded', {
        detail: { traceId, count: transformed.length }
      }))
      
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to load recent files'
      setError(errorMsg)
      console.error('Failed to load recent files:', err)
      
      // Emit error telemetry
      window.dispatchEvent(new CustomEvent('canvas:recent_error', {
        detail: { 
          error: errorMsg,
          traceId: `error_${Date.now()}`
        }
      }))
    } finally {
      setLoading(false)
    }
  }, [])

  // Refresh files on mount and after actions
  useEffect(() => {
    loadRecentFiles()
  }, [loadRecentFiles])

  // Handle file selection with keyboard navigation
  const handleFileSelect = useCallback(async (file: RecentFile, openFile = false) => {
    setSelectedFile(file.id)
    
    if (openFile) {
      try {
        const traceId = `open_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        
        // Clear autosave for previous file
        const previousId = getSelectedFile()
        if (previousId && previousId !== file.id) {
          clearAutosave(previousId)
        }
        
        // Open via Phase 4B API
        await (window.api.canvas as any).open(file.id)
        
        // Track as last opened in canvas slice
        setLastOpened(file.id)
        
        // Clear dirty after successful open (first save post-recovery)
        setDirty(file.id, false)
        
        // Emit telemetry (content redacted)
        window.dispatchEvent(new CustomEvent('canvas:opened', {
          detail: { 
            docId: file.id, // Redacted in production
            traceId,
            title: file.title // Redacted in production
          }
        }))
        
        // Refresh recent list to update sort order
        await loadRecentFiles()
        
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Failed to open file'
        setError(errorMsg)
        console.error('Failed to open file:', err)
      }
    }
  }, [setSelectedFile, getSelectedFile, clearAutosave, setLastOpened, setDirty, loadRecentFiles])

  // Handle new file creation
  const handleNewFile = useCallback(async () => {
    try {
      const traceId = `new_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      
      // Create new document via saveAs (bootstrap new doc)
      const newDoc = {
        version: '1.0.0',
        type: 'canvas-document',
        metadata: {
          title: 'Untitled Canvas',
          createdAt: new Date().toISOString(),
          generator: 'PuffinAI-Canvas'
        },
        files: []
      }
      
      const result = await (window.api.canvas as any).saveAs(newDoc, 'Untitled Canvas')
      
      // Emit telemetry 
      window.dispatchEvent(new CustomEvent('canvas:created', {
        detail: { 
          docId: result.id,
          traceId
        }
      }))
      
      // Refresh recent list 
      await loadRecentFiles()
      
      // Select the new file
      setSelectedFile(result.id)
      
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to create new file'
      setError(errorMsg)
      console.error('Failed to create new file:', err)
    }
  }, [loadRecentFiles, setSelectedFile])

  // Handle file rename
  const handleRename = useCallback(async (file: RecentFile, newTitle: string) => {
    if (!newTitle.trim() || newTitle === file.title) {
      setIsRenaming(null)
      return
    }
    
    try {
      const traceId = `rename_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      
      // Use dedicated rename API if available, otherwise fallback to saveAs
      if (typeof (window.api.canvas as any).rename === 'function') {
        await (window.api.canvas as any).rename(file.path, newTitle)
      } else {
        // Fallback: load document and saveAs with new title
        const doc = await (window.api.canvas as any).open(file.id)
        doc.metadata.title = newTitle.trim()
        await (window.api.canvas as any).saveAs(doc, newTitle.trim())
      }
      
      // Emit telemetry (content redacted)
      window.dispatchEvent(new CustomEvent('canvas:renamed', {
        detail: { 
          docId: file.id,
          traceId,
          newTitle: newTitle.trim() // Redacted in production
        }
      }))
      
      // Refresh recent list immediately
      await loadRecentFiles()
      
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to rename file'
      setError(errorMsg)
      console.error('Failed to rename file:', err)
    } finally {
      setIsRenaming(null)
    }
  }, [loadRecentFiles])

  // Handle file deletion (guarded if no delete API)
  const handleDelete = useCallback(async (file: RecentFile) => {
    if (typeof window.api.canvas.delete !== 'function') {
      console.warn('Delete operation not available')
      return
    }
    
    if (!window.confirm(`Delete "${file.title}"? This action cannot be undone.`)) {
      return
    }
    
    try {
      await (window.api.canvas as any).delete(file.id)
      await loadRecentFiles()
      
      // Clear selection if deleted file was selected
      if (selectedFileId === file.id) {
        setSelectedFile(null)
      }
      
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to delete file'
      setError(errorMsg)
      console.error('Failed to delete file:', err)
    }
  }, [loadRecentFiles, selectedFileId, setSelectedFile])

  // Keyboard navigation handler
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (recentFiles.length === 0) return
    
    const currentIndex = selectedFileId 
      ? recentFiles.findIndex(f => f.id === selectedFileId)
      : -1
    
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault()
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : recentFiles.length - 1
        handleFileSelect(recentFiles[prevIndex])
        break
        
      case 'ArrowDown':
        e.preventDefault()
        const nextIndex = currentIndex < recentFiles.length - 1 ? currentIndex + 1 : 0
        handleFileSelect(recentFiles[nextIndex])
        break
        
      case 'Home':
        e.preventDefault()
        handleFileSelect(recentFiles[0])
        break
        
      case 'End':
        e.preventDefault()
        handleFileSelect(recentFiles[recentFiles.length - 1])
        break
        
      case 'Enter':
        e.preventDefault()
        if (selectedFileId) {
          const file = recentFiles.find(f => f.id === selectedFileId)
          if (file) handleFileSelect(file, true)
        }
        break
        
      case 'F2':
        e.preventDefault()
        if (selectedFileId) {
          const file = recentFiles.find(f => f.id === selectedFileId)
          if (file) {
            setIsRenaming(file.id)
            setRenameValue(file.title)
          }
        }
        break
        
      case 'Delete':
        e.preventDefault()
        if (selectedFileId && typeof (window.api.canvas as any).delete === 'function') {
          const file = recentFiles.find(f => f.id === selectedFileId)
          if (file) handleDelete(file)
        }
        break
    }
  }, [recentFiles, selectedFileId, handleFileSelect, handleDelete])

  // Focus rename input when entering rename mode
  useEffect(() => {
    if (isRenaming && renameInputRef.current) {
      renameInputRef.current.focus()
      renameInputRef.current.select()
    }
  }, [isRenaming])

  // Loading state
  if (loading && recentFiles.length === 0) {
    return (
      <div className={cn("flex flex-col h-full bg-gray-900", className)}>
        <div className="flex items-center justify-center p-8">
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
          <span className="ml-2 text-sm text-gray-300">Loading recent files...</span>
        </div>
      </div>
    )
  }

  // Error state with actionable toast
  if (error && recentFiles.length === 0) {
    return (
      <div className={cn("flex flex-col h-full bg-gray-900", className)}>
        <div className="flex flex-col items-center justify-center p-8">
          <AlertCircle className="h-8 w-8 text-red-400 mb-2" />
          <span className="text-sm text-red-300 mb-4 text-center">{error}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setError(null)
              loadRecentFiles()
            }}
            className="text-blue-400 hover:text-blue-300"
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Try Again
          </Button>
        </div>
      </div>
    )
  }

  // Empty state with CTA
  if (recentFiles.length === 0) {
    return (
      <div className={cn("flex flex-col h-full bg-gray-900", className)}>
        <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700 bg-gray-800">
          <div className="flex items-center gap-2">
            <Folder className="h-4 w-4 text-blue-400" />
            <span className="text-sm font-medium text-white">Recent Files</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadRecentFiles}
            className="h-6 w-6 p-0 text-gray-400 hover:text-white"
            title="Refresh files"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-sm text-muted-foreground">
          <FileText className="h-8 w-8 mb-2 text-gray-600" />
          <span className="mb-4">No recent canvas files.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleNewFile}
            className="text-blue-400 border-blue-400 hover:bg-blue-400 hover:text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            Create new canvas
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div 
      className={cn("flex flex-col h-full bg-gray-900", className)}
      role="tree"
      aria-label="Recent canvas files"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {/* File Tree Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700 bg-gray-800">
        <div className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-blue-400" />
          <span className="text-sm font-medium text-white">Recent Files</span>
          <span className="text-xs text-gray-400">({recentFiles.length})</span>
        </div>
        
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleNewFile}
            className="h-6 w-6 p-0 text-gray-400 hover:text-white"
            title="New canvas file"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>

          {/* Edit: open selected file */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (selectedFileId) {
                const file = recentFiles.find(f => f.id === selectedFileId)
                if (file) handleFileSelect(file, true)
              }
            }}
            disabled={!selectedFileId}
            className="h-6 w-6 p-0 text-gray-400 hover:text-white disabled:opacity-40"
            title={selectedFileId ? "Open selected file" : "Select a file to open"}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>

          {/* Rename: F2 trigger */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (selectedFileId) {
                const file = recentFiles.find(f => f.id === selectedFileId)
                if (file) {
                  setIsRenaming(file.id)
                  setRenameValue(file.title)
                }
              }
            }}
            disabled={!selectedFileId}
            className="h-6 w-6 p-0 text-gray-400 hover:text-white disabled:opacity-40"
            title={selectedFileId ? "Rename selected file (F2)" : "Select a file to rename"}
          >
            <span className="text-xs">Aa</span>
          </Button>

          {/* Delete: only if API supports it */}
          {typeof window.api.canvas.delete === 'function' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (selectedFileId) {
                  const file = recentFiles.find(f => f.id === selectedFileId)
                  if (file) handleDelete(file)
                }
              }}
              disabled={!selectedFileId}
              className="h-6 w-6 p-0 text-gray-400 hover:text-red-400 disabled:opacity-40"
              title={selectedFileId ? "Delete selected file (Delete)" : "Select a file to delete"}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={loadRecentFiles}
            className="h-6 w-6 p-0 text-gray-400 hover:text-white"
            title="Refresh recent files"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* File Tree Content with A11y */}
      <div className="flex-1 overflow-auto" ref={listRef}>
        <div className="p-2">
          {recentFiles.map((file) => (
            <FileTreeNode
              key={file.id}
              file={file}
              selected={selectedFileId === file.id}
              isRenaming={isRenaming === file.id}
              renameValue={renameValue}
              onRenameValueChange={setRenameValue}
              onSelect={(file) => handleFileSelect(file)}
              onOpen={(file) => handleFileSelect(file, true)}
              onRename={handleRename}
              onCancelRename={() => setIsRenaming(null)}
              renameInputRef={renameInputRef}
            />
          ))}
        </div>
      </div>

      {/* Footer with loading indicator */}
      <div className="px-3 py-1 border-t border-gray-700 bg-gray-850 text-xs text-gray-400">
        <div className="flex justify-between items-center">
          <span>{recentFiles.length} recent files</span>
          {loading && (
            <div className="flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Refreshing...</span>
            </div>
          )}
          {error && (
            <span className="text-red-400 cursor-pointer" onClick={() => setError(null)}>
              ⚠ Error
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// Individual file tree node component with A11y support
const FileTreeNode: React.FC<{
  file: RecentFile
  selected: boolean
  isRenaming: boolean
  renameValue: string
  onRenameValueChange: (value: string) => void
  onSelect: (file: RecentFile) => void
  onOpen: (file: RecentFile) => void
  onRename: (file: RecentFile, newTitle: string) => void
  onCancelRename: () => void
  renameInputRef: React.RefObject<HTMLInputElement>
}> = ({ 
  file, 
  selected, 
  isRenaming,
  renameValue,
  onRenameValueChange,
  onSelect, 
  onOpen, 
  onRename, 
  onCancelRename,
  renameInputRef
}) => {
  const handleClick = useCallback(() => {
    if (!isRenaming) {
      onSelect(file)
    }
  }, [file, onSelect, isRenaming])

  const handleDoubleClick = useCallback(() => {
    if (!isRenaming) {
      onOpen(file)
    }
  }, [file, onOpen, isRenaming])

  const handleRenameKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onRename(file, renameValue)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onCancelRename()
    }
  }, [file, renameValue, onRename, onCancelRename])

  const formatDate = useCallback((dateStr: string) => {
    try {
      const date = new Date(dateStr)
      const now = new Date()
      const diffMs = now.getTime() - date.getTime()
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
      
      if (diffDays === 0) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      } else if (diffDays === 1) {
        return 'Yesterday'
      } else if (diffDays < 7) {
        return `${diffDays} days ago`
      } else {
        return date.toLocaleDateString()
      }
    } catch {
      return 'Unknown'
    }
  }, [])

  const formatFileSize = useCallback((bytes?: number) => {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }, [])

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-2 py-1.5 rounded text-sm transition-colors group",
        "hover:bg-gray-800 focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-opacity-50",
        selected && "bg-blue-600/20 text-blue-300 ring-2 ring-blue-500 ring-opacity-30",
        !selected && "text-gray-300"
      )}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      role="treeitem"
      aria-selected={selected}
      aria-label={`${file.title}, modified ${formatDate(file.updatedAt)}`}
      tabIndex={selected ? 0 : -1}
    >
      <FileText className="h-4 w-4 text-gray-400 flex-shrink-0" />
      
      {isRenaming ? (
        <input
          ref={renameInputRef}
          type="text"
          value={renameValue}
          onChange={(e) => onRenameValueChange(e.target.value)}
          onKeyDown={handleRenameKeyDown}
          onBlur={() => onRename(file, renameValue)}
          className="flex-1 bg-gray-700 text-white px-2 py-1 rounded border border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Rename file"
        />
      ) : (
        <span className="flex-1 truncate" title={file.title}>
          {file.title}
        </span>
      )}
      
      <div className="flex items-center gap-2 text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
        {file.size && (
          <span>{formatFileSize(file.size)}</span>
        )}
        <span>{formatDate(file.updatedAt)}</span>
      </div>
      
      {file.language && (
        <span className="text-xs text-blue-400 opacity-75">
          {file.language}
        </span>
      )}
    </div>
  )
}

export default EnhancedFileTree
