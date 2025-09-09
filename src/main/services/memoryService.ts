import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { log } from '../utils/safeLogger'
import { MemorySessionSchema, MemoryTurnSchema } from '../../shared/ipc-schemas'

type MemoryTurn = typeof MemoryTurnSchema extends infer T ? T extends { parse: any } ? ReturnType<T['parse']> : any : any
type MemorySession = typeof MemorySessionSchema extends infer T ? T extends { parse: any } ? ReturnType<T['parse']> : any : any

function now() { return Date.now() }

async function fsyncDirectory(dir: string) {
  try { const fd = await fs.promises.open(dir, 'r'); await fd.sync(); await fd.close() } catch {}
}

async function atomicWrite(filePath: string, data: Buffer | string): Promise<void> {
  const dir = path.dirname(filePath)
  const base = path.basename(filePath)
  const tmp = path.join(dir, `${base}.tmp-${process.pid}-${Math.random().toString(36).slice(2,8)}`)
  await fs.promises.mkdir(dir, { recursive: true })
  const fd = await fs.promises.open(tmp, 'w')
  try {
    if (typeof data === 'string') await fd.writeFile(data, { encoding: 'utf8' })
    else await fd.writeFile(data)
    await fd.sync()
  } finally {
    await fd.close()
  }
  await fs.promises.rename(tmp, filePath)
  await fsyncDirectory(dir)
}

async function readJson<T>(filePath: string): Promise<T> {
  const raw = await fs.promises.readFile(filePath, 'utf8')
  return JSON.parse(raw) as T
}

async function writeJson(filePath: string, obj: any): Promise<void> {
  await atomicWrite(filePath, JSON.stringify(obj, null, 2))
}

async function fileSize(filePath: string): Promise<number> {
  try { const st = await fs.promises.stat(filePath); return st.size } catch { return 0 }
}

export class MemoryService {
  private baseDir: string
  private sessionsDir: string
  private summariesDir: string
  private snapshotsDir: string
  private summarizeLocks = new Set<string>()
  private lastPruneAt: number | null = null
  private lastPruneRemoved: number = 0

  constructor(baseDir?: string) {
    let defaultBase: string
    try { defaultBase = path.join(app.getPath('userData'), 'memory') } catch { defaultBase = path.join(process.cwd(), 'out', 'memory') }
    this.baseDir = baseDir || defaultBase
    this.sessionsDir = path.join(this.baseDir, 'sessions')
    this.summariesDir = path.join(this.baseDir, 'summaries')
    this.snapshotsDir = path.join(this.baseDir, 'snapshots')
  }

  async ensureDirs(): Promise<void> {
    await fs.promises.mkdir(this.sessionsDir, { recursive: true })
    await fs.promises.mkdir(this.summariesDir, { recursive: true })
    await fs.promises.mkdir(this.snapshotsDir, { recursive: true })
  }

  private sessionPath(id: string) { return path.join(this.sessionsDir, `${id}.json`) }
  private snapshotPath(id: string, ts: number) { return path.join(this.snapshotsDir, `${id}.${ts}.json`) }
  private async snapshot(sessionId: string): Promise<void> {
    const p = this.sessionPath(sessionId)
    try {
      const content = await fs.promises.readFile(p)
      const snap = this.snapshotPath(sessionId, now())
      await atomicWrite(snap, content)
      // Prune old snapshots
      const files = (await fs.promises.readdir(this.snapshotsDir)).filter(f => f.startsWith(sessionId + '.')).sort()
      const obsolete = files.slice(0, Math.max(0, files.length - 3))
      await Promise.all(obsolete.map(f => fs.promises.unlink(path.join(this.snapshotsDir, f)).catch(() => {})))
    } catch {}
  }

  private async recover(sessionId: string): Promise<void> {
    // Pick newest snapshot
    try {
      const files = (await fs.promises.readdir(this.snapshotsDir)).filter(f => f.startsWith(sessionId + '.'))
      if (!files.length) return
      const sorted = files.sort((a,b)=>{
        const ta = Number(a.split('.')[1]); const tb = Number(b.split('.')[1]); return tb - ta
      })
      const newest = path.join(this.snapshotsDir, sorted[0])
      const data = await fs.promises.readFile(newest)
      await atomicWrite(this.sessionPath(sessionId), data)
    } catch {}
  }

