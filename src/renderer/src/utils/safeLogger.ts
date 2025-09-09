// Minimal renderer-safe logger utilities to avoid build-time import errors
export const safeInfo = (...args: any[]) => console.log('[Renderer]', ...args)
export const safeWarn = (...args: any[]) => console.warn('[Renderer]', ...args)
export const safeError = (...args: any[]) => console.error('[Renderer]', ...args)

