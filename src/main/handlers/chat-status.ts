export type StreamInfo = { id: string; model: string; startedAt: number; active: boolean }

export function buildChatStatus(streams: Map<string, StreamInfo>) {
  const now = Date.now()
  const list = Array.from(streams.values()).map(s => ({ id: s.id, model: s.model, startedAt: s.startedAt, elapsed: now - s.startedAt }))
  return { activeStreams: list.length, streams: list }
}

