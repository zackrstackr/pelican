// src/shared/ipc-schemas.ts - Centralized IPC validation + channel guard
import { z } from 'zod'

// Re-export canonical schemas from the API types to avoid drift
export {
  // Result envelope
  ResultEnvelopeSchema,
  type ResultEnvelope,
  // Chat
  ChatRequestSchema,
  // Filesystem
  FileInfoSchema,
  // Context
  ContextIndexRequestSchema,
  ContextRemoveRequestSchema,
  ContextSearchRequestSchema,
  ContextSearchResponseSchema,
  // Memory
  MemoryStatsSchema,
  MemorySearchResultSchema,
  // Models
  ModelSchema,
  // Agents/Plugins
  AgentSchema,
  PluginSchema,
} from '../types/api'

// Guard: allowed channel prefixes (domain:method)
export const ALLOWED_CHANNEL_PREFIXES = [
  'chat',
  'models',
  'memory',
  'fs',
  'canvas',
  'context',
  'agents',
  'plugins',
  'tools',
  'system',
  'phase3-system'
] as const

export type AllowedPrefix = typeof ALLOWED_CHANNEL_PREFIXES[number]

export function isAllowedChannel(channel: string): boolean {
  const idx = channel.indexOf(':')
  if (idx <= 0) return false
  const prefix = channel.slice(0, idx)
  return (ALLOWED_CHANNEL_PREFIXES as readonly string[]).includes(prefix)
}

// Minimal generic success/error schemas for uniform validation where needed
export const GenericSuccessSchema = z.object({ success: z.literal(true) })
export const GenericErrorSchema = z.object({ success: z.literal(false), error: z.string() })
export const ResultUnionSchema = z.union([GenericSuccessSchema, GenericErrorSchema])

// =============================
// Memory session schemas
// =============================
export const MemoryTurnSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1),
  createdAt: z.number().int(),
  tokens: z.number().int().optional(),
  traceId: z.string().optional(),
  metadata: z.record(z.any()).optional(),
})

export const MemorySessionSchema = z.object({
  id: z.string().min(1),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  turns: z.array(MemoryTurnSchema),
  summary: z.string().optional(),
  model: z.string().optional(),
  version: z.string().default('1')
})

export const MemoryStatsSchemaV2 = z.object({
  totalSessions: z.number().int(),
  totalSizeMB: z.number(),
  oldestAgeDays: z.number(),
  pendingSummaries: z.number().int().optional(),
  snapshots: z.number().int().optional()
})

// =============================
// Settings schema
// =============================
export const SettingsSchema = z.object({
  activeModel: z.string().min(1).optional(),
  memory: z.object({
    maxSessions: z.number().int().min(1).default(100),
    summarizeThreshold: z.number().int().min(0).default(2000),
    version: z.string().default('1')
  }).default({ maxSessions: 100, summarizeThreshold: 2000, version: '1' })
})
