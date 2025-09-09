import { BrowserWindow, ipcMain } from 'electron'
import { promises as fsp, watch as fsWatch } from 'fs'
import path from 'path'
import os from 'os'

type ResultEnvelope<T> = { success: true; data: T } | { success: false; error: string }

export type CanvasFileMeta = {
  path: string
  size: number
  mtime: number
  language?: string
}

const MAX_SIZE_BYTES = 2 * 1024 * 1024 // 2 MiB

function languageFromExt(p: string): string | undefined {
  const ext = path.extname(p).slice(1).toLowerCase()
  if (!ext) return undefined
  return ext
}

function getExtensionFromLanguage(language: string): string {
  const langMap: Record<string, string> = {
    'typescript': 'ts',
    'javascript': 'js',
    'python': 'py',
    'java': 'java',
    'cpp': 'cpp',
    'c': 'c',
    'csharp': 'cs',
    'php': 'php',
    'ruby': 'rb',
    'go': 'go',
    'rust': 'rs',
    'swift': 'swift',
    'kotlin': 'kt',
    'scala': 'scala',
    'r': 'r',
    'matlab': 'm',
    'shell': 'sh',
    'bash': 'sh',
    'powershell': 'ps1',
    'sql': 'sql',
    'html': 'html',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'xml': 'xml',
    'json': 'json',
    'yaml': 'yaml',
    'toml': 'toml',
    'ini': 'ini',
    'dockerfile': 'dockerfile',
    'markdown': 'md',
    'latex': 'tex',
    'plaintext': 'txt'
  }
  
  return langMap[language.toLowerCase()] || 'txt'
}

// Resolve the workspace root: ~/Documents/PuffinAI/canvas
function getWorkspaceRoot(): string {
  const home = os.homedir()
  return path.resolve(home, 'Documents', 'PuffinAI', 'canvas')
}

function ensureRelativeSafe(rel: string): string {
  if (!rel || path.isAbsolute(rel)) throw new Error('Absolute paths not allowed')
  if (rel.includes('..')) throw new Error('Parent segments not allowed')
  const root = getWorkspaceRoot()
  const full = path.resolve(root, rel)
  if (!full.startsWith(root)) throw new Error('Path escapes workspace root')
  return full
}

async function listAllFiles(dir: string, root: string): Promise<CanvasFileMeta[]> {
  const out: CanvasFileMeta[] = []
  const stack: string[] = [dir]
  while (stack.length) {
    const current = stack.pop()!
    const entries = await fsp.readdir(current, { withFileTypes: true }).catch(async (e) => {
      if ((e as any)?.code === 'ENOENT') return []
      throw e
    })
    for (const ent of entries) {
      // Skip dotfiles and dot-directories
      if (ent.name.startsWith('.')) continue
      const full = path.join(current, ent.name)
      if (ent.isDirectory()) {
        stack.push(full)
      } else if (ent.isFile()) {
        const st = await fsp.stat(full)
        const rel = path.relative(root, full).split(path.sep).join('/')
        out.push({ path: rel, size: st.size, mtime: st.mtimeMs, language: languageFromExt(full) })
      }
    }
  }
  // Sort by path for stability
  out.sort((a, b) => a.path.localeCompare(b.path))
  return out
}

let watcherStarted = false
let watcherRef: ReturnType<typeof fsWatch> | null = null
let debounceTimer: NodeJS.Timeout | null = null
let lastEvent: { eventType: string; filename: string; timestamp: number } | null = null
let handlersRegistered = false

