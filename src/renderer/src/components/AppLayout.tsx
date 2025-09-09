import React, { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Folder } from 'lucide-react'
import { Settings, Zap } from 'lucide-react'
import { motion } from 'framer-motion'
import { UnifiedCanvasPanel } from '@/components/canvas'

// Components
import ChatInterface from '@/components/ChatInterface'
import EnhancedFileTree from '@/components/canvas/EnhancedFileTree'
import { useCanvasStore } from '@/stores/canvasStore'

export default function AppLayout() {
  // Use centralized canvas UI store for open/close and tree state
  const { open: isCanvasOpen, isTreeOpen, openCanvas, closeCanvas, toggleTree } = useCanvasStore()

  // Adjustable widths
  const [treeWidth, setTreeWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('canvas-tree-width') || '256');
    return Number.isFinite(v) ? Math.min(480, Math.max(180, v)) : 256
  })
  const [editorWidth, setEditorWidth] = useState<number>(() => {
    const v = Number(localStorage.getItem('canvas-editor-width') || '520');
    return Number.isFinite(v) ? Math.min(1000, Math.max(360, v)) : 520
  })
  useEffect(() => { try { localStorage.setItem('canvas-tree-width', String(treeWidth)) } catch {} }, [treeWidth])
  useEffect(() => { try { localStorage.setItem('canvas-editor-width', String(editorWidth)) } catch {} }, [editorWidth])

  // Keyboard + custom events (stable handlers)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        try { useCanvasStore.getState().toggleTree() } catch {}
      }
    }
    const onToggleTree = () => { try { useCanvasStore.getState().toggleTree() } catch {} }
    const onOpenCanvas = () => {
      try {
        useCanvasStore.getState().openCanvas()
        localStorage.removeItem('canvas-pending-count')
        window.dispatchEvent(new CustomEvent('canvas:pendingWrites', { detail: { count: 0 } }))
      } catch {}
    }
    const onCloseCanvas = () => { try { useCanvasStore.getState().closeCanvas() } catch {} }
    const onToggleCanvas = () => {
      try {
        const st = useCanvasStore.getState()
        st.open ? st.closeCanvas() : st.openCanvas()
      } catch {}
    }
    const onOpenWithPath = () => onOpenCanvas()
    
    window.addEventListener('keydown', onKey)
    window.addEventListener('canvas:toggleTree', onToggleTree as any)
    window.addEventListener('canvas:open', onOpenCanvas as any)
    window.addEventListener('canvas:close', onCloseCanvas as any)
    window.addEventListener('canvas:toggle', onToggleCanvas as any)
    window.addEventListener('canvas:openWithPath', onOpenWithPath as any)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('canvas:toggleTree', onToggleTree as any)
      window.removeEventListener('canvas:open', onOpenCanvas as any)
      window.removeEventListener('canvas:close', onCloseCanvas as any)
      window.removeEventListener('canvas:toggle', onToggleCanvas as any)
      window.removeEventListener('canvas:openWithPath', onOpenWithPath as any)
    }
  }, [])

  // Define grid columns to include resizer tracks so items don't wrap
  const gridCols = (() => {
    const cols: string[] = []
    if (isTreeOpen) {
      cols.push(`${treeWidth}px`) // tree
      cols.push('6px')            // tree resizer
    }
    cols.push('minmax(0, 1fr)')  // chat
    if (isCanvasOpen) {
      cols.push(`${editorWidth}px`) // editor
      cols.push('6px')              // editor resizer
    }
    return cols.join(' ')
  })()

  // Resizers
  const [dragging, setDragging] = useState<null | 'tree' | 'editor'>(null)
  const onMouseMove = useCallback((e: MouseEvent) => {
    if (dragging === 'tree') {
      setTreeWidth(Math.min(480, Math.max(180, e.clientX)))
    } else if (dragging === 'editor') {
      const vw = window.innerWidth
      const newWidth = vw - e.clientX
      setEditorWidth(Math.min(1000, Math.max(360, newWidth)))
    }
  }, [dragging])
  const onMouseUp = useCallback(() => setDragging(null), [])
  useEffect(() => {
    if (!dragging) return
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [dragging, onMouseMove, onMouseUp])

  return (
    <div className="grid h-screen w-screen app-shell overflow-hidden relative" style={{ gridTemplateColumns: gridCols }} data-testid="app-ready">
      {/* File Tree - LEFT (closed by default) */}
      {isTreeOpen && (
        <div className="min-w-0 border-r border-white/10 bg-neutral-900" data-testid="file-tree-panel">
          <EnhancedFileTree />
        </div>
      )}
      {isTreeOpen && (
        <div className="col-resizer" onMouseDown={() => setDragging('tree')} title="Resize files" />
      )}

      {/* Chat Interface - CENTER */}
      <div className="min-w-0 overflow-hidden" data-testid="chat-panel">
        <ChatInterface />
      </div>

      {/* Editor Panel - RIGHT */}
      {isCanvasOpen && (
        <>
          <div className="border-l border-white/10 p-3">
            <UnifiedCanvasPanel />
          </div>
          <div className="col-resizer" onMouseDown={() => setDragging('editor')} title="Resize editor" />
        </>
      )}

      {/* Hover-only file tree toggle at left edge */}
      <div className="edge-toggle-zone" onClick={() => toggleTree()} title={isTreeOpen ? 'Hide files' : 'Show files'}>
        <div className="edge-toggle-btn" />
      </div>
    </div>
  )
}
