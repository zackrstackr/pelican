// Crash Recovery System - Phase 3 Production + Phase 4A Canvas Recovery
import { log } from '../utils/safeLogger'

export interface RecoveryState {
  timestamp: Date
  appState: Record<string, any>
  openWindows: any[]
  userSession: Record<string, any>
}

// Phase 4A - Canvas Recovery Payload
export interface CanvasRecoveryPayload {
  docId: string
  lastGoodPath: string
  autosavePath: string
  summary: string
}

export class CrashRecovery {
  private recoveryData: RecoveryState | null = null
  private autoSaveInterval: NodeJS.Timeout | null = null
  private enabled: boolean = true

  initialize(): void {
    if (this.enabled) {
      this.startAutoSave()
      log.info('CrashRecovery', 'initialized')
    } else {
      log.info('CrashRecovery', 'disabled')
    }
  }

  async logError(error: Error, details: { component: string; operation: string; severity?: any; timestamp?: string; metadata?: Record<string, any> }): Promise<void> {
    // Minimal structured logging; could be extended to persist on disk
    log.info('CrashRecovery', 'logError', {
      name: error.name,
      message: error.message,
      stack: error.stack,
      ...details
    })
  }

  saveRecoveryState(state: Partial<RecoveryState>): void {
    if (!this.enabled) return

    this.recoveryData = {
      timestamp: new Date(),
      appState: state.appState || {},
      openWindows: state.openWindows || [],
      userSession: state.userSession || {}
    }

    log.info('CrashRecovery', 'state saved')
  }

  getRecoveryState(): RecoveryState | null {
    return this.recoveryData
  }

  clearRecoveryState(): void {
    this.recoveryData = null
    log.info('CrashRecovery', 'state cleared')
  }

  hasRecoveryData(): boolean {
    return this.recoveryData !== null
  }

  // ===== PHASE 4A - CANVAS RECOVERY METHODS =====

  /**
   * Detect Canvas documents with dirty autosaves vs last-good saves
   * Returns recovery payloads for documents that need recovery
   */
  async detectCanvasRecovery(): Promise<CanvasRecoveryPayload[]> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const canvasDir = path.join(app.getPath('userData'), 'canvas')
      const docsDir = path.join(canvasDir, 'docs')
      const snapshotsDir = path.join(canvasDir, 'snapshots')
      
      const recoveryPayloads: CanvasRecoveryPayload[] = []
      
      // Check if directories exist
      try {
        await fsp.access(docsDir)
        await fsp.access(snapshotsDir)
      } catch {
        // No Canvas data exists yet
        return []
      }
      
      // Get all snapshot directories (one per document)
      const snapshotDirs = await fsp.readdir(snapshotsDir, { withFileTypes: true })
      
      for (const dir of snapshotDirs) {
        if (!dir.isDirectory()) continue
        
        const docId = dir.name
        const docSnapshotDir = path.join(snapshotsDir, docId)
        const lastGoodPath = path.join(docsDir, `${docId}.canvas.json`)
        
        // Find most recent autosave
        try {
          const snapshots = await fsp.readdir(docSnapshotDir)
          const autosaveFiles = snapshots
            .filter(f => f.startsWith('autosave-') && f.endsWith('.canvas.json'))
            .map(f => ({
              name: f,
              path: path.join(docSnapshotDir, f),
              timestamp: parseInt(f.match(/autosave-(\d+)\.canvas\.json/)?.[1] || '0')
            }))
            .sort((a, b) => b.timestamp - a.timestamp)
          
          if (autosaveFiles.length === 0) continue
          
          const latestAutosave = autosaveFiles[0]
          
          // Compare timestamps: autosave vs last-good
          let lastGoodTimestamp = 0
          try {
            const lastGoodStat = await fsp.stat(lastGoodPath)
            lastGoodTimestamp = lastGoodStat.mtimeMs
          } catch {
            // Last-good doesn't exist, definitely needs recovery
            lastGoodTimestamp = 0
          }
          
          // If autosave is newer than last-good, recovery needed
          if (latestAutosave.timestamp > lastGoodTimestamp) {
            // Read autosave to get document info for summary
            try {
              const autosaveContent = await fsp.readFile(latestAutosave.path, 'utf8')
              const autosaveDoc = JSON.parse(autosaveContent)
              
              const summary = this.generateRecoverySummary(autosaveDoc, lastGoodTimestamp)
              
              recoveryPayloads.push({
                docId,
                lastGoodPath,
                autosavePath: latestAutosave.path,
                summary
              })
              
            } catch (error: any) {
              log.error('CrashRecovery', 'Failed to read autosave for recovery', {
                docId, autosavePath: latestAutosave.path, error: error.message
              })
            }
          }
          
        } catch (error: any) {
          log.error('CrashRecovery', 'Failed to check snapshots for document', {
            docId, error: error.message
          })
        }
      }
      