function startWatcher(broadcast: (evt: { eventType: string; filename: string; timestamp: number }) => void) {
  if (watcherStarted) return
  const root = getWorkspaceRoot()
  // Best-effort create root
  fsp.mkdir(root, { recursive: true }).catch(() => {})

  try {
    const watcher = fsWatch(root, { recursive: process.platform !== 'linux' } as any, (eventType: string, filename: string | Buffer) => {
      if (!filename) return
      const fn = typeof filename === 'string' ? filename : filename.toString()
      const rel = fn.split(path.sep).join('/')
      // 150ms debounce to prevent storms
      lastEvent = { eventType, filename: rel, timestamp: Date.now() }
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        if (lastEvent) broadcast(lastEvent)
        lastEvent = null
      }, 150)
    })
    // If watch returns a promise-like, ignore; node returns FSWatcher
    if (watcher && typeof watcher.on === 'function') {
      watcherStarted = true
      watcherRef = watcher as any
      
      // Add error handling to watcher
      watcher.on('error', (error: any) => {
        console.error('[Canvas] File watcher error:', error)
        // Attempt to restart watcher after brief delay
        setTimeout(() => {
          try {
            if (!watcherStarted) {
              console.log('[Canvas] Attempting to restart file watcher...')
              startWatcher(broadcast)
            }
          } catch (restartError) {
            console.error('[Canvas] Failed to restart file watcher:', restartError)
          }
        }, 5000) // 5 second delay before restart attempt
      })
      
      console.log(`[Canvas] File watcher started for: ${root}`)
    }
  } catch (error: any) {
    // Enhanced error handling with specific error reporting
    console.error('[Canvas] Failed to start file watcher:', {
      error: error.message,
      code: error.code,
      path: root,
      platform: process.platform
    })
    
    // Set fallback polling mechanism if available
    if (typeof setInterval !== 'undefined') {
      console.log('[Canvas] Falling back to polling mechanism')
      // Simple polling fallback (not as efficient, but provides basic functionality)
      const pollInterval = setInterval(async () => {
        try {
          // This is a basic fallback - in production you'd want more sophisticated polling
          broadcast({ 
            eventType: 'poll', 
            filename: '', 
            timestamp: Date.now() 
          })
        } catch (pollError) {
          console.error('[Canvas] Polling error:', pollError)
        }
      }, 10000) // Poll every 10 seconds
      
      // Store interval for cleanup
      watcherRef = { close: () => clearInterval(pollInterval) } as any
    }
  }
}

