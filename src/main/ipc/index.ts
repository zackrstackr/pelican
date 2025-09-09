// IPC Module Exports
export * from './chromaHandlers'
export { registerCanvasWorkspaceHandlers } from './canvasHandlers'

// Re-export for compatibility
export { chromaHandlers } from './chromaHandlers'

// Standard IPC envelope (Phase 1)
export type StandardIpcEnvelope<T = any> = {
  type: 'success' | 'error'
  code: string
  message: string
  data?: T
  traceId: string
  // Back-compat flags for Phase 0 callers
  success?: boolean
  error?: string
}

export function buildSuccessEnvelope<T = any>(data?: T, message = 'ok', code = 'OK'): StandardIpcEnvelope<T> {
  const traceId = safeTraceId()
  return {
    type: 'success',
    code,
    message,
    data,
    traceId,
    success: true
  }
}

export function buildErrorEnvelope<T = any>(message: string, code = 'ERROR', data?: T): StandardIpcEnvelope<T> {
  const traceId = safeTraceId()
  return {
    type: 'error',
    code,
    message,
    data,
    traceId,
    success: false,
    error: message
  }
}

function safeTraceId(): string {
  try {
    const { randomUUID } = require('crypto') as typeof import('crypto')
    return randomUUID()
  } catch {
    return `trace_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  }
}
