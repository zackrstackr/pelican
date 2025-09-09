import { create } from 'zustand'

// Keep in sync with preload API types
export type CanvasFileMeta = {
  path: string
  size: number
  mtime: number
  language?: string | undefined
}

interface CanvasStoreState {
  files: CanvasFileMeta[]
  loading: boolean
  error: string | null
  
  // Performance improvements
  totalFiles: number
  loadedFileCount: number
  lastRefreshTime: number

  // Core operations
  refresh: () => Promise<void>
  read: (path: string) => Promise<string>
  write: (path: string, content: string) => Promise<void>
  remove: (path: string) => Promise<void>
  rename: (oldPath: string, newPath: string) => Promise<void>
  move: (paths: string[], newDir: string) => Promise<void>
  mkdir: (dir: string) => Promise<void>
  clearError: () => void
  
  // Enhanced operations
  partialRefresh: (changedPaths?: string[]) => Promise<void>
  preloadFile: (path: string) => Promise<void>
}

export const useCanvasStore = create<CanvasStoreState>((set, get) => ({
  files: [],
  loading: false,
  error: null,
  totalFiles: 0,
  loadedFileCount: 0,
  lastRefreshTime: 0,

  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const startTime = performance.now()
      const data = await window.api.canvas.list()
      const loadTime = performance.now() - startTime
      
      // Performance warning for large file lists
      if (data.length > 100) {
        console.warn(`[Canvas] Large file list loaded: ${data.length} files in ${loadTime.toFixed(1)}ms`)
      }
      
      set({ 
        files: data, 
        loading: false, 
        totalFiles: data.length,
        loadedFileCount: data.length,
        lastRefreshTime: Date.now()
      })
    } catch (e: any) {
      set({ error: e?.message || 'Failed to load files', loading: false })
    }
  },

  read: async (relPath: string): Promise<string> => {
    const res = await window.api.canvas.read(relPath)
    // Preload unwraps data; we return just the content string here
    return typeof res === 'string' ? res : res.content
  },

  write: async (relPath: string, content: string): Promise<void> => {
    await window.api.canvas.write(relPath, content)
    // Optimized: Update existing file in place instead of full refresh
    const state = get()
    const existingFileIndex = state.files.findIndex(f => f.path === relPath)
    
    if (existingFileIndex >= 0) {
      // Update existing file metadata
      const updatedFiles = [...state.files]
      const byteLength = new TextEncoder().encode(content).length
      updatedFiles[existingFileIndex] = {
        ...updatedFiles[existingFileIndex],
        mtime: Date.now(),
        size: byteLength
      }
      set({ files: updatedFiles })
    } else {
      // New file - only refresh if we haven't refreshed recently
      const timeSinceLastRefresh = Date.now() - state.lastRefreshTime
      if (timeSinceLastRefresh > 5000) { // 5 second threshold
        await get().partialRefresh([relPath])
      }
    }
  },

  remove: async (relPath: string): Promise<void> => {
    await window.api.canvas.delete(relPath)
    await get().refresh()
  },

  rename: async (oldPath: string, newPath: string): Promise<void> => {
    await window.api.canvas.rename(oldPath, newPath)
    await get().refresh()
  },

  move: async (paths: string[], newDir: string): Promise<void> => {
    await window.api.canvas.move(paths, newDir)
    await get().refresh() // Move operations require full refresh
  },

  mkdir: async (dir: string): Promise<void> => {
    await window.api.canvas.mkdir(dir)
    await get().refresh()
  },

  clearError: () => set({ error: null }),
  
  // Enhanced performance operations
  partialRefresh: async (changedPaths?: string[]): Promise<void> => {
    if (!changedPaths || changedPaths.length === 0) {
      return get().refresh()
    }
    
    try {
      // For now, still do full refresh but with performance monitoring
      const startTime = performance.now()
      const data = await window.api.canvas.list()
      const loadTime = performance.now() - startTime
      
      console.log(`[Canvas] Partial refresh completed in ${loadTime.toFixed(1)}ms for ${changedPaths.length} paths`)
      
      set({ 
        files: data, 
        totalFiles: data.length,
        loadedFileCount: data.length,
        lastRefreshTime: Date.now()
      })
    } catch (e: any) {
      set({ error: e?.message || 'Failed to refresh files' })
    }
  },
  
  preloadFile: async (path: string): Promise<void> => {
    try {
      // Preload file content into browser cache
      await window.api.canvas.read(path)
    } catch (error) {
      console.warn(`[Canvas] Failed to preload file: ${path}`, error)
    }
  }
}))

// Hook to auto-refresh on file system updates
export function useCanvasLiveRefresh() {
  const refresh = useCanvasStore((s) => s.refresh)
  React.useEffect(() => {
    const off = window.api.canvas.onUpdated(() => {
      refresh().catch(() => {})
    })
    return () => { try { off?.() } catch {} }
  }, [refresh])
}

// Ensure React import for the hook
import React from 'react'
