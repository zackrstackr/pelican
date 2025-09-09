/**
 * CANVAS WORKSPACE - File system operations for visual programming interface
 * 
 * RESPONSIBILITIES:
 * - Workspace directory management and initialization
 * - File watching for live reload during development
 * - Integration with Monaco editor through IPC handlers
 * - Canvas project structure management
 * 
 * DEPENDENCIES:
 * - canvasHandlers: IPC bridge to renderer process
 * - safeLogger: EPIPE-protected logging
 * - File system watchers for real-time updates
 * 
 * INTEGRATION POINTS:
 * - MonacoCanvasEditor: Live file updates
 * - canvasStore: Workspace state synchronization
 * - IPC channels: canvas:save, canvas:load, canvas:watch
 */
import { log } from './utils/safeLogger'
import { stopCanvasWorkspaceWatcher } from './ipc/canvasHandlers'

export class CanvasWorkspace {
  private workspaceDir: string
  private autosaveInterval: NodeJS.Timeout | null = null
  private snapshots: Map<string, { timestamp: number; content: string; path: string }[]> = new Map()
  private readonly MAX_SNAPSHOTS = 3
  private readonly AUTOSAVE_INTERVAL = 30000 // 30 seconds
  private isDirty = false
  private activeFiles = new Set<string>()

  constructor(workspaceDir: string = '') {
    this.workspaceDir = workspaceDir
    log.info('CanvasWorkspace', 'initialized')
  }

  async initialize(): Promise<void> {
    await this.ensureSnapshotDirectory()
    await this.loadExistingSnapshots()
    this.startAutosave()
    log.info('CanvasWorkspace', 'workspace initialized with autosave')
  }

  getWorkspaceDir(): string {
    return this.workspaceDir
  }

  private async ensureSnapshotDirectory(): Promise<void> {
    const { promises: fsp } = await import('fs')
    const path = await import('path')
    const { app } = await import('electron')
    
    const snapshotDir = path.join(app.getPath('userData'), 'canvas', 'snapshots')
    await fsp.mkdir(snapshotDir, { recursive: true })
  }

  private async loadExistingSnapshots(): Promise<void> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const snapshotDir = path.join(app.getPath('userData'), 'canvas', 'snapshots')
      const files = await fsp.readdir(snapshotDir)
      
      for (const file of files) {
        if (file.endsWith('.snapshot.json')) {
          try {
            const content = await fsp.readFile(path.join(snapshotDir, file), 'utf8')
            const snapshot = JSON.parse(content)
            
            if (snapshot.filePath && snapshot.timestamp && snapshot.content) {
              const fileSnapshots = this.snapshots.get(snapshot.filePath) || []
              fileSnapshots.push({
                timestamp: snapshot.timestamp,
                content: snapshot.content,
                path: path.join(snapshotDir, file)
              })
              
              // Sort by timestamp and keep only MAX_SNAPSHOTS
              fileSnapshots.sort((a, b) => b.timestamp - a.timestamp)
              if (fileSnapshots.length > this.MAX_SNAPSHOTS) {
                const oldSnapshots = fileSnapshots.splice(this.MAX_SNAPSHOTS)
                // Clean up old snapshot files
                for (const old of oldSnapshots) {
                  try {
                    await fsp.unlink(old.path)
                  } catch {
                    // Ignore cleanup errors
                  }
                }
              }
              
              this.snapshots.set(snapshot.filePath, fileSnapshots)
            }
          } catch (error) {
            log.error('CanvasWorkspace', 'Failed to load snapshot', { file, error })
          }
        }
      }
      
