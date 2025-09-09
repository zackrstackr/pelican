export type RetryPersisted = {
  state: any
  version: number
}

export function migrateRetrySlice(persisted: any, from: number): any {
  const s: any = { ...persisted }
  if (from < 2) {
    if (Array.isArray(s.retriedMessageIds)) {
      s.retriedByMessageId = s.retriedByMessageId || {}
      for (const id of s.retriedMessageIds) s.retriedByMessageId[id] = true
      delete s.retriedMessageIds
    }
    if (typeof s.lastRetryAt === 'undefined') s.lastRetryAt = null
    if (typeof s.retryCooldownSec !== 'number') s.retryCooldownSec = 30
  }
  return s
}

