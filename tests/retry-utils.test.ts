import { canRetry } from '../src/renderer/src/stores/retryUtils'

describe('retry cooldown', () => {
  test('allows retry when cooldown elapsed', () => {
    const last = 1000
    const now = 1000 + 31_000
    expect(canRetry(last, 30, now)).toBe(true)
  })
  test('blocks retry when within cooldown', () => {
    const last = 1000
    const now = 1000 + 10_000
    expect(canRetry(last, 30, now)).toBe(false)
  })
})

