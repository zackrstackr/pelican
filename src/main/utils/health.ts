export type HealthStatus = 'ok' | 'degraded' | 'offline'

// Thresholds (can be overridden via env)
export const DEGRADED_LATENCY_MS = Number(process.env.DEGRADED_LATENCY_MS || 1500)

export function mapServiceHealth(healthy: boolean, latency?: number): HealthStatus {
  if (!healthy) return 'offline'
  if (typeof latency === 'number' && latency > DEGRADED_LATENCY_MS) return 'degraded'
  return 'ok'
}
