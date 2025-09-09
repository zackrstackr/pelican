import React, { useEffect, useMemo, useState } from 'react'

type SessionMeta = { id: string; createdAt: number; updatedAt: number; model?: string }

export default function MemoryManager(): JSX.Element {
  const [sessions, setSessions] = useState<SessionMeta[]>([])
  const [query, setQuery] = useState('')
  const [stats, setStats] = useState<any>(null)

  const filtered = useMemo(() => {
    if (!query) return sessions
    const q = query.toLowerCase()
    return sessions.filter(s => s.id.toLowerCase().includes(q) || (s.model||'').toLowerCase().includes(q))
  }, [sessions, query])

  useEffect(() => {
    const load = async () => {
      try {
        const res = await (window as any).api?.memory?.list?.(100)
        const data = res?.data || res
        if (Array.isArray(data)) setSessions(data)
        const st = await (window as any).api?.memory?.stats?.()
        setStats(st?.data || st)
      } catch {}
    }
    load()
  }, [])

  const exportAll = async () => {
    try {
      const dest = (window as any).prompt('Export destination path', 'memory-export.json')
      if (!dest) return
      // Include retry slice in export extras
      const store = (window as any).zustandEnhancedMessageStore?.getState?.() || (await import('@/stores/enhancedMessageStore')).useEnhancedMessageStore.getState()
      const extras = {
        retryState: {
          retriedByMessageId: store.retriedByMessageId || {},
          lastRetryAt: store.lastRetryAt || null,
          retryCooldownSec: store.retryCooldownSec || 30
        }
      }
      await (window as any).api?.memory?.export?.({ destPath: dest, extras })
      alert('Exported to ' + dest)
    } catch (e) { alert('Export failed: ' + (e as any)?.message) }
  }

  const importAll = async () => {
    try {
      const src = (window as any).prompt('Import source path', 'memory-export.json')
      if (!src) return
      const res = await (window as any).api?.memory?.import?.(src)
      const data = res?.data || res
      const extras = data?.extras
      if (extras?.retryState) {
        try {
          const store = (await import('@/stores/enhancedMessageStore')).useEnhancedMessageStore.getState()
          // Hydrate retry slice
          const { retriedByMessageId, lastRetryAt, retryCooldownSec } = extras.retryState
          ;(await import('@/stores/enhancedMessageStore')).useEnhancedMessageStore.setState({ retriedByMessageId: retriedByMessageId || {}, lastRetryAt: (typeof lastRetryAt === 'number'||lastRetryAt===null)? lastRetryAt : null, retryCooldownSec: typeof retryCooldownSec==='number'? retryCooldownSec : 30 })
        } catch {}
      }
      alert('Import completed')
    } catch (e) { alert('Import failed: ' + (e as any)?.message) }
  }

  const wipeAll = async () => {
    if (!confirm('Wipe all sessions?')) return
    await (window as any).api?.memory?.wipe?.()
    setSessions([]); setStats(null)
  }

  const pruneNow = async () => {
    try {
      const res = await (window as any).api?.memory?.prune?.({ maxSessions: 100 })
      alert('Pruned: ' + JSON.stringify(res?.data || res))
    } catch (e) { alert('Prune failed: ' + (e as any)?.message) }
  }

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-3">
        <input className="border rounded px-2 py-1 text-sm" placeholder="Search sessions" value={query} onChange={e=>setQuery(e.target.value)} />
        <div className="flex gap-2">
          <button className="btn" onClick={exportAll}>Export</button>
          <button className="btn" onClick={importAll}>Import</button>
          <button className="btn" onClick={wipeAll}>Wipe</button>
          <button className="btn" onClick={pruneNow}>Prune Now</button>
        </div>
      </div>
      <div className="text-xs mb-2">
        <span className="mr-2">Sessions: {stats?.totalSessions ?? '-'}</span>
        <span className="mr-2">Size: {stats?.totalSizeMB?.toFixed?.(2) ?? '-'} MB</span>
        <span className="mr-2">Oldest: {stats?.oldestAgeDays?.toFixed?.(1) ?? '-'}d</span>
        <span className="mr-2">Snapshots: {stats?.snapshots ?? '-'}</span>
        {stats?.prune && <span className="mr-2">Prune last: {stats.prune.lastRunAt ? new Date(stats.prune.lastRunAt).toLocaleString() : 'never'} (removed {stats.prune.removedSessions || 0})</span>}
      </div>
      <div className="border rounded">
        {filtered.map(s => (
          <div key={s.id} className="flex items-center justify-between px-3 py-2 border-b text-sm">
            <div className="truncate max-w-[60%]">{s.id}</div>
            <div className="text-[11px]">{s.model || ''}</div>
            <div className="text-[11px]">{new Date(s.updatedAt).toLocaleString()}</div>
          </div>
        ))}
        {!filtered.length && <div className="px-3 py-6 text-center text-xs text-muted">No sessions</div>}
      </div>
    </div>
  )
}
