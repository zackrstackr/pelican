// Minimal Canvas types for renderer state typing
export interface CanvasFile {
  id: string
  path: string
  content: string
  language: string
  dirty: boolean
  createdAt: number
  updatedAt: number
}

export type LanguageId = string

