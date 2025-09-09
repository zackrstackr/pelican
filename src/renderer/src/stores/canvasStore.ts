import { create } from 'zustand'
import { persist, devtools } from 'zustand/middleware'
import type { CanvasFile } from '@/types/canvasLocal'

interface CanvasState {
  // Core state
  open: boolean
  isTreeOpen: boolean
  widthPx: number
  files: Record<string, CanvasFile>
  order: string[]
  activeId: string | null
  
  // Actions
  addFile: (file: Omit<CanvasFile, 'dirty' | 'createdAt' | 'updatedAt'>) => void
  updateFile: (id: string, updates: Partial<Pick<CanvasFile, 'content' | 'path' | 'language'>>) => void
  removeFile: (id: string) => void
  setActive: (id: string | null) => void
  setWidth: (width: number) => void
  toggleTree: () => void
  openCanvas: () => void
  closeCanvas: () => void
  resetWidth: () => void
}

const DEFAULT_WIDTH = 400
const MIN_WIDTH = 300
const MAX_WIDTH = 1000

export const useCanvasStore = create<CanvasState>()(
  devtools(
    persist(
      (set, get) => ({
        // Initial state
        open: false,
        isTreeOpen: false,
        widthPx: DEFAULT_WIDTH,
        files: {},
        order: [],
        activeId: null,
        
        // Actions (must be synchronous per Zustand best practices)
        addFile: (file) => {
          const now = Date.now()
          const newFile: CanvasFile = {
            ...file,
            dirty: false,
            createdAt: now,
            updatedAt: now
          }
          
          set((state) => ({
            files: {
              ...state.files,
              [file.id]: newFile
            },
            order: state.order.includes(file.id) 
              ? state.order 
              : [...state.order, file.id],
            activeId: file.id
          }))
        },
        
        updateFile: (id, updates) => {
          set((state) => {
            const existingFile = state.files[id]
            if (!existingFile) return state
            
            const updatedFile: CanvasFile = {
              ...existingFile,
              ...updates,
              dirty: updates.content !== undefined 
                ? updates.content !== existingFile.content
                : existingFile.dirty,
              updatedAt: Date.now()
            }
            
            return {
              files: {
                ...state.files,
                [id]: updatedFile
              }
            }
          })
        },
        
        removeFile: (id) => {
          set((state) => {
            const { [id]: removed, ...remainingFiles } = state.files
            const newOrder = state.order.filter(fileId => fileId !== id)
            const newActiveId = state.activeId === id 
              ? (newOrder.length > 0 ? newOrder[newOrder.length - 1] : null)
              : state.activeId
            
            return {
              files: remainingFiles,
              order: newOrder,
              activeId: newActiveId
            }
          })
        },
        
        setActive: (id) => {
          set((state) => {
            if (id === null || state.files[id]) {
              return { activeId: id }
            }
            return state
          })
        },
        
        setWidth: (width) => {
          const clampedWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width))
          set({ widthPx: clampedWidth })
        },
        
        toggleTree: () => {
          set((state) => ({ isTreeOpen: !state.isTreeOpen }))
        },
        
        openCanvas: () => {
          set({ 
            open: true
          })
        },
        
        closeCanvas: () => {
          set({ 
            open: false,
            isTreeOpen: false,
            activeId: null
          })
        },
        
        resetWidth: () => {
          set({ widthPx: DEFAULT_WIDTH })
        }
      }),
      {
        name: 'canvas-store-v3',
        partialize: (state) => ({
          widthPx: state.widthPx,
          order: state.order,
          activeId: state.activeId
        }),
      }
    ),
    {
      name: 'canvas-store-v3',
    }
  )
)

export type { CanvasFile, CanvasState }

// Re-export the mode store for compatibility
export { useCanvasModeStore } from './useCanvasModeStore'