  async createSession(model?: string): Promise<MemorySession> {
    await this.ensureDirs()
    const id = `sess_${now()}_${Math.random().toString(36).slice(2,6)}`
    const session: MemorySession = { id, createdAt: now(), updatedAt: now(), turns: [], model, version: '1' }
    await writeJson(this.sessionPath(id), session)
    return session
  }

  async getSession(id: string): Promise<MemorySession | null> {
    try {
      const obj = await readJson<MemorySession>(this.sessionPath(id))
      return MemorySessionSchema.parse(obj)
    } catch (e) {
      // Attempt recovery from snapshot
      await this.recover(id)
      try { const obj = await readJson<MemorySession>(this.sessionPath(id)); return MemorySessionSchema.parse(obj) } catch { return null }
    }
  }

  async getRecentSessions(limit = 20): Promise<Array<Pick<MemorySession,'id'|'createdAt'|'updatedAt'|'model'>>> {
    await this.ensureDirs()
    const files = await fs.promises.readdir(this.sessionsDir)
    const rows: Array<Pick<MemorySession,'id'|'createdAt'|'updatedAt'|'model'>> = []
    for (const f of files) {
      if (!f.endsWith('.json')) continue
      try {
        const obj = await readJson<MemorySession>(path.join(this.sessionsDir, f))
        rows.push({ id: obj.id, createdAt: obj.createdAt, updatedAt: obj.updatedAt, model: obj.model })
      } catch {}
    }
    return rows.sort((a,b)=>b.updatedAt - a.updatedAt).slice(0, limit)
  }

  async appendTurn(sessionId: string, turn: MemoryTurn): Promise<MemorySession> {
    await this.ensureDirs()
    const p = this.sessionPath(sessionId)
    try {
      const session = await this.getSession(sessionId)
      if (!session) throw new Error('Session not found')
      const validated = MemoryTurnSchema.parse(turn)
      session.turns.push(validated)
      session.updatedAt = now()
      // Snapshot previous before write, then write and snapshot new
      await this.snapshot(sessionId)
      await writeJson(p, session)
      await this.snapshot(sessionId)
      return session
    } catch (e) {
      log.error('MemoryService', 'appendTurn failed', e)
      throw e
    }
  }

  async summarizeIfNeeded(sessionId: string, thresholdTokens = 2000, debounceMs = 1000): Promise<boolean> {
    const s = await this.getSession(sessionId)
    if (!s) return false
    const tokens = s.turns.reduce((acc,t)=>acc+(t.tokens||Math.ceil(t.content.length/4)),0)
    if (tokens < thresholdTokens) return false
    // Debounce: check if recent summary exists
    const sumPath = path.join(this.summariesDir, `${sessionId}.json`)
    try {
      const st = await fs.promises.stat(sumPath)
      if (now() - st.mtimeMs < debounceMs) return false
    } catch {}
    if (this.summarizeLocks.has(sessionId)) return false
    this.summarizeLocks.add(sessionId)
    try {
      const summary = this.simpleSummarize(s)
      await writeJson(sumPath, { id: sessionId, at: now(), summary })
      return true
    } finally {
      this.summarizeLocks.delete(sessionId)
    }
  }

  private simpleSummarize(s: MemorySession): string {
    const max = 1000
    const text = s.turns.map(t=>`[${t.role}] ${t.content}`).join('\n')
    return text.slice(0, max) + (text.length>max?'…':'')
  }

  async exportToFile(destPath: string, extras?: any): Promise<void> {
    await this.ensureDirs()
    const sessions = await this.getRecentSessions(100000)
    const full: any[] = []
    for (const meta of sessions) {
      const s = await this.getSession(meta.id)
      if (s) full.push(s)
    }
    const payload = { version: '1', type: 'puffin-memory', sessions: full, ...(extras ? { extras } : {}) }
    await writeJson(destPath, payload)
  }

  async importFromFile(srcPath: string): Promise<{ extras?: any }> {
    const obj = await readJson<any>(srcPath)
    if (obj?.type !== 'puffin-memory') throw new Error('Invalid import manifest')
    await this.ensureDirs()
    for (const s of obj.sessions || []) {
      const parsed = MemorySessionSchema.parse(s)
      await writeJson(this.sessionPath(parsed.id), parsed)
    }
    return { extras: obj.extras }
  }

  async wipe(): Promise<void> {
    try { await fs.promises.rm(this.baseDir, { recursive: true, force: true }) } catch {}
    await this.ensureDirs()
  }

