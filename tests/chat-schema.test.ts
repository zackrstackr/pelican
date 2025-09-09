import { z } from 'zod'
import { ChatRequestSchema } from '../src/shared/ipc-schemas'

describe('ChatRequestSchema validation', () => {
  test('rejects invalid payloads', () => {
    const bad: any = { message: '', model: '' }
    expect(() => ChatRequestSchema.parse(bad)).toThrow(z.ZodError)
  })
})

