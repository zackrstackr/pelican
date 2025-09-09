// Canvas types - Single source of truth
import { z } from 'zod'

// Re-export from preload schemas for consistency  
export { CanvasFileSchema, LanguageIdSchema } from '../preload/canvasSchemas'
export type { CanvasFileType as CanvasFile, LanguageIdType as LanguageId } from '../preload/canvasSchemas'

// Import the type for local use
import type { CanvasFileType } from '../preload/canvasSchemas'

// Additional UI-specific types
export interface CanvasState {
  open: boolean
  isTreeOpen: boolean
  widthPx: number
  files: Record<string, CanvasFileType>
  order: string[]
  activeId: string | null
}

export interface CanvasUIFile extends CanvasFileType {
  name: string  // Derived from path
  mtime: number // For status bar display
}