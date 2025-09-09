// Compatibility logger shim mapping to safeLogger
import { safeLogger as base } from './safeLogger'

type AnyRecord = Record<string, any>

export const logger = {
  info: (message: string, data?: AnyRecord) => base.info('CompatLogger', message, data),
  warn: (message: string, data?: AnyRecord) => base.warn('CompatLogger', message, data),
  error: (message: string, data?: AnyRecord) => base.error('CompatLogger', message, data),
  debug: (message: string, data?: AnyRecord) => base.debug('CompatLogger', message, data),
  success: (message: string, data?: AnyRecord) => base.info('CompatLogger', message, data),
  critical: (message: string, data?: AnyRecord) => base.error('CompatLogger', message, data),
  security: (message: string, data?: AnyRecord) => base.warn('CompatLogger', message, data)
}