      if (recoveryPayloads.length > 0) {
        log.info('CrashRecovery', 'Canvas recovery needed', {
          documentsToRecover: recoveryPayloads.length,
          docIds: recoveryPayloads.map(p => p.docId)
        })
      }
      
      return recoveryPayloads
      
    } catch (error: any) {
      log.error('CrashRecovery', 'Failed to detect Canvas recovery', {
        error: error.message
      })
      return []
    }
  }

  /**
   * Generate human-readable summary of what would be recovered
   */
  private generateRecoverySummary(autosaveDoc: any, lastGoodTimestamp: number): string {
    try {
      const title = autosaveDoc.title || 'Untitled Document'
      const blockCount = autosaveDoc.blocks?.length || 0
      const autosaveTime = new Date(autosaveDoc.metadata?.autosaveAt || Date.now())
      
      let summary = `Document: "${title}"\n`
      summary += `Blocks: ${blockCount}\n`
      summary += `Autosaved: ${autosaveTime.toLocaleString()}\n`
      
      if (lastGoodTimestamp > 0) {
        const lastGoodTime = new Date(lastGoodTimestamp)
        summary += `Last saved: ${lastGoodTime.toLocaleString()}`
      } else {
        summary += 'No previous save found (new document)'
      }
      
      return summary
      
    } catch {
      return 'Recovery information unavailable'
    }
  }

  /**
   * Get Canvas recovery payload for a specific document
   */
  async getCanvasRecovery(docId: string): Promise<CanvasRecoveryPayload | null> {
    const allRecoveries = await this.detectCanvasRecovery()
    return allRecoveries.find(r => r.docId === docId) || null
  }

  /**
   * Clear Canvas recovery data after successful recovery
   */
  async clearCanvasRecovery(docId: string): Promise<void> {
    try {
      const { promises: fsp } = await import('fs')
      const path = await import('path')
      const { app } = await import('electron')
      
      const snapshotDir = path.join(app.getPath('userData'), 'canvas', 'snapshots', docId)
      
      // Remove all autosave snapshots for this document
      try {
        const snapshots = await fsp.readdir(snapshotDir)
        const autosaveFiles = snapshots.filter(f => f.startsWith('autosave-'))
        
        for (const file of autosaveFiles) {
          try {
            await fsp.unlink(path.join(snapshotDir, file))
          } catch {
            // Ignore individual file errors
          }
        }
        
        // Try to remove directory if empty
        try {
          await fsp.rmdir(snapshotDir)
        } catch {
          // Directory not empty or other error, ignore
        }
        
        log.info('CrashRecovery', 'Canvas recovery data cleared', { docId })
        
      } catch (error: any) {
        log.error('CrashRecovery', 'Failed to clear Canvas recovery data', {
          docId, error: error.message
        })
      }
      
    } catch (error: any) {
      log.error('CrashRecovery', 'Failed to clear Canvas recovery', {
        docId, error: error.message
      })
    }
  }

  private startAutoSave(): void {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval)
    }

    // Auto-save every 30 seconds
    this.autoSaveInterval = setInterval(() => {
      this.saveRecoveryState({
        appState: { lastSave: new Date() },
        openWindows: [],
        userSession: {}
      })
    }, 30000)
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled && this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval)
      this.autoSaveInterval = null
    } else if (enabled && !this.autoSaveInterval) {
      this.startAutoSave()
    }
  }

  shutdown(): void {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval)
      this.autoSaveInterval = null
    }
    
    // Save final state before shutdown
    this.saveRecoveryState({
      appState: { shutdownTime: new Date() }
    })
    
    log.info('$1', 'initialized')
  }
}

export const crashRecovery = new CrashRecovery()
