import { mapServiceHealth } from '../src/main/utils/health'

describe('mapServiceHealth', () => {
  test('ok when healthy and low latency', () => {
    expect(mapServiceHealth(true, 500)).toBe('ok')
  })
  test('degraded when healthy and high latency', () => {
    expect(mapServiceHealth(true, 2000)).toBe('degraded')
  })
  test('offline when not healthy', () => {
    expect(mapServiceHealth(false, 10)).toBe('offline')
  })
})

