// src/main/log.ts - Production-safe logger to prevent EPIPE crashes
import fs from 'node:fs'
import path from 'node:path'
import { Console } from 'node:console'
import { app } from 'electron'

let fileConsole: Console | null = null
let originalConsole: any = {}

function createFileLogger(): Console | null {
  try {
    const logDir = app.getPath('logs')
    const logFile = path.join(logDir, 'puffin.log')
    
    // Ensure directory exists
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true })
    }
    
    // Open write stream
    const stream = fs.createWriteStream(logFile, { flags: 'a' })
    
    // Handle stream errors
    stream.on('error', (err: any) => {
      if (err.code === 'EPIPE') return // Ignore broken pipe
      
      // Only log to original stderr in dev
      if (!app.isPackaged) {
        try {
          process.stderr.write(`[log] Stream error: ${err.message}\n`)
        } catch {}
      }
    })
    
    // Create file console
    return new Console({ stdout: stream, stderr: stream })
  } catch (error) {
    // Fallback: don't crash if file logger setup fails
    return null
  }
}

function safeConsoleCall(method: string, ...args: any[]) {
  try {
    if (fileConsole && app.isPackaged) {
      // In production, use file logger
      const fn = (fileConsole as any)[method] || fileConsole.log
      fn.apply(fileConsole, args)
    } else {
      // In development, use original console but with error protection
      const originalFn = originalConsole[method] || originalConsole.log
      if (originalFn) {
        originalFn.apply(console, args)
      }
    }
  } catch (error: any) {
    // Swallow EPIPE and any other console errors completely
    if (error?.code !== 'EPIPE' && !app.isPackaged) {
      // Only report non-EPIPE errors in development
      try {
        process.stderr.write(`[safe-console] Error in ${method}: ${error.message}\n`)
      } catch {}
    }
  }
}

export function installMainLogger(): void {
  // Store original console methods before we replace them
  originalConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    debug: console.debug
  }
  
  // Create file logger
  fileConsole = createFileLogger()
  
  // Guard stdout/stderr from EPIPE - MORE AGGRESSIVE
  if (process.stdout) {
    process.stdout.on('error', () => {})
    // Replace the write method to be extra safe
    const originalStdoutWrite = process.stdout.write
    process.stdout.write = function(...args: any[]) {
      try {
        return originalStdoutWrite.apply(this, args)
      } catch (error: any) {
        if (error?.code === 'EPIPE') return true
        throw error
      }
    }
  }
  
  if (process.stderr) {
    process.stderr.on('error', () => {})
    // Replace the write method to be extra safe
    const originalStderrWrite = process.stderr.write
    process.stderr.write = function(...args: any[]) {
      try {
        return originalStderrWrite.apply(this, args)
      } catch (error: any) {
        if (error?.code === 'EPIPE') return true
        throw error
      }
    }
  }
  
  // Replace ALL console methods - AGGRESSIVE REPLACEMENT
  console.log = (...args: any[]) => safeConsoleCall('log', ...args)
  console.info = (...args: any[]) => safeConsoleCall('info', ...args)
  console.warn = (...args: any[]) => safeConsoleCall('warn', ...args)
  console.error = (...args: any[]) => safeConsoleCall('error', ...args)
  console.debug = (...args: any[]) => safeConsoleCall('debug', ...args)
  
  // Also replace console.dir, console.table, etc.
  console.dir = (...args: any[]) => safeConsoleCall('log', ...args)
  console.table = (...args: any[]) => safeConsoleCall('log', ...args)
  console.trace = (...args: any[]) => safeConsoleCall('log', ...args)
  console.time = (...args: any[]) => safeConsoleCall('log', ...args)
  console.timeEnd = (...args: any[]) => safeConsoleCall('log', ...args)
  
  // Log initialization (using our safe method)
  safeConsoleCall('info', '[log] Production-safe logger installed, EPIPE protection active')
}
