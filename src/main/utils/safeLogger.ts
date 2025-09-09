// src/main/utils/safeLogger.ts - Safer logging utility for hot paths
import { app } from 'electron'

type LogLevel = 'info' | 'warn' | 'error' | 'debug'

interface LogEntry {
  level: LogLevel
  component: string
  message: string
  data?: any
}

/**
 * Safe logger that won't crash on EPIPE and avoids flooding in hot paths
 */
export class SafeLogger {
  private static instance: SafeLogger
  private isProduction: boolean | null = null
  private logCounts = new Map<string, number>()
  private lastLogTime = new Map<string, number>()
  
  private getIsProduction(): boolean {
    // Lazy initialization of isProduction to avoid EPIPE errors during startup
    if (this.isProduction !== null) {
      return this.isProduction;
    }
    
    try {
      this.isProduction = app.isPackaged;
    } catch (error) {
      // Fallback to NODE_ENV or false if app is not initialized
      this.isProduction = process.env.NODE_ENV === 'production';
    }
    
    return this.isProduction!;
  }
  
  constructor() {
    // Don't access app.isPackaged in constructor to avoid EPIPE errors
    // Will be lazily initialized when needed
  }
  
  static getInstance(): SafeLogger {
    if (!SafeLogger.instance) {
      SafeLogger.instance = new SafeLogger()
    }
    return SafeLogger.instance
  }

  private shouldLog(key: string, intervalMs = 1000): boolean {
    if (!this.getIsProduction()) return true // Always log in dev
    
    try {
      const now = Date.now()
      const lastTime = this.lastLogTime.get(key) || 0
      
      if (now - lastTime > intervalMs) {
        this.lastLogTime.set(key, now)
        return true
      }
      return false
    } catch (error) {
      // If there's any error in the logging logic, default to not logging
      // to prevent EPIPE errors in production
      return false
    }
  }

  private safeConsole(level: LogLevel, ...args: any[]): void {
    try {
      // Use dynamic console access to ensure we get the EPIPE-protected methods
      // instead of capturing references to original methods at module load time
      const consoleObj = console // Get current console object
      
      switch (level) {
        case 'error':
          consoleObj.error(...args)
          break
        case 'warn':
          consoleObj.warn(...args)
          break
        case 'debug':
          if (!this.getIsProduction()) consoleObj.log(...args)
          break
        default:
          consoleObj.log(...args)
      }
    } catch (error: any) {
      // Swallow EPIPE and other console errors
      // Additional safety net in case EPIPE protection fails
      if (error?.code === 'EPIPE') return
    }
  }

  // Rate-limited logging for hot paths
  logThrottled(component: string, message: string, data?: any, intervalMs = 1000): void {
    const key = `${component}:${message}`
    if (this.shouldLog(key, intervalMs)) {
      this.safeConsole('info', `[${component}]`, message, data || '')
    }
  }

  // Standard logging methods
  info(component: string, message: string, data?: any): void {
    this.safeConsole('info', `[${component}]`, message, data || '')
  }

  warn(component: string, message: string, data?: any): void {
    this.safeConsole('warn', `[${component}]`, message, data || '')
  }

  error(component: string, message: string, error?: any): void {
    this.safeConsole('error', `[${component}]`, message, error || '')
  }

  debug(component: string, message: string, data?: any): void {
    this.safeConsole('debug', `[${component}]`, message, data || '')
  }

  // Minimal one-liner for critical paths
  minimal(level: LogLevel, component: string, phase: string, id?: string): void {
    if (this.shouldLog(`${component}:${phase}`, 5000)) {
      this.safeConsole(level, `[${component}]`, { phase, id })
    }
  }
}

// Singleton instance
export const safeLogger = SafeLogger.getInstance()

// Convenience functions for common use
export const log = {
  info: (component: string, message: string, data?: any) => safeLogger.info(component, message, data),
  warn: (component:string, message: string, data?: any) => safeLogger.warn(component, message, data),
  error: (component: string, message: string, error?: any) => safeLogger.error(component, message, error),
  debug: (component: string, message: string, data?: any) => safeLogger.debug(component, message, data),
  throttled: (component: string, message: string, data?: any) => safeLogger.logThrottled(component, message, data),
  minimal: (component: string, phase: string, id?: string) => safeLogger.minimal('info', component, phase, id)
}

// Compatibility shim for legacy imports from phase 2
export const safeLog = (...args: any[]) => safeLogger.info('legacy', args.join(' '));
export const safeError = (...args: any[]) => safeLogger.error('legacy', args.join(' '));
export const safeWarn = (...args: any[]) => safeLogger.warn('legacy', args.join(' '));
export const safeInfo = (...args: any[]) => safeLogger.info('legacy', args.join(' '));
