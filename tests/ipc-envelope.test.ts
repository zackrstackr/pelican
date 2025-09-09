import { buildErrorEnvelope, buildSuccessEnvelope } from '../src/main/ipc'

describe('Standard IPC envelope', () => {
  test('buildSuccessEnvelope returns standard shape with traceId', () => {
    const env = buildSuccessEnvelope({ ok: true }, 'ok', 'OK')
    expect(env).toMatchObject({ type: 'success', code: 'OK', message: 'ok' })
    expect(env.traceId && typeof env.traceId === 'string').toBe(true)
    expect(env.data).toEqual({ ok: true })
  })

  test('buildErrorEnvelope returns standard error shape with traceId', () => {
    const env = buildErrorEnvelope('Bad request', 'BAD_REQUEST')
    expect(env).toMatchObject({ type: 'error', code: 'BAD_REQUEST', message: 'Bad request' })
    expect(env.traceId && typeof env.traceId === 'string').toBe(true)
  })
})

