import { MemoryService } from '../src/main/services/memoryService'
import * as fs from 'fs'
import * as path from 'path'

function tmpdir() {
  const d = path.join(process.cwd(), 'out', 'test-memory-' + Math.random().toString(36).slice(2,8))
  fs.mkdirSync(d, { recursive: true })
  return d
}

describe('MemoryService atomic write and recovery', () => {
  test('append and recover from snapshot', async () => {
    const dir = tmpdir()
    const svc = new MemoryService(dir)
    const s = await svc.createSession('dummy')
    await svc.appendTurn(s.id, { role: 'user', content: 'hello', createdAt: Date.now() })
    // Corrupt file
    const p = path.join(dir, 'sessions', `${s.id}.json`)
    fs.writeFileSync(p, '{bad-json', 'utf8')
    const recovered = await svc.getSession(s.id)
    expect(recovered).not.toBeNull()
    expect(recovered?.turns.length).toBeGreaterThan(0)
  })
})

