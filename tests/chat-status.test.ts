import { buildChatStatus, StreamInfo } from '../src/main/handlers/chat-status'

describe('chat get-status builder', () => {
  test('summarizes multiple active streams', () => {
    const m = new Map<string, StreamInfo>()
    const now = Date.now()
    m.set('s1', { id: 's1', model: 'm1', startedAt: now - 1000, active: true })
    m.set('s2', { id: 's2', model: 'm2', startedAt: now - 2000, active: true })
    const status = buildChatStatus(m)
    expect(status.activeStreams).toBe(2)
    expect(status.streams.length).toBe(2)
    expect(status.streams[0].elapsed).toBeGreaterThanOrEqual(0)
    expect(status.streams[1].elapsed).toBeGreaterThanOrEqual(0)
  })
})

