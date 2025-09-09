// EPIPE Protection for Preload Process
import { log } from '../main/utils/safeLogger'

export function installPreloadEPIPEProtection(): void {
  // Handle EPIPE errors in preload context
  process.on('uncaughtException', (error) => {
    if ((error as any)?.code === 'EPIPE') {
      log.info('PreloadEPIPE', '$1')
      return // Don't crash on EPIPE
    }
    throw error // Re-throw other errors
  })

  process.on('unhandledRejection', (reason, promise) => {
    log.info('PreloadEPIPE', '$1')
  })

  log.info('PreloadEPIPE', '$1')
}

// Auto-install protection
installPreloadEPIPEProtection()
