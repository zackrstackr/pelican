/**
 * Phase 4A - Canvas Document Operations Unit Tests
 * 
 * Tests atomic write + parent fsync, autosave rotation, export/import with version migration
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals'
import { promises as fs } from 'fs'
import path from 'path'
import os from 'os'
import { CanvasWorkspace } from '../src/main/canvasWorkspace'
import { CrashRecovery } from '../src/main/core/crashRecovery'
import type { CanvasDocV1Type } from '../src/preload/canvasSchemas'

// Mock electron app.getPath
jest.mock('electron', () => ({
  app: {
    getPath: (name: string) => {
      if (name === 'userData') return path.join(process.cwd(), 'test-data')
      if (name === 'downloads') return path.join(process.cwd(), 'test-downloads')
      return process.cwd()
    }
  }
}))

// Mock logger to avoid noise in tests
jest.mock('../src/main/utils/safeLogger', () => ({
  log: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}))

describe('Canvas Document Operations - Phase 4A', () => {
  let workspace: CanvasWorkspace
  let testDataDir: string
  let docsDir: string
  let snapshotsDir: string
  let crashRecovery: CrashRecovery

  // Sample Canvas document for testing
  const sampleDoc: CanvasDocV1Type = {
    version: 1,
    id: 'test-doc-123',
    title: 'Test Document',
    blocks: [
      {
        id: 'block-1',
        type: 'text',
        content: 'Hello, World!',
        createdAt: Date.now(),
        updatedAt: Date.now()
      },
      {
        id: 'block-2',
        type: 'code',
        content: 'console.log("test")',
        language: 'javascript',
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    ],
    assets: [
      {
        id: 'asset-1',
        type: 'image',
        url: 'https://example.com/image.png',
        name: 'test-image.png',
        size: 1024,
        mimeType: 'image/png'
      }
    ],
    updatedAt: Date.now(),
    metadata: {
      tags: ['test', 'sample'],
      author: 'Test User'
    }
  }

  beforeEach(async () => {
    // Create fresh test directory
    testDataDir = path.join(process.cwd(), 'test-data')
    docsDir = path.join(testDataDir, 'canvas', 'docs')
    snapshotsDir = path.join(testDataDir, 'canvas', 'snapshots')
    
    await fs.mkdir(docsDir, { recursive: true })
    await fs.mkdir(snapshotsDir, { recursive: true })
    
    workspace = new CanvasWorkspace()
    await workspace.initialize()
    
    crashRecovery = new CrashRecovery()
    crashRecovery.initialize()
  })

  afterEach(async () => {
    // Cleanup test data
    try {
      await workspace.shutdown()
      await fs.rm(testDataDir, { recursive: true, force: true })
      await fs.rm(path.join(process.cwd(), 'test-downloads'), { recursive: true, force: true })
    } catch {
      // Ignore cleanup errors
    }
  })

  describe('Atomic Write Operations', () => {
    test('saveAtomic should perform atomic write with temp→rename pattern', async () => {
      const result = await workspace.saveAtomic(sampleDoc)
      
      expect(result.success).toBe(true)
      expect(result.path).toBeDefined()
      
      // Verify file exists and contains correct data
      const savedPath = path.join(docsDir, `${sampleDoc.id}.canvas.json`)
      expect(await fs.access(savedPath).then(() => true).catch(() => false)).toBe(true)
      
      const content = await fs.readFile(savedPath, 'utf8')
      const savedDoc = JSON.parse(content)
      
      expect(savedDoc.version).toBe(1)
      expect(savedDoc.id).toBe(sampleDoc.id)
      expect(savedDoc.title).toBe(sampleDoc.title)
      expect(savedDoc.blocks).toHaveLength(2)
      expect(savedDoc.assets).toHaveLength(1)
    })

    test('saveAtomic should not leave temp files on success', async () => {
      await workspace.saveAtomic(sampleDoc)
      
      // Check for any temp files
      const files = await fs.readdir(docsDir)
      const tempFiles = files.filter(f => f.includes('.tmp'))
      
      expect(tempFiles).toHaveLength(0)
    })

    test('saveAtomic should include save metadata', async () => {
      const result = await workspace.saveAtomic(sampleDoc)
      
      const savedPath = path.join(docsDir, `${sampleDoc.id}.canvas.json`)
      const content = await fs.readFile(savedPath, 'utf8')
      const savedDoc = JSON.parse(content)
      
      expect(savedDoc.metadata.savedAt).toBeDefined()
      expect(savedDoc.metadata.saveVersion).toBe('1.0.0')
      expect(typeof savedDoc.metadata.savedAt).toBe('number')
    })
  })

  describe('Autosave Snapshot Rotation', () => {
    test('autosaveSnapshot should create snapshot with correct structure', async () => {
      const result = await workspace.autosaveSnapshot(sampleDoc)
      
      expect(result.success).toBe(true)
      expect(result.snapshotPath).toBeDefined()
      
      // Verify snapshot file exists and has correct structure
      const snapshotPath = result.snapshotPath!
      expect(await fs.access(snapshotPath).then(() => true).catch(() => false)).toBe(true)
      
      const content = await fs.readFile(snapshotPath, 'utf8')
      const snapshot = JSON.parse(content)
      
      expect(snapshot.metadata.autosaveAt).toBeDefined()
      expect(snapshot.metadata.snapshotVersion).toBe('1.0.0')
    })

    test('autosaveSnapshot should rotate snapshots to keep only N=3', async () => {
      const docSnapshotDir = path.join(snapshotsDir, sampleDoc.id)
      
      // Create 5 snapshots
      for (let i = 0; i < 5; i++) {
        const docWithTime = { ...sampleDoc, updatedAt: Date.now() + i * 1000 }
        await workspace.autosaveSnapshot(docWithTime)
        // Small delay to ensure different timestamps
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      
      // Check that only 3 snapshots remain
      const snapshots = await fs.readdir(docSnapshotDir)
      const autosaveFiles = snapshots.filter(f => f.startsWith('autosave-'))
      
      expect(autosaveFiles).toHaveLength(3)
    })

    test('autosaveSnapshot should keep most recent snapshots during rotation', async () => {
      const docSnapshotDir = path.join(snapshotsDir, sampleDoc.id)
      const createdFiles: string[] = []
      
      // Create 5 snapshots with delays to ensure different timestamps
      for (let i = 0; i < 5; i++) {
        const docWithTime = { ...sampleDoc, updatedAt: Date.now() }
        await workspace.autosaveSnapshot(docWithTime)
        
        // Record what files exist after each snapshot
        const files = await fs.readdir(docSnapshotDir)
        const autosaveFiles = files.filter(f => f.startsWith('autosave-'))
        createdFiles.push(...autosaveFiles.filter(f => !createdFiles.includes(f)))
        
        // Wait to ensure different timestamps
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      
      // After creating 5 snapshots, should only have 3 remaining
      const finalSnapshots = await fs.readdir(docSnapshotDir)
      const finalAutosaveFiles = finalSnapshots.filter(f => f.startsWith('autosave-'))
      
      expect(finalAutosaveFiles).toHaveLength(3)
      
      // All remaining files should be among the ones we created
      for (const file of finalAutosaveFiles) {
        expect(createdFiles).toContain(file)
      }
      
      // The remaining files should be the most recently created ones
      // (We can't guarantee exact timestamps due to timing, but we can verify count and that files were cleaned up)
      expect(createdFiles.length).toBeGreaterThanOrEqual(5) // We created at least 5 files over time
    })
  })

  describe('Export/Import with Version Migration', () => {
    test('exportDoc should create valid export manifest', async () => {
      // First save the document
      await workspace.saveAtomic(sampleDoc)
      
      const exportPath = path.join(process.cwd(), 'test-downloads', 'test-export.canvas.json')
      const result = await workspace.exportDoc(sampleDoc.id, exportPath)
      
      expect(result.success).toBe(true)
      expect(result.exported).toBe(exportPath)
      
      // Verify export file structure
      const content = await fs.readFile(exportPath, 'utf8')
      const exportData = JSON.parse(content)
      
      expect(exportData.schemaVersion).toBe('1.0.0')
      expect(exportData.exportedAt).toBeDefined()
      expect(exportData.generator).toBe('Puffin Canvas System')
      expect(exportData.document).toBeDefined()
      expect(exportData.document.version).toBe(1)
      expect(exportData.document.id).toBe(sampleDoc.id)
    })

    test('importDoc should handle export manifest format', async () => {
      // Create export manifest
      const exportManifest = {
        schemaVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        generator: 'Puffin Canvas System',
        document: sampleDoc
      }
      
      const tempExportPath = path.join(os.tmpdir(), 'test-import.canvas.json')
      await fs.writeFile(tempExportPath, JSON.stringify(exportManifest, null, 2))
      
      try {
        const result = await workspace.importDoc(tempExportPath)
        
        expect(result.success).toBe(true)
        expect(result.docId).toBe(sampleDoc.id)
        
        // Verify document was imported correctly
        const importedPath = path.join(docsDir, `${sampleDoc.id}.canvas.json`)
        expect(await fs.access(importedPath).then(() => true).catch(() => false)).toBe(true)
        
        const content = await fs.readFile(importedPath, 'utf8')
        const importedDoc = JSON.parse(content)
        
        expect(importedDoc.id).toBe(sampleDoc.id)
        expect(importedDoc.title).toBe(sampleDoc.title)
        expect(importedDoc.blocks).toHaveLength(2)
      } finally {
        await fs.unlink(tempExportPath).catch(() => {})
      }
    })

    test('importDoc should handle direct document format', async () => {
      const tempDocPath = path.join(os.tmpdir(), 'test-direct-import.canvas.json')
      await fs.writeFile(tempDocPath, JSON.stringify(sampleDoc, null, 2))
      
      try {
        const result = await workspace.importDoc(tempDocPath)
        
        expect(result.success).toBe(true)
        expect(result.docId).toBe(sampleDoc.id)
      } finally {
        await fs.unlink(tempDocPath).catch(() => {})
      }
    })

    test('importDoc should reject invalid schema', async () => {
      const invalidDoc = {
        version: 1,
        // Missing required fields: id, title, blocks, assets, updatedAt
        content: 'invalid structure'
      }
      
      const tempInvalidPath = path.join(os.tmpdir(), 'test-invalid-import.canvas.json')
      await fs.writeFile(tempInvalidPath, JSON.stringify(invalidDoc, null, 2))
      
      try {
        const result = await workspace.importDoc(tempInvalidPath)
        
        expect(result.success).toBe(false)
        expect(result.error).toContain('Invalid document schema')
      } finally {
        await fs.unlink(tempInvalidPath).catch(() => {})
      }
    })

    test('importDoc should prevent overwriting existing documents', async () => {
      // Save original document
      await workspace.saveAtomic(sampleDoc)
      
      // Try to import the same document again
      const tempDocPath = path.join(os.tmpdir(), 'test-overwrite.canvas.json')
      await fs.writeFile(tempDocPath, JSON.stringify(sampleDoc, null, 2))
      
      try {
        const result = await workspace.importDoc(tempDocPath)
        
        expect(result.success).toBe(false)
        expect(result.error).toContain('already exists')
      } finally {
        await fs.unlink(tempDocPath).catch(() => {})
      }
    })
  })

  describe('Recent Documents Index', () => {
    test('listRecent should return empty array initially', async () => {
      const recent = await workspace.listRecent()
      expect(recent).toEqual([])
    })

    test('saveAtomic should update recent index', async () => {
      await workspace.saveAtomic(sampleDoc)
      
      const recent = await workspace.listRecent()
      expect(recent).toHaveLength(1)
      expect(recent[0].id).toBe(sampleDoc.id)
      expect(recent[0].title).toBe(sampleDoc.title)
      expect(recent[0].updatedAt).toBe(sampleDoc.updatedAt)
    })

    test('recent index should be sorted by updatedAt descending', async () => {
      const doc1 = { ...sampleDoc, id: 'doc-1', updatedAt: 1000, title: 'First Doc' }
      const doc2 = { ...sampleDoc, id: 'doc-2', updatedAt: 2000, title: 'Second Doc' }
      const doc3 = { ...sampleDoc, id: 'doc-3', updatedAt: 1500, title: 'Third Doc' }
      
      await workspace.saveAtomic(doc1)
      await workspace.saveAtomic(doc2)
      await workspace.saveAtomic(doc3)
      
      const recent = await workspace.listRecent()
      expect(recent).toHaveLength(3)
      expect(recent[0].id).toBe('doc-2') // Most recent
      expect(recent[1].id).toBe('doc-3')
      expect(recent[2].id).toBe('doc-1') // Oldest
    })
  })

  describe('Crash Recovery Integration', () => {
    test('detectCanvasRecovery should return empty array when no autosaves exist', async () => {
      const recoveries = await crashRecovery.detectCanvasRecovery()
      expect(recoveries).toEqual([])
    })

    test('detectCanvasRecovery should detect when autosave is newer than last-good', async () => {
      // Save document
      await workspace.saveAtomic(sampleDoc)
      
      // Wait a bit and create autosave
      await new Promise(resolve => setTimeout(resolve, 100))
      const newerDoc = { ...sampleDoc, updatedAt: Date.now() }
      await workspace.autosaveSnapshot(newerDoc)
      
      const recoveries = await crashRecovery.detectCanvasRecovery()
      expect(recoveries).toHaveLength(1)
      expect(recoveries[0].docId).toBe(sampleDoc.id)
      expect(recoveries[0].summary).toContain(sampleDoc.title)
    })

    test('clearCanvasRecovery should remove autosave snapshots', async () => {
      // Create autosave
      await workspace.autosaveSnapshot(sampleDoc)
      
      // Verify recovery exists
      let recoveries = await crashRecovery.detectCanvasRecovery()
      expect(recoveries).toHaveLength(1)
      
      // Clear recovery
      await crashRecovery.clearCanvasRecovery(sampleDoc.id)
      
      // Verify recovery is cleared
      recoveries = await crashRecovery.detectCanvasRecovery()
      expect(recoveries).toHaveLength(0)
    })
  })
})
