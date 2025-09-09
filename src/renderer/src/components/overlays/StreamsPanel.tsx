import React, { useEffect, useState } from 'react'

type StreamMeta = { id: string; model: string; startedAt: number; elapsed: number; lastActivityAt: number; chunks: number; bytesSent: number }

export default function StreamsPanel(): JSX.Element | null {
  const [streams, setStreams] = useState<StreamMeta[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    let mounted = true
    const tick = async () => {
      try {
        const res = await (window as any).api?.getStatus?.()
        const data = res?.data || res
        if (mounted && data?.streams) {
          setStreams(data.streams)
          setActive(data.activeStreams || data.streams.length)
        }
      } catch {}
    }
    tick()
    const id = setInterval(tick, 500)
    return () => { mounted = false; clearInterval(id) }
  }, [])

  if (!import.meta.env.DEV) return null
  return (
    <div className="fixed bottom-3 right-3 z-50 bg-background/80 border rounded-md p-3 shadow-lg w-[320px]">
      <div className="text-sm font-medium mb-2">Streams ({active})</div>
      <div className="space-y-1 max-h-[200px] overflow-auto">
        {streams.map(s => (
          <div key={s.id} className="flex items-center justify-between text-xs">
            <div className="truncate max-w-[160px]">{s.model}</div>
            <div>{Math.floor(s.elapsed/1000)}s</div>
            <button className="text-red-400 hover:text-red-300" onClick={() => (window as any).api?.abort?.(s.id)}>Abort</button>
          </div>
        ))}
        {!streams.length && <div className="text-xs text-muted">No active streams</div>}
      </div>
    </div>
  )
}