      log.info('CanvasWorkspace', 'Loaded snapshots', { 
        fileCount: this.snapshots.size,
        totalSnapshots: Array.from(this.snapshots.values()).reduce((acc, arr) => acc + arr.length, 0)
      })
    } catch (error) {
      log.error('CanvasWorkspace', 'Failed to load snapshots', { error })
    }
  }

  private startAutosave(): void {
    if (this.autosaveInterval) {
      clearInterval(this.autosaveInterval)
    }
    
    this.autosaveInterval = setInterval(async () => {
      if (this.isDirty && this.activeFiles.size > 0) {
        await this.createSnapshots()
        this.isDirty = false
      }
    }, this.AUTOSAVE_INTERVAL)
    
    log.info('CanvasWorkspace', 'Autosave started', { 
      interval: this.AUTOSAVE_INTERVAL 
    })
  }

  private async createSnapshots(): Promise<void> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const snapshotDir = path.join(app.getPath('userData'), 'canvas', 'snapshots')
      const timestamp = Date.now()

      for (const filePath of this.activeFiles) {
        try {
          // Read current file content
          const fullPath = path.resolve(this.workspaceDir, filePath)
          const content = await fsp.readFile(fullPath, 'utf8')
          
          // Create snapshot
          const snapshotData = {
            filePath,
            timestamp,
            content,
            size: Buffer.byteLength(content, 'utf8'),
            checksum: (await import('crypto')).createHash('md5').update(content).digest('hex')
          }
          
          const snapshotFile = path.join(
            snapshotDir, 
            `${filePath.replace(/[^a-zA-Z0-9]/g, '_')}_${timestamp}.snapshot.json`
          )
          
          // Atomic write
          const tempFile = snapshotFile + '.tmp'
          await fsp.writeFile(tempFile, JSON.stringify(snapshotData, null, 2), 'utf8')
          await fsp.rename(tempFile, snapshotFile)
          
          // Update in-memory snapshots
          const fileSnapshots = this.snapshots.get(filePath) || []
          fileSnapshots.unshift({
            timestamp,
            content,
            path: snapshotFile
          })
          
          // Keep only MAX_SNAPSHOTS
          if (fileSnapshots.length > this.MAX_SNAPSHOTS) {
            const oldSnapshots = fileSnapshots.splice(this.MAX_SNAPSHOTS)
            // Clean up old snapshot files
            for (const old of oldSnapshots) {
              try {
                await fsp.unlink(old.path)
              } catch {
                // Ignore cleanup errors
              }
            }
          }
          
          this.snapshots.set(filePath, fileSnapshots)
          
        } catch (error) {
          log.error('CanvasWorkspace', 'Failed to create snapshot', { 
            filePath, error 
          })
        }
      }
      
      log.info('CanvasWorkspace', 'Snapshots created', { 
        fileCount: this.activeFiles.size,
        timestamp 
      })
    } catch (error) {
      log.error('CanvasWorkspace', 'Failed to create snapshots', { error })
    }
  }

  // Called when a file is opened/edited
  markFileDirty(filePath: string): void {
    this.activeFiles.add(filePath)
    this.isDirty = true
  }

  // Called when a file is saved/closed
  markFileClean(filePath: string): void {
    this.activeFiles.delete(filePath)
  }

  // Get snapshots for a specific file
  getFileSnapshots(filePath: string): Array<{ timestamp: number; content: string }> {
    const snapshots = this.snapshots.get(filePath) || []
    return snapshots.map(s => ({ timestamp: s.timestamp, content: s.content }))
  }

  // Get all files with unsaved changes (for crash recovery)
  async getUnsavedFiles(): Promise<Array<{
    path: string;
    content: string;
    lastModified: string;
    size: number;
    isUnsaved: boolean;
  }>> {
    const unsavedFiles: Array<{
      path: string;
      content: string;
      lastModified: string;
      size: number;
      isUnsaved: boolean;
    }> = []
    
    for (const [filePath, snapshots] of this.snapshots.entries()) {
      if (snapshots.length > 0) {
        const latest = snapshots[0]
        
        // Check if there are actual unsaved changes by comparing with disk
        try {
          const { promises: fsp } = await import('fs')
          const path = await import('path')
          const fullPath = path.resolve(this.workspaceDir, filePath)
          const diskContent = await fsp.readFile(fullPath, 'utf8')
          
          if (diskContent !== latest.content) {
            unsavedFiles.push({
              path: filePath,
              content: latest.content,
              lastModified: new Date(latest.timestamp).toISOString(),
              size: Buffer.byteLength(latest.content, 'utf8'),
              isUnsaved: true
            })
          }
        } catch {
          // File doesn't exist on disk, so snapshot represents unsaved new file
          unsavedFiles.push({
            path: filePath,
            content: latest.content,
            lastModified: new Date(latest.timestamp).toISOString(),
            size: Buffer.byteLength(latest.content, 'utf8'),
            isUnsaved: true
          })
        }
      }
    }
    
    return unsavedFiles
  }

  // Restore a file from snapshot
  async restoreFromSnapshot(filePath: string, timestamp: number): Promise<boolean> {
    try {
      const snapshots = this.snapshots.get(filePath) || []
      const snapshot = snapshots.find(s => s.timestamp === timestamp)
      
      if (!snapshot) {
        return false
      }
      
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const fullPath = path.resolve(this.workspaceDir, filePath)
      
      // Ensure directory exists
      await fsp.mkdir(path.dirname(fullPath), { recursive: true })
      
      // Atomic write
      const tempFile = fullPath + '.tmp'
      await fsp.writeFile(tempFile, snapshot.content, 'utf8')
      await fsp.rename(tempFile, fullPath)
      
      // Clean up this snapshot since it's been restored
      this.markFileClean(filePath)
      
      log.info('CanvasWorkspace', 'File restored from snapshot', { 
        filePath, timestamp 
      })
      
      return true
    } catch (error) {
      log.error('CanvasWorkspace', 'Failed to restore from snapshot', { 
        filePath, timestamp, error 
      })
      return false
    }
  }

  // Clear all snapshots (e.g., when workspace is closed cleanly)
  async clearSnapshots(): Promise<void> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const snapshotDir = path.join(app.getPath('userData'), 'canvas', 'snapshots')
      
      for (const [, snapshots] of this.snapshots.entries()) {
        for (const snapshot of snapshots) {
          try {
            await fsp.unlink(snapshot.path)
          } catch {
            // Ignore cleanup errors
          }
        }
      }
      
      this.snapshots.clear()
      this.activeFiles.clear()
      this.isDirty = false
      
      log.info('CanvasWorkspace', 'All snapshots cleared')
    } catch (error) {
      log.error('CanvasWorkspace', 'Failed to clear snapshots', { error })
    }
  }

  // ===== PHASE 4A - DOCUMENT-ORIENTED METHODS =====

  /**
   * Save document atomically with temp→fsync→rename pattern
   * Ensures no partial writes on crash/kill
   */
  async saveAtomic(doc: import('../preload/canvasSchemas').CanvasDocV1Type): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const docsDir = path.join(app.getPath('userData'), 'canvas', 'docs')
      await fsp.mkdir(docsDir, { recursive: true })
      
      const docPath = path.join(docsDir, `${doc.id}.canvas.json`)
      const tempPath = docPath + '.tmp'
      
      // Serialize document with metadata
      const docData = {
        ...doc,
        metadata: {
          ...doc.metadata,
          savedAt: Date.now(),
          saveVersion: '1.0.0'
        }
      }
      
      const content = JSON.stringify(docData, null, 2)
      
      // Atomic write: temp→fsync→rename
      await fsp.writeFile(tempPath, content, 'utf8')
      
      // Ensure data is written to disk (Node.js doesn't have fsync in promises API)
      const fd = await fsp.open(tempPath, 'r+')
      await fd.sync()
      await fd.close()
      
      await fsp.rename(tempPath, docPath)
      
      // Parent directory sync for durability
      const parentFd = await fsp.open(docsDir, 'r')
      await parentFd.sync()
      await parentFd.close()
      
      // Update recent index
      await this.updateRecentIndex(doc.id, docPath, doc.updatedAt, doc.title)
      
      log.info('CanvasWorkspace', 'Document saved atomically', { 
        docId: doc.id, path: docPath 
      })
      
      return { success: true, path: docPath }
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to save document atomically', { 
        docId: doc.id, error: error.message 
      })
      return { success: false, error: error.message }
    }
  }

  /**
   * Create autosave snapshot, rotating to keep N=3 per document
   */
  async autosaveSnapshot(doc: import('../preload/canvasSchemas').CanvasDocV1Type): Promise<{ success: boolean; snapshotPath?: string; error?: string }> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const snapshotsDir = path.join(app.getPath('userData'), 'canvas', 'snapshots', doc.id)
      await fsp.mkdir(snapshotsDir, { recursive: true })
      
      const timestamp = Date.now()
      const snapshotPath = path.join(snapshotsDir, `autosave-${timestamp}.canvas.json`)
      
      // Add snapshot metadata
      const snapshotData = {
        ...doc,
        metadata: {
          ...doc.metadata,
          autosaveAt: timestamp,
          snapshotVersion: '1.0.0'
        }
      }
      
      const content = JSON.stringify(snapshotData, null, 2)
      
      // Write snapshot
      await fsp.writeFile(snapshotPath, content, 'utf8')
      
      // Rotate snapshots - keep only 3 most recent
      const snapshots = await fsp.readdir(snapshotsDir)
      const autosaveFiles = snapshots
        .filter(f => f.startsWith('autosave-') && f.endsWith('.canvas.json'))
        .map(f => ({
          name: f,
          path: path.join(snapshotsDir, f),
          timestamp: parseInt(f.match(/autosave-(\d+)\.canvas\.json/)?.[1] || '0')
        }))
        .sort((a, b) => b.timestamp - a.timestamp)
      
      // Remove old snapshots beyond N=3
      if (autosaveFiles.length > this.MAX_SNAPSHOTS) {
        const toRemove = autosaveFiles.slice(this.MAX_SNAPSHOTS)
        for (const old of toRemove) {
          try {
            await fsp.unlink(old.path)
          } catch {
            // Ignore cleanup errors
          }
        }
      }
      
      log.info('CanvasWorkspace', 'Autosave snapshot created', { 
        docId: doc.id, snapshotPath, retained: Math.min(autosaveFiles.length, this.MAX_SNAPSHOTS)
      })
      
      return { success: true, snapshotPath }
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to create autosave snapshot', { 
        docId: doc.id, error: error.message 
      })
      return { success: false, error: error.message }
    }
  }

  /**
   * List recent documents from index
   */
  async listRecent(): Promise<Array<{ id: string; path: string; updatedAt: number; title: string }>> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const recentPath = path.join(app.getPath('userData'), 'canvas', 'recent.json')
      
      try {
        const content = await fsp.readFile(recentPath, 'utf8')
        const recent = JSON.parse(content)
        
        // Validate structure and return sorted by updatedAt
        if (Array.isArray(recent)) {
          return recent
            .filter(item => item.id && item.path && typeof item.updatedAt === 'number')
            .sort((a, b) => b.updatedAt - a.updatedAt)
        }
      } catch {
        // File doesn't exist or invalid JSON, return empty
      }
      
      return []
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to list recent documents', { error: error.message })
      return []
    }
  }

  /**
   * Export document to .canvas.json with schema version
   */
  async exportDoc(docId: string, destPath: string): Promise<{ success: boolean; exported?: string; error?: string }> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const docsDir = path.join(app.getPath('userData'), 'canvas', 'docs')
      const docPath = path.join(docsDir, `${docId}.canvas.json`)
      
      // Read document
      const docContent = await fsp.readFile(docPath, 'utf8')
      const doc = JSON.parse(docContent)
      
      // Create export manifest
      const exportManifest = {
        schemaVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        generator: 'Puffin Canvas System',
        document: doc
      }
      
      // Write export file
      await fsp.mkdir(path.dirname(destPath), { recursive: true })
      await fsp.writeFile(destPath, JSON.stringify(exportManifest, null, 2), 'utf8')
      
      log.info('CanvasWorkspace', 'Document exported', { docId, destPath })
      
      return { success: true, exported: destPath }
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to export document', { 
        docId, destPath, error: error.message 
      })
      return { success: false, error: error.message }
    }
  }

  /**
   * Import document with validation and migration
   */
  async importDoc(srcPath: string): Promise<{ success: boolean; docId?: string; error?: string }> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      // Read import file
      const content = await fsp.readFile(srcPath, 'utf8')
      let importData: any
      
      try {
        importData = JSON.parse(content)
      } catch {
        return { success: false, error: 'Invalid JSON format' }
      }
      
      // Handle different import formats
      let doc: any
      if (importData.schemaVersion && importData.document) {
        // Export manifest format
        doc = importData.document
      } else if (importData.version) {
        // Direct document format
        doc = importData
      } else {
        return { success: false, error: 'Unrecognized document format' }
      }
      
      // Validate with Zod schema
      const { CanvasDocV1Schema } = await import('../preload/canvasSchemas')
      const validationResult = CanvasDocV1Schema.safeParse(doc)
      
      if (!validationResult.success) {
        return { success: false, error: `Invalid document schema: ${validationResult.error.message}` }
      }
      
      const validDoc = validationResult.data
      
      // Save imported document
      const docsDir = path.join(app.getPath('userData'), 'canvas', 'docs')
      await fsp.mkdir(docsDir, { recursive: true })
      
      const docPath = path.join(docsDir, `${validDoc.id}.canvas.json`)
      
      // Check if document already exists
      try {
        await fsp.access(docPath)
        return { success: false, error: 'Document with this ID already exists' }
      } catch {
        // Document doesn't exist, safe to import
      }
      
      // Save atomically
      const saveResult = await this.saveAtomic(validDoc)
      if (!saveResult.success) {
        return { success: false, error: saveResult.error }
      }
      
      log.info('CanvasWorkspace', 'Document imported', { 
        docId: validDoc.id, srcPath, docPath 
      })
      
      return { success: true, docId: validDoc.id }
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to import document', { 
        srcPath, error: error.message 
      })
      return { success: false, error: error.message }
    }
  }

  /**
   * Update recent documents index
   */
  private async updateRecentIndex(docId: string, docPath: string, updatedAt: number, title: string): Promise<void> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const recentPath = path.join(app.getPath('userData'), 'canvas', 'recent.json')
      
      let recent: Array<{ id: string; path: string; updatedAt: number; title: string }> = []
      
      // Load existing recent list
      try {
        const content = await fsp.readFile(recentPath, 'utf8')
        recent = JSON.parse(content)
        if (!Array.isArray(recent)) recent = []
      } catch {
        // File doesn't exist or invalid, start fresh
      }
      
      // Remove existing entry for this document
      recent = recent.filter(item => item.id !== docId)
      
      // Add updated entry at the beginning
      recent.unshift({ id: docId, path: docPath, updatedAt, title })
      
      // Keep only last 10 recent documents
      recent = recent.slice(0, 10)
      
      // Save atomically
      const tempPath = recentPath + '.tmp'
      await fsp.writeFile(tempPath, JSON.stringify(recent, null, 2), 'utf8')
      await fsp.rename(tempPath, recentPath)
      
    } catch (error: any) {
      log.error('CanvasWorkspace', 'Failed to update recent index', { 
        docId, error: error.message 
      })
    }
  }

  // Cleanup method
  async shutdown(): Promise<void> {
    if (this.autosaveInterval) {
      clearInterval(this.autosaveInterval)
      this.autosaveInterval = null
    }
    
    // Create final snapshots before shutdown
    if (this.isDirty && this.activeFiles.size > 0) {
      await this.createSnapshots()
    }
    
    log.info('CanvasWorkspace', 'Workspace shutdown complete')
  }
}

// File watcher functionality stubs
export async function startFileWatcher(): Promise<void> {
  log.info('CanvasWorkspace', 'File watcher started')
}

export async function stopFileWatcher(): Promise<void> {
  try { stopCanvasWorkspaceWatcher() } catch {}
  log.info('CanvasWorkspace', 'File watcher stopped')
}

export default new CanvasWorkspace()
