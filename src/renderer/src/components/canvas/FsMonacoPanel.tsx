import React, { useEffect, useRef, useState, useCallback } from 'react'
import * as monaco from 'monaco-editor'
import { useCanvasStore } from '@/stores/useCanvasStore'
import { Button } from '@/components/ui/button'

export default function FsMonacoPanel(): JSX.Element {
  const { read, write } = useCanvasStore()
  const [path, setPath] = useState<string | null>(null)
  const [content, setContent] = useState<string>('')
  const [dirty, setDirty] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Load on selection
  useEffect(() => {
    const onSelect = async (e: any) => {
      const p = e?.detail?.path as string | undefined
      if (!p) return
      setPath(p)
      try { (window as any).__canvasActivePath = p } catch {}
      try {
        const c = await read(p)
        setContent(c)
        setDirty(false)
        if (editorRef.current) editorRef.current.setValue(c)
      } catch {}
    }
    window.addEventListener('canvas:fileSelected', onSelect as any)
    window.addEventListener('canvas:openWithPath', onSelect as any)
    return () => {
      window.removeEventListener('canvas:fileSelected', onSelect as any)
      window.removeEventListener('canvas:openWithPath', onSelect as any)
    }
  }, [read])

  // Live updates from model streaming
  useEffect(() => {
    const onUpdate = (e: any) => {
      const p = e?.detail?.path as string | undefined
      const c = e?.detail?.content as string | undefined
      if (!p || typeof c !== 'string') return
      // Only accept updates for the currently open path
      if (path && p !== path) return
      if (!path) return
      setContent(c)
      const ed = editorRef.current
      if (ed && ed.getValue() !== c) {
        const model = ed.getModel()
        if (model) model.setValue(c)
      }
    }
    window.addEventListener('canvas:updateContent', onUpdate as any)
    return () => window.removeEventListener('canvas:updateContent', onUpdate as any)
  }, [path])

  // Mount editor
  useEffect(() => {
    if (!containerRef.current) return
    const editor = monaco.editor.create(containerRef.current, {
      value: content,
      language: guessLang(path || ''),
      theme: 'vs-dark',
      automaticLayout: true,
      wordWrap: 'on',
      minimap: { enabled: false },
      lineNumbers: 'on',
      fontSize: 14,
      scrollBeyondLastLine: false
    })
    editor.onDidChangeModelContent(() => {
      setDirty(true)
    })

    // Save shortcut
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, async () => {
      if (!path) return
      try {
        setSaving(true)
        const value = editor.getValue()
        await write(path, value)
        setDirty(false)
      } finally {
        setSaving(false)
      }
    })

    editorRef.current = editor
    return () => {
      editor.dispose()
      editorRef.current = null
    }
  }, [])

  // Update model when path/content changes
  useEffect(() => {
    const ed = editorRef.current
    if (!ed) return
    const model = ed.getModel()
    if (model) {
      const lang = guessLang(path || '')
      monaco.editor.setModelLanguage(model, lang)
      if (content !== model.getValue()) model.setValue(content)
    }
  }, [path, content])

  const label = path ? `${path}${dirty ? ' •' : ''}` : 'Select a file from the tree'

  return (
    <div className="canvas-shell">
      <div className="canvas-header">
        <span className="canvas-title">{label}</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => insertMarkers(editorRef.current, path)}
            disabled={!path}
            title="Wrap selection with Canvas markers"
          >
            Markers
          </Button>
          {saving && <span className="canvas-saving">Saving…</span>}
        </div>
      </div>
      <div ref={containerRef} className="canvas-editor" />
    </div>
  )
}

function guessLang(p: string): string {
  const ext = p.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'ts': return 'typescript'
    case 'tsx': return 'typescript'
    case 'js': return 'javascript'
    case 'jsx': return 'javascript'
    case 'json': return 'json'
    case 'md': return 'markdown'
    case 'py': return 'python'
    default: return 'plaintext'
  }
}

function insertMarkers(ed: monaco.editor.IStandaloneCodeEditor | null, path: string | null) {
  if (!ed) return
  const sel = ed.getSelection()
  if (!sel) return
  const model = ed.getModel()
  if (!model) return
  const text = model.getValueInRange(sel)
  const lang = guessLang(path || '')

  let startMarker = ''
  let endMarker = ''
  if (lang === 'html' || lang === 'md') {
    startMarker = '<!-- canvas:start:main -->\n'
    endMarker = '\n<!-- canvas:end:main -->'
  } else if (lang === 'js' || lang === 'ts' || lang === 'jsx' || lang === 'tsx') {
    startMarker = '// canvas:start(main)\n'
    endMarker = '\n// canvas:end(main)'
  } else {
    startMarker = '/* canvas:start(main) */\n'
    endMarker = '\n/* canvas:end(main) */'
  }
  const wrapped = `${startMarker}${text}${endMarker}`
  ed.executeEdits('canvas-markers', [
    { range: sel, text: wrapped, forceMoveMarkers: true }
  ])
}
