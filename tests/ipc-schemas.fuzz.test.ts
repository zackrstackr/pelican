import { z } from 'zod'
import {
  ContextSearchRequestSchema,
  FileInfoSchema,
  isAllowedChannel,
} from '../src/shared/ipc-schemas'

describe('IPC schema fuzz (invalid payload rejection)', () => {
  test('ContextSearchRequestSchema rejects wrong types', () => {
    const bad: any = { query: 123, topK: 'ten' }
    expect(() => ContextSearchRequestSchema.parse(bad)).toThrow(z.ZodError)
  })

  test('FileInfoSchema requires required fields', () => {
    const bad: any = { name: 'x' }
    expect(() => FileInfoSchema.parse(bad)).toThrow(z.ZodError)
  })

  test('Channel guard denies unknown prefixes', () => {
    expect(isAllowedChannel('evil:run')).toBe(false)
    expect(isAllowedChannel('chat:with-ai')).toBe(true)
  })
})