  async stats(): Promise<{ totalSessions: number; totalSizeMB: number; oldestAgeDays: number; snapshots: number }>{
    await this.ensureDirs()
    const files = (await fs.promises.readdir(this.sessionsDir)).filter(f=>f.endsWith('.json'))
    const sizes = await Promise.all(files.map(f=>fileSize(path.join(this.sessionsDir, f))))
    const totalSizeMB = sizes.reduce((a,b)=>a+b,0)/ (1024*1024)
    let oldest = now()
    for (const f of files) {
      try { const st = await fs.promises.stat(path.join(this.sessionsDir, f)); if (st.mtimeMs < oldest) oldest = st.mtimeMs } catch {}
    }
    const oldestAgeDays = files.length ? (now()-oldest)/(1000*60*60*24) : 0
    let snapshots = 0
    try { snapshots = (await fs.promises.readdir(this.snapshotsDir)).length } catch {}
    return { totalSessions: files.length, totalSizeMB, oldestAgeDays, snapshots }
  }

  async prune(opts: { maxSessions?: number; maxSizeMB?: number; maxAgeDays?: number; excludeIds?: string[] } = {}): Promise<{ removed: number; at: number }>{
    await this.ensureDirs()
    const exclude = new Set(opts.excludeIds || [])
    const files = (await fs.promises.readdir(this.sessionsDir)).filter(f=>f.endsWith('.json'))
    const metas: { id: string; path: string; mtime: number; size: number }[] = []
    for (const f of files) {
      const id = f.replace(/\.json$/, '')
      const p = path.join(this.sessionsDir, f)
      try { const st = await fs.promises.stat(p); metas.push({ id, path: p, mtime: st.mtimeMs, size: st.size }) } catch {}
    }
    metas.sort((a,b)=>a.mtime - b.mtime) // oldest first
    let removed = 0
    const at = now()

    // Age cap
    if (opts.maxAgeDays && opts.maxAgeDays > 0) {
      const cutoff = at - opts.maxAgeDays * 86400000
      for (const m of metas) {
        if (m.mtime < cutoff && !exclude.has(m.id)) {
          await fs.promises.unlink(m.path).catch(()=>{})
          removed++
        }
      }
    }

    // Recompute after deletions
    const files2 = (await fs.promises.readdir(this.sessionsDir)).filter(f=>f.endsWith('.json'))
    const metas2: { id: string; path: string; mtime: number; size: number }[] = []
    for (const f of files2) {
      const id = f.replace(/\.json$/, '')
      const p = path.join(this.sessionsDir, f)
      try { const st = await fs.promises.stat(p); metas2.push({ id, path: p, mtime: st.mtimeMs, size: st.size }) } catch {}
    }
    metas2.sort((a,b)=>a.mtime - b.mtime)

    // Count cap
    if (opts.maxSessions && metas2.length > opts.maxSessions) {
      const toRemove = metas2.filter(m=>!exclude.has(m.id)).slice(0, Math.max(0, metas2.length - opts.maxSessions))
      for (const m of toRemove) { await fs.promises.unlink(m.path).catch(()=>{}); removed++ }
    }

    // Size cap
    if (opts.maxSizeMB && opts.maxSizeMB > 0) {
      let total = 0
      const ordered = (await fs.promises.readdir(this.sessionsDir)).filter(f=>f.endsWith('.json')).map(f=>path.join(this.sessionsDir, f))
      const withSizes: { path: string; id: string; size: number; mtime: number }[] = []
      for (const p of ordered) { try { const st = await fs.promises.stat(p); total += st.size; withSizes.push({ path: p, id: path.basename(p, '.json'), size: st.size, mtime: st.mtimeMs }) } catch {} }
      withSizes.sort((a,b)=>a.mtime - b.mtime)
      const cap = opts.maxSizeMB * 1024 * 1024
      for (const m of withSizes) {
        if (total <= cap) break
        if (exclude.has(m.id)) continue
        await fs.promises.unlink(m.path).catch(()=>{})
        total -= m.size
        removed++
      }
    }

    this.lastPruneAt = at
    this.lastPruneRemoved = removed
    return { removed, at }
  }

  getLastPruneInfo() { return { lastRunAt: this.lastPruneAt, removedSessions: this.lastPruneRemoved } }
}

export const memoryService = new MemoryService()
