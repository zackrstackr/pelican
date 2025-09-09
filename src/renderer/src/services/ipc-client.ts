/**
 * ipc-client.ts (Phase 2)
 * Strict IPC envelope client for renderer. Centralizes invoke + envelope parsing.
 */

export type StandardIpcEnvelope<T = any> = {
  type: 'success' | 'error'
  code: string
  message: string
  data?: T
  traceId: string
}

function isStandardEnvelope(x: any): x is StandardIpcEnvelope<any> {
  return x && typeof x === 'object' && (x.type === 'success' || x.type === 'error') && typeof x.code === 'string'
}

function isLegacyEnvelope(x: any): x is { success: boolean; data?: any; error?: string } {
  return x && typeof x === 'object' && typeof x.success === 'boolean'
}

export class IpcClient {
  async invoke<T = any>(channel: string, ...args: any[]): Promise<T> {
    const raw = await (window as any).api?.invoke?.(channel, ...args)

    if (isStandardEnvelope(raw)) {
      if (raw.type === 'success') return raw.data as T
      const err = new Error(raw.message || 'IPC error')
      ;(err as any).code = raw.code
      ;(err as any).traceId = raw.traceId
      throw err
    }

    // Back-compat handling: unwrap legacy { success, data, error }
    if (isLegacyEnvelope(raw)) {
      if (raw.success) return (raw as any).data as T
      const err = new Error(raw.error || 'IPC error')
      ;(err as any).code = 'LEGACY_ERROR'
      throw err
    }

    // Unknown shape
    return raw as T
  }
}

export const ipcClient = new IpcClient()

