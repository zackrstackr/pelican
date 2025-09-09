/**
 * Validates v1 -> v2 migration for retry slice in enhancedMessageStore
 */

describe('store migration v2', () => {
  const g: any = globalThis as any
  const KEY = 'enhanced-message-store'
  beforeEach(() => {
    // Minimal localStorage mock
    if (!g.localStorage) {
      const store: Record<string, string> = {}
      g.localStorage = {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => { store[k] = v },
        removeItem: (k: string) => { delete store[k] },
        clear: () => { for (const k in store) delete store[k] }
      }
    } else {
      g.localStorage.clear()
    }
  })

  test('migrates retriedMessageIds to retriedByMessageId and preserves cooldown', async () => {
    // Simulate v1 persisted state
    const v1 = {
      state: {
        retriedMessageIds: ['a', 'b'],
        retryCooldownSec: 45,
        lastRetryAt: 12345
      },
      version: 1
    }
    g.localStorage.setItem(KEY, JSON.stringify(v1))

    const { migrateRetrySlice } = await import('../src/renderer/src/stores/retryMigration')
    const migrated = migrateRetrySlice(v1.state, 1)
    expect(migrated.retryCooldownSec).toBe(45)
    expect(migrated.lastRetryAt).toBe(12345)
    expect(migrated.retriedByMessageId['a']).toBeTruthy()
    expect(migrated.retriedByMessageId['b']).toBeTruthy()

    // Idempotence
    const migrated2 = migrateRetrySlice(migrated, 1)
    expect(migrated2.retriedByMessageId['a']).toBeTruthy()
    expect(migrated2.retriedMessageIds).toBeUndefined()
  })
})
