export function canRetry(lastRetryAt: number, cooldownSec: number, now: number = Date.now()): boolean {
  if (!cooldownSec || cooldownSec <= 0) return true
  const nextAt = (lastRetryAt || 0) + cooldownSec * 1000
  return now >= nextAt
}

export function cooldownRemainingSec(lastRetryAt: number, cooldownSec: number, now: number = Date.now()): number {
  const nextAt = (lastRetryAt || 0) + (cooldownSec || 0) * 1000
  const remaining = Math.ceil(Math.max(0, nextAt - now) / 1000)
  return remaining
}
