import { z } from 'zod'

// Language validation schema
export const LanguageIdSchema = z.enum([
  'typescript',
  'javascript', 
  'python',
  'java',
  'cpp',
  'c',
  'csharp',
  'php',
  'ruby',
  'go',
  'rust',
  'swift',
  'kotlin',
  'scala',
  'r',
  'matlab',
  'shell',
  'bash',
  'powershell',
  'sql',
  'html',
  'css',
  'scss',
  'less',
  'xml',
  'json',
  'yaml',
  'toml',
  'ini',
  'dockerfile',
  'markdown',
  'latex',
  'plaintext'
])

// Canvas file validation schema
export const CanvasFileSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  language: LanguageIdSchema,
  content: z.string(),
  dirty: z.boolean(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  size: z.number().int().nonnegative().optional()
})

// Transform action validation schema
export const TransformActionSchema = z.enum([
  'format',
  'rename', 
  'delete',
  'duplicate',
  'move',
  'create',
  'import',
  'export',
  'save'
])

// Transform request validation schema
export const TransformReqSchema = z.object({
  action: TransformActionSchema,
  fileId: z.string().optional(),
  targetPath: z.string().optional(),
  content: z.string().optional(),
  language: LanguageIdSchema.optional(),
  metadata: z.record(z.unknown()).optional()
})

// Transform response validation schema
export const TransformResSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  fileId: z.string().optional(),
  path: z.string().optional(),
  content: z.string().optional(),
  timestamp: z.number().int().positive()
})

// IPC payload schemas for Canvas operations
export const IpcCanvasSchemas = {
  // File operations
  CREATE_FILE: z.object({
    path: z.string().min(1),
    language: LanguageIdSchema,
    content: z.string().default('')
  }),
  
  UPDATE_FILE: z.object({
    fileId: z.string().min(1),
    content: z.string(),
    language: LanguageIdSchema.optional()
  }),
  
  DELETE_FILE: z.object({
    fileId: z.string().min(1)
  }),
  
  RENAME_FILE: z.object({
    fileId: z.string().min(1),
    newPath: z.string().min(1)
  }),
  
  SAVE_FILE: z.object({
    fileId: z.string().min(1),
    path: z.string().optional()
  }),
  
  IMPORT_FILE: z.object({
    sourcePath: z.string().min(1),
    targetPath: z.string().optional(),
    language: LanguageIdSchema.optional()
  }),
  
  EXPORT_FILE: z.object({
    fileId: z.string().min(1),
    targetPath: z.string().min(1)
  }),
  
  FORMAT_FILE: z.object({
    fileId: z.string().min(1),
    language: LanguageIdSchema.optional()
  }),
  
  // Canvas state operations
  OPEN_CANVAS: z.object({
    fileId: z.string().optional()
  }),
  
  CLOSE_CANVAS: z.object({}),
  
  RESIZE_CANVAS: z.object({
    widthPx: z.number().int().min(300).max(1000)
  }),
  
  TOGGLE_TREE: z.object({
    open: z.boolean().optional()
  })
} as const

// ===== PHASE 4A - CANVAS DOCUMENT SCHEMA =====

// Canvas block schema - individual content blocks within a document
export const CanvasBlockSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['text', 'code', 'image', 'diagram', 'table']),
  content: z.string(),
  language: LanguageIdSchema.optional(),
  metadata: z.record(z.unknown()).optional(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive()
})

// Canvas asset schema - external resources referenced by the document
export const CanvasAssetSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['image', 'file', 'link']),
  url: z.string().min(1),
  name: z.string().min(1),
  size: z.number().int().nonnegative().optional(),
  mimeType: z.string().optional(),
  metadata: z.record(z.unknown()).optional()
})

// CanvasDoc v1 - Document-level schema as specified in Phase 4A
export const CanvasDocV1Schema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  title: z.string().min(1),
  blocks: z.array(CanvasBlockSchema),
  assets: z.array(CanvasAssetSchema),
  updatedAt: z.number().int().positive(),
  metadata: z.record(z.unknown()).optional()
})

// Recovery payload schema for crash recovery
export const RecoveryPayloadSchema = z.object({
  docId: z.string().min(1),
  lastGoodPath: z.string().min(1),
  autosavePath: z.string().min(1),
  summary: z.string().min(1)
})

// Phase 4A IPC Canvas Document Schemas
export const IpcCanvasDocSchemas = {
  OPEN_DOC: z.object({
    docId: z.string().min(1).optional()
  }),
  
  SAVE_DOC: z.object({
    doc: CanvasDocV1Schema
  }),
  
  SAVE_AS_DOC: z.object({
    doc: CanvasDocV1Schema,
    title: z.string().min(1).optional()
  }),
  
  EXPORT_DOC: z.object({
    docId: z.string().min(1),
    format: z.enum(['canvas', 'markdown']).default('canvas')
  }),
  
  IMPORT_DOC: z.object({
    content: z.string().min(1),
    title: z.string().min(1).optional()
  })
} as const

// Type exports for runtime validation
export type LanguageIdType = z.infer<typeof LanguageIdSchema>
export type CanvasFileType = z.infer<typeof CanvasFileSchema>
export type CanvasBlockType = z.infer<typeof CanvasBlockSchema>
export type CanvasAssetType = z.infer<typeof CanvasAssetSchema>
export type CanvasDocV1Type = z.infer<typeof CanvasDocV1Schema>
export type RecoveryPayloadType = z.infer<typeof RecoveryPayloadSchema>
export type TransformActionType = z.infer<typeof TransformActionSchema>
export type TransformReqType = z.infer<typeof TransformReqSchema>
export type TransformResType = z.infer<typeof TransformResSchema>
export type IpcCanvasPayloads = {
  [K in keyof typeof IpcCanvasSchemas]: z.infer<typeof IpcCanvasSchemas[K]>
}
export type IpcCanvasDocPayloads = {
  [K in keyof typeof IpcCanvasDocSchemas]: z.infer<typeof IpcCanvasDocSchemas[K]>
}