export function registerCanvasWorkspaceHandlers(getWindow?: () => BrowserWindow | null) {
  if (handlersRegistered) return
  const root = getWorkspaceRoot()

  // Ensure root exists
  fsp.mkdir(root, { recursive: true }).catch(() => {})

  const sendUpdated = (payload: { eventType: string; filename: string; timestamp: number }) => {
    const wins = BrowserWindow.getAllWindows()
    for (const w of wins) w.webContents.send('canvas:updated', payload)
  }

  startWatcher(sendUpdated)

  ipcMain.handle('canvas:list', async (): Promise<ResultEnvelope<CanvasFileMeta[]>> => {
    try {
      const files = await listAllFiles(root, root)
      return { success: true, data: files }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to list files' }
    }
  })

  ipcMain.handle('canvas:read', async (_e, relPath: string): Promise<ResultEnvelope<{ content: string; language?: string }>> => {
    try {
      const full = ensureRelativeSafe(relPath)
      const st = await fsp.stat(full)
      if (st.size > MAX_SIZE_BYTES) {
        return { success: false, error: 'File too large (max 2 MiB)' }
      }
      const buf = await fsp.readFile(full)
      // Track recent files
      addToRecent(relPath)
      
      return { success: true, data: { content: buf.toString('utf8'), language: languageFromExt(full) } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to read file' }
    }
  })

  ipcMain.handle('canvas:write', async (_e, relPath: string, content: string): Promise<ResultEnvelope<{ written: true }>> => {
    try {
      if (typeof content !== 'string') return { success: false, error: 'Content must be string' }
      const bytes = Buffer.byteLength(content, 'utf8')
      if (bytes > MAX_SIZE_BYTES) return { success: false, error: 'Content too large (max 2 MiB)' }
      const full = ensureRelativeSafe(relPath)
      await fsp.mkdir(path.dirname(full), { recursive: true })
      // If file exists and content unchanged, skip write to reduce noise
      try {
        const prev = await fsp.readFile(full, 'utf8')
        if (prev === content) {
          return { success: true, data: { written: true } }
        }
      } catch {}
      // Atomic write: write to temp then rename
      const tmp = full + ".tmp-" + Math.random().toString(36).slice(2)
      await fsp.writeFile(tmp, content, 'utf8')
      await fsp.rename(tmp, full)
      sendUpdated({ eventType: 'change', filename: relPath, timestamp: Date.now() })
      return { success: true, data: { written: true } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to write file' }
    }
  })

  // Write with versioning when destination exists with different content
  ipcMain.handle('canvas:writeVersioned', async (_e, relPath: string, content: string): Promise<ResultEnvelope<{ path: string }>> => {
    try {
      if (typeof content !== 'string') return { success: false, error: 'Content must be string' }
      const bytes = Buffer.byteLength(content, 'utf8')
      if (bytes > MAX_SIZE_BYTES) return { success: false, error: 'Content too large (max 2 MiB)' }
      const full = ensureRelativeSafe(relPath)
      await fsp.mkdir(path.dirname(full), { recursive: true })

      let finalFull = full
      let finalRel = relPath
      try {
        const prev = await fsp.readFile(full, 'utf8')
        if (prev === content) {
          return { success: true, data: { path: relPath } }
        }
        // Need a new version path
        const { name, ext, dir } = path.parse(full)
        let n = 1
        while (true) {
          const candidateName = `${name} (${n})${ext}`
          const candidateFull = path.join(dir, candidateName)
          try {
            await fsp.access(candidateFull)
            n++
          } catch {
            finalFull = candidateFull
            finalRel = path.relative(getWorkspaceRoot(), finalFull).split(path.sep).join('/')
            break
          }
        }
      } catch {
        // File did not exist; fall through
      }

      const tmp = finalFull + ".tmp-" + Math.random().toString(36).slice(2)
      await fsp.writeFile(tmp, content, 'utf8')
      await fsp.rename(tmp, finalFull)
      sendUpdated({ eventType: 'change', filename: finalRel, timestamp: Date.now() })
      return { success: true, data: { path: finalRel } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to write (versioned)' }
    }
  })

  // Create directory (recursive, relative to workspace)
  ipcMain.handle('canvas:mkdir', async (_e, relDir: string): Promise<ResultEnvelope<{ created: true }>> => {
    try {
      const full = ensureRelativeSafe(relDir)
      await fsp.mkdir(full, { recursive: true })
      // Normalize notification filename to relative path
      const rel = relDir.split(path.sep).join('/')
      sendUpdated({ eventType: 'rename', filename: rel, timestamp: Date.now() })
      return { success: true, data: { created: true } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to create directory' }
    }
  })

  ipcMain.handle('canvas:delete', async (_e, relPath: string): Promise<ResultEnvelope<{ deleted: true }>> => {
    try {
      const full = ensureRelativeSafe(relPath)
      await fsp.unlink(full)
      sendUpdated({ eventType: 'rename', filename: relPath, timestamp: Date.now() })
      return { success: true, data: { deleted: true } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to delete file' }
    }
  })

  // Rename without overwrite
  ipcMain.handle('canvas:rename', async (_e, payload: { oldPath: string; newPath: string }): Promise<ResultEnvelope<{ renamed: true }>> => {
    try {
      const { oldPath, newPath } = payload || ({} as any)
      if (typeof oldPath !== 'string' || typeof newPath !== 'string') return { success: false, error: 'Invalid payload' }
      const src = ensureRelativeSafe(oldPath)
      const dst = ensureRelativeSafe(newPath)
      // Disallow overwrite
      try {
        await fsp.access(dst)
        return { success: false, error: 'Destination exists' }
      } catch {}
      try {
        await fsp.rename(src, dst)
      } catch (err: any) {
        if (err?.code === 'EXDEV') {
          await copyFileAtomic(src, dst)
          await fsp.unlink(src)
        } else {
          throw err
        }
      }
      sendUpdated({ eventType: 'rename', filename: newPath, timestamp: Date.now() })
      return { success: true, data: { renamed: true } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to rename' }
    }
  })

  // Move multiple paths into a new directory under root
  ipcMain.handle('canvas:move', async (_e, payload: { paths: string[]; newDir: string }): Promise<ResultEnvelope<{ moved: true }>> => {
    try {
      const { paths, newDir } = payload || ({} as any)
      if (!Array.isArray(paths) || typeof newDir !== 'string') return { success: false, error: 'Invalid payload' }
      const dstDir = ensureRelativeSafe(newDir)
      await fsp.mkdir(dstDir, { recursive: true })
      for (const rel of paths) {
        const src = ensureRelativeSafe(rel)
        const base = path.basename(src)
        const dst = path.join(dstDir, base)
        // Block overwrite
        try { await fsp.access(dst); return { success: false, error: `Destination exists: ${path.relative(getWorkspaceRoot(), dst)}` } } catch {}
        try {
          await fsp.rename(src, dst)
        } catch (err: any) {
          if (err?.code === 'EXDEV') {
            await copyFileAtomic(src, dst)
            await fsp.unlink(src)
          } else {
            throw err
          }
        }
      }
      sendUpdated({ eventType: 'rename', filename: newDir, timestamp: Date.now() })
      return { success: true, data: { moved: true } }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to move' }
    }
  })

  // Apply AI suggestion to canvas with optional preview mode
  ipcMain.handle('canvas:applySuggestion', async (_e, payload: { 
    suggestionId: string
    content: string
    language: string
    targetPath?: string
    preview?: boolean
  }): Promise<ResultEnvelope<{ applied: true; path: string }>> => {
    try {
      const { suggestionId, content, language, targetPath, preview = false } = payload || ({} as any)
      
      if (typeof suggestionId !== 'string' || typeof content !== 'string') {
        return { success: false, error: 'Invalid payload: suggestionId and content required' }
      }
      
      const bytes = Buffer.byteLength(content, 'utf8')
      if (bytes > MAX_SIZE_BYTES) {
        return { success: false, error: 'Content too large (max 2 MiB)' }
      }
      
      // Determine target path
      let finalPath: string
      if (targetPath) {
        finalPath = targetPath
      } else {
        // Generate path based on language and suggestion ID
        const ext = getExtensionFromLanguage(language)
        const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
        finalPath = `ai-suggestions/suggestion-${timestamp}.${ext}`
      }
      
      // Write file directly with atomic operation
      try {
        const full = ensureRelativeSafe(finalPath)
        await fsp.mkdir(path.dirname(full), { recursive: true })
        
        // Atomic write
        const tmp = full + ".tmp-" + Math.random().toString(36).slice(2)
        await fsp.writeFile(tmp, content, 'utf8')
        await fsp.rename(tmp, full)
        
        sendUpdated({ eventType: 'change', filename: finalPath, timestamp: Date.now() })
        addToRecent(finalPath)
      } catch (writeError: any) {
        return { success: false, error: writeError?.message || 'Failed to write suggestion to canvas' }
      }
      
      // Log the application for audit trail
      console.log(`[Canvas] AI suggestion ${suggestionId} applied to ${finalPath} (preview: ${preview})`)
      
      // Broadcast suggestion applied event
      const wins = BrowserWindow.getAllWindows()
      for (const w of wins) {
        w.webContents.send('canvas:suggestionApplied', { 
          suggestionId, 
          path: finalPath, 
          preview,
          timestamp: Date.now()
        })
      }
      
      return { success: true, data: { applied: true, path: finalPath } }
    } catch (e: any) {
      console.error('[Canvas] Error applying AI suggestion:', e)
      return { success: false, error: e?.message || 'Failed to apply suggestion' }
    }
  })

  // Recent files tracking - stores last accessed files with metadata
  let recentFiles: Array<{ path: string; timestamp: number; title?: string }> = []
  const MAX_RECENT = 10

  function addToRecent(filePath: string, title?: string): void {
    const existing = recentFiles.findIndex(f => f.path === filePath)
    if (existing >= 0) {
      recentFiles.splice(existing, 1)
    }
    recentFiles.unshift({ path: filePath, timestamp: Date.now(), title })
    if (recentFiles.length > MAX_RECENT) {
      recentFiles = recentFiles.slice(0, MAX_RECENT)
    }
  }

  // Canvas:listRecent - Get recently accessed files
  ipcMain.handle('canvas:listRecent', async (): Promise<ResultEnvelope<Array<{ path: string; timestamp: number; title?: string; exists: boolean }>>> => {
    try {
      const results = await Promise.all(
        recentFiles.map(async (item) => {
          try {
            const full = ensureRelativeSafe(item.path)
            await fsp.access(full)
            return { ...item, exists: true }
          } catch {
            return { ...item, exists: false }
          }
        })
      )
      return { success: true, data: results }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to list recent files' }
    }
  })

  // Canvas:export - Export workspace/files to .canvas.json format  
  ipcMain.handle('canvas:export', async (_e, payload: { 
    files?: string[]; 
    format?: 'canvas' | 'markdown'; 
    metadata?: Record<string, any> 
  }): Promise<ResultEnvelope<{ content: string; filename: string }>> => {
    try {
      const { files, format = 'canvas', metadata = {} } = payload || {}
      
      if (format === 'canvas') {
        // Export as .canvas.json with versioned schema
        const canvasDoc = {
          version: '1.0.0',
          type: 'canvas-document',
          metadata: {
            title: metadata.title || 'Canvas Export',
            description: metadata.description || '',
            createdAt: new Date().toISOString(),
            generator: 'Puffin Canvas System',
            ...metadata
          },
          files: [] as Array<{ path: string; content: string; language?: string; metadata?: any }>
        }

        // Get files to export (all if none specified)
        const targetFiles = files || (await listAllFiles(getWorkspaceRoot(), getWorkspaceRoot())).map(f => f.path)
        
        for (const relPath of targetFiles) {
          try {
            const full = ensureRelativeSafe(relPath)
            const st = await fsp.stat(full)
            if (st.size > MAX_SIZE_BYTES) continue // Skip large files
            
            const content = await fsp.readFile(full, 'utf8')
            canvasDoc.files.push({
              path: relPath,
              content,
              language: languageFromExt(full),
              metadata: {
                size: st.size,
                lastModified: st.mtime.toISOString()
              }
            })
          } catch {
            // Skip files that can't be read
          }
        }

        const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
        return { 
          success: true, 
          data: { 
            content: JSON.stringify(canvasDoc, null, 2),
            filename: `canvas-export-${timestamp}.canvas.json`
          } 
        }
      } else {
        // Export as markdown
        let markdown = `# Canvas Export

Generated: ${new Date().toISOString()}

`
        
        const targetFiles = files || (await listAllFiles(getWorkspaceRoot(), getWorkspaceRoot())).map(f => f.path)
        
        for (const relPath of targetFiles) {
          try {
            const full = ensureRelativeSafe(relPath)
            const st = await fsp.stat(full)
            if (st.size > MAX_SIZE_BYTES) continue
            
            const content = await fsp.readFile(full, 'utf8')
            const language = languageFromExt(full) || 'text'
            
            markdown += `## ${relPath}

\`\`\`${language}
${content}
\`\`\`

`
          } catch {
            // Skip files that can't be read
          }
        }

        const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
        return { 
          success: true, 
          data: { 
            content: markdown,
            filename: `canvas-export-${timestamp}.md`
          } 
        }
      }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to export canvas' }
    }
  })

  // Canvas:import - Import from .canvas.json with schema migration
  ipcMain.handle('canvas:import', async (_e, payload: { 
    content: string; 
    overwrite?: boolean; 
    targetDir?: string 
  }): Promise<ResultEnvelope<{ importedFiles: string[]; warnings?: string[] }>> => {
    try {
      const { content, overwrite = false, targetDir = '' } = payload || {}
      
      if (typeof content !== 'string') {
        return { success: false, error: 'Content must be a string' }
      }

      let canvasDoc: any
      try {
        canvasDoc = JSON.parse(content)
      } catch {
        return { success: false, error: 'Invalid JSON format' }
      }

      // Schema validation and migration
      if (!canvasDoc.type || canvasDoc.type !== 'canvas-document') {
        return { success: false, error: 'Invalid canvas document format' }
      }

      // Handle version migration if needed
      if (canvasDoc.version !== '1.0.0') {
        // Future: implement migration logic for older versions
        console.warn(`[Canvas] Unknown canvas document version: ${canvasDoc.version}`)
      }

      if (!Array.isArray(canvasDoc.files)) {
        return { success: false, error: 'Canvas document must contain files array' }
      }

      const importedFiles: string[] = []
      const warnings: string[] = []
      const baseDir = targetDir ? ensureRelativeSafe(targetDir) : getWorkspaceRoot()

      // Create target directory if needed
      await fsp.mkdir(baseDir, { recursive: true })

      for (const fileData of canvasDoc.files) {
        try {
          if (!fileData.path || typeof fileData.content !== 'string') {
            warnings.push(`Skipped invalid file entry: ${fileData.path || 'unknown'}`)
            continue
          }

          const targetPath = path.join(baseDir, fileData.path)
          const relPath = path.relative(getWorkspaceRoot(), targetPath)
          
          // Security: ensure we stay within workspace
          if (targetPath.indexOf(getWorkspaceRoot()) !== 0) {
            warnings.push(`Skipped file outside workspace: ${fileData.path}`)
            continue
          }

          // Check if file exists and handle overwrite
          try {
            await fsp.access(targetPath)
            if (!overwrite) {
              // Generate versioned filename to avoid overwriting
              const { name, ext, dir } = path.parse(targetPath)
              let n = 1
              let versionedPath = targetPath
              while (true) {
                try {
                  await fsp.access(versionedPath)
                  const candidateName = `${name} (${n})${ext}`
                  versionedPath = path.join(dir, candidateName)
                  n++
                } catch {
                  break
                }
              }
              
              // Write to versioned path
              await fsp.mkdir(path.dirname(versionedPath), { recursive: true })
              const tmp = versionedPath + ".tmp-" + Math.random().toString(36).slice(2)
              await fsp.writeFile(tmp, fileData.content, 'utf8')
              await fsp.rename(tmp, versionedPath)
              
              const versionedRelPath = path.relative(getWorkspaceRoot(), versionedPath)
              importedFiles.push(versionedRelPath)
              addToRecent(versionedRelPath, fileData.metadata?.title)
              sendUpdated({ eventType: 'change', filename: versionedRelPath, timestamp: Date.now() })
              continue
            }
          } catch {
            // File doesn't exist, safe to create
          }

          // Create directory structure
          await fsp.mkdir(path.dirname(targetPath), { recursive: true })

          // Atomic write
          const tmp = targetPath + ".tmp-" + Math.random().toString(36).slice(2)
          await fsp.writeFile(tmp, fileData.content, 'utf8')
          await fsp.rename(tmp, targetPath)

          importedFiles.push(relPath)
          addToRecent(relPath, fileData.metadata?.title)
          sendUpdated({ eventType: 'change', filename: relPath, timestamp: Date.now() })

        } catch (e: any) {
          warnings.push(`Failed to import ${fileData.path}: ${e.message}`)
        }
      }

      return { 
        success: true, 
        data: { 
          importedFiles,
          warnings: warnings.length > 0 ? warnings : undefined
        } 
      }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to import canvas document' }
    }
  })

  // ===== PHASE 4A - CANVAS DOCUMENT IPC HANDLERS =====

  // Standard envelope wrapper with traceId
  function createEnvelope<T>(data: T, traceId?: string): { 
    type: 'success' | 'error'
    code: number
    message: string
    data?: T
    traceId?: string 
  } {
    return {
      type: 'success',
      code: 200,
      message: 'OK',
      data,
      traceId
    }
  }

  function createErrorEnvelope(error: string, code: number = 400, traceId?: string): {
    type: 'success' | 'error'
    code: number
    message: string
    data?: undefined
    traceId?: string
  } {
    return {
      type: 'error',
      code,
      message: error,
      traceId
    }
  }

  // Canvas Document: Open
  ipcMain.handle('canvas:open', async (_e, payload: any, traceId?: string) => {
    try {
      // Load schemas dynamically
      const { IpcCanvasDocSchemas, CanvasDocV1Schema } = await import('../../preload/canvasSchemas')
      
      // Validate payload with Zod
      const validPayload = IpcCanvasDocSchemas.OPEN_DOC.parse(payload || {})
      
      if (validPayload.docId) {
        // Open existing document
        const { promises: fsp } = await import('fs')
        const path = await import('path')
        const { app } = await import('electron')
        
        const docsDir = path.join(app.getPath('userData'), 'canvas', 'docs')
        const docPath = path.join(docsDir, `${validPayload.docId}.canvas.json`)
        
        try {
          const content = await fsp.readFile(docPath, 'utf8')
          const doc = JSON.parse(content)
          
          // Validate document schema
          const validDoc = CanvasDocV1Schema.parse(doc)
          
          return createEnvelope(validDoc, traceId)
        } catch (error: any) {
          if (error.code === 'ENOENT') {
            return createErrorEnvelope(`Document not found: ${validPayload.docId}`, 404, traceId)
          }
          throw error
        }
      } else {
        // Create new document
        const newDoc = {
          version: 1 as const,
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: 'Untitled Document',
          blocks: [],
          assets: [],
          updatedAt: Date.now(),
          metadata: {
            createdAt: Date.now()
          }
        }
        
        return createEnvelope(newDoc, traceId)
      }
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return createErrorEnvelope(`Validation error: ${error.message}`, 400, traceId)
      }
      return createErrorEnvelope(error.message || 'Failed to open document', 500, traceId)
    }
  })

  // Canvas Document: Save
  ipcMain.handle('canvas:save', async (_e, payload: any, traceId?: string) => {
    try {
      // Load schemas dynamically
      const { IpcCanvasDocSchemas } = await import('../../preload/canvasSchemas')
      const canvasWorkspace = await import('../canvasWorkspace')
      
      // Validate payload with Zod
      const validPayload = IpcCanvasDocSchemas.SAVE_DOC.parse(payload)
      
      const result = await canvasWorkspace.default.saveAtomic(validPayload.doc)
      
      if (result.success) {
        return createEnvelope({ saved: true, path: result.path }, traceId)
      } else {
        return createErrorEnvelope(result.error || 'Failed to save document', 500, traceId)
      }
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return createErrorEnvelope(`Validation error: ${error.message}`, 400, traceId)
      }
      return createErrorEnvelope(error.message || 'Failed to save document', 500, traceId)
    }
  })

  // Canvas Document: Save As
  ipcMain.handle('canvas:saveAs', async (_e, payload: any, traceId?: string) => {
    try {
      // Load schemas dynamically
      const { IpcCanvasDocSchemas } = await import('../../preload/canvasSchemas')
      const canvasWorkspace = await import('../canvasWorkspace')
      
      // Validate payload with Zod
      const validPayload = IpcCanvasDocSchemas.SAVE_AS_DOC.parse(payload)
      
      // Create new document with new ID and optional title
      const newDoc = {
        ...validPayload.doc,
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: validPayload.title || validPayload.doc.title,
        updatedAt: Date.now(),
        metadata: {
          ...validPayload.doc.metadata,
          originalId: validPayload.doc.id,
          savedAsAt: Date.now()
        }
      }
      
      const result = await canvasWorkspace.default.saveAtomic(newDoc)
      
      if (result.success) {
        return createEnvelope({ 
          saved: true, 
          docId: newDoc.id, 
          path: result.path 
        }, traceId)
      } else {
        return createErrorEnvelope(result.error || 'Failed to save document as new', 500, traceId)
      }
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return createErrorEnvelope(`Validation error: ${error.message}`, 400, traceId)
      }
      return createErrorEnvelope(error.message || 'Failed to save document as new', 500, traceId)
    }
  })

  // Canvas Document: List Recent (reuse existing method from workspace)
  ipcMain.handle('canvas:listRecentDocs', async (_e, _payload: any, traceId?: string) => {
    try {
      const canvasWorkspace = await import('../canvasWorkspace')
      const recent = await canvasWorkspace.default.listRecent()
      return createEnvelope(recent, traceId)
    } catch (error: any) {
      return createErrorEnvelope(error.message || 'Failed to list recent documents', 500, traceId)
    }
  })

  // Canvas Document: Export
  ipcMain.handle('canvas:exportDoc', async (_e, payload: any, traceId?: string) => {
    try {
      // Load schemas dynamically
      const { IpcCanvasDocSchemas } = await import('../../preload/canvasSchemas')
      const canvasWorkspace = await import('../canvasWorkspace')
      
      // Validate payload with Zod
      const validPayload = IpcCanvasDocSchemas.EXPORT_DOC.parse(payload)
      
      // Generate export destination
      const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
      const filename = `canvas-${validPayload.docId}-${timestamp}.canvas.json`
      const { app } = await import('electron')
      const path = await import('path')
      const destPath = path.join(app.getPath('downloads'), filename)
      
      const result = await canvasWorkspace.default.exportDoc(validPayload.docId, destPath)
      
      if (result.success) {
        return createEnvelope({ 
          exported: true, 
          path: result.exported,
          filename
        }, traceId)
      } else {
        return createErrorEnvelope(result.error || 'Failed to export document', 500, traceId)
      }
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return createErrorEnvelope(`Validation error: ${error.message}`, 400, traceId)
      }
      return createErrorEnvelope(error.message || 'Failed to export document', 500, traceId)
    }
  })

  // Canvas Document: Import
  ipcMain.handle('canvas:importDoc', async (_e, payload: any, traceId?: string) => {
    try {
      // Load schemas dynamically
      const { IpcCanvasDocSchemas } = await import('../../preload/canvasSchemas')
      const canvasWorkspace = await import('../canvasWorkspace')
      
      // Validate payload with Zod
      const validPayload = IpcCanvasDocSchemas.IMPORT_DOC.parse(payload)
      
      // Create temporary file for import
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const os = await import('os')
      
      const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'canvas-import-'))
      const tempFile = path.join(tempDir, 'import.canvas.json')
      
      try {
        await fsp.writeFile(tempFile, validPayload.content, 'utf8')
        
        const result = await canvasWorkspace.default.importDoc(tempFile)
        
        // Cleanup temp file
        await fsp.unlink(tempFile)
        await fsp.rmdir(tempDir)
        
        if (result.success) {
          return createEnvelope({ 
            imported: true, 
            docId: result.docId 
          }, traceId)
        } else {
          return createErrorEnvelope(result.error || 'Failed to import document', 500, traceId)
        }
      } catch (error: any) {
        // Cleanup on error
        try {
          await fsp.unlink(tempFile)
          await fsp.rmdir(tempDir)
        } catch {}
        throw error
      }
    } catch (error: any) {
      if (error.name === 'ZodError') {
        return createErrorEnvelope(`Validation error: ${error.message}`, 400, traceId)
      }
      return createErrorEnvelope(error.message || 'Failed to import document', 500, traceId)
    }
  })

  // Canvas Recovery: Get Recovery Data
  ipcMain.handle('canvas:getRecovery', async (_e, docId?: string, traceId?: string) => {
    try {
      const { crashRecovery } = await import('../core/crashRecovery')
      
      if (docId) {
        // Get recovery for specific document
        const recovery = await crashRecovery.getCanvasRecovery(docId)
        return createEnvelope(recovery, traceId)
      } else {
        // Get all recovery data
        const recoveries = await crashRecovery.detectCanvasRecovery()
        return createEnvelope(recoveries, traceId)
      }
    } catch (error: any) {
      return createErrorEnvelope(error.message || 'Failed to get recovery data', 500, traceId)
    }
  })

  // Canvas Recovery: Clear Recovery Data
  ipcMain.handle('canvas:clearRecovery', async (_e, docId: string, traceId?: string) => {
    try {
      const { crashRecovery } = await import('../core/crashRecovery')
      await crashRecovery.clearCanvasRecovery(docId)
      return createEnvelope({ cleared: true }, traceId)
    } catch (error: any) {
      return createErrorEnvelope(error.message || 'Failed to clear recovery data', 500, traceId)
    }
  })

  // Note: Recent files tracking is handled internally by the new handlers above

  handlersRegistered = true
}

async function copyFileAtomic(src: string, dst: string): Promise<void> {
  const data = await fsp.readFile(src)
  const tmp = dst + ".tmp-" + Math.random().toString(36).slice(2)
  await fsp.writeFile(tmp, data)
  await fsp.rename(tmp, dst)
}

export function stopCanvasWorkspaceWatcher() {
  // Enhanced cleanup with proper error handling
  if (debounceTimer) { 
    clearTimeout(debounceTimer)
    debounceTimer = null 
  }
  
  if (watcherRef) { 
    try { 
      console.log('[Canvas] Stopping file watcher...')
      watcherRef.close()
      console.log('[Canvas] File watcher stopped successfully')
    } catch (error: any) {
      console.error('[Canvas] Error stopping file watcher:', {
        error: error.message,
        code: error.code
      })
    } finally {
      watcherRef = null
    }
  }
  
  watcherStarted = false
}
