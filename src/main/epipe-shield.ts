// src/main/epipe-shield.ts - Ultra-aggressive EPIPE protection
// This module provides the strongest possible protection against EPIPE errors

let isShieldActive = false

export function activateEPIPEShield() {
  if (isShieldActive) return
  isShieldActive = true

  function safeWrite(method: string, ...args: any[]) {
    try {
      // In production/packaged mode, suppress all console output
      if (process.env.NODE_ENV === 'production' || (process as any).pkg) {
        return // Suppress in production
      }
      
      // In development, write to stderr directly to bypass console entirely
      // This avoids any potential EPIPE issues with console redirection
      const message = args.map(arg => 
        typeof arg === 'string' ? arg : 
        typeof arg === 'object' ? JSON.stringify(arg, null, 2) : 
        String(arg)
      ).join(' ')
      
      const prefix = method === 'error' ? '[ERROR]' : method === 'warn' ? '[WARN]' : '[LOG]'
      const output = `${prefix} ${message}\n`
      
      // Write directly to stderr, which is more stable than stdout
      if (process.stderr && typeof process.stderr.write === 'function') {
        try {
          process.stderr.write(output)
        } catch (error: any) {
          // If stderr fails, fail silently - don't risk another EPIPE
        }
      }
    } catch (error: any) {
      // Completely ignore all errors including EPIPE
    }
  }

  // Replace ALL console methods with safe versions that bypass the console object entirely
  console.log = (...args: any[]) => safeWrite('log', ...args)
  console.info = (...args: any[]) => safeWrite('info', ...args)
  console.warn = (...args: any[]) => safeWrite('warn', ...args)
  console.error = (...args: any[]) => safeWrite('error', ...args)
  console.debug = (...args: any[]) => safeWrite('debug', ...args)
  console.trace = (...args: any[]) => safeWrite('trace', ...args)
  console.dir = (...args: any[]) => safeWrite('dir', ...args)
  console.table = (...args: any[]) => safeWrite('table', ...args)
  console.time = (...args: any[]) => safeWrite('time', ...args)
  console.timeEnd = (...args: any[]) => safeWrite('timeEnd', ...args)
  console.timeLog = (...args: any[]) => safeWrite('timeLog', ...args)
  console.assert = (...args: any[]) => safeWrite('assert', ...args)
  console.count = (...args: any[]) => safeWrite('count', ...args)
  console.countReset = (...args: any[]) => safeWrite('countReset', ...args)
  console.group = (...args: any[]) => safeWrite('group', ...args)
  console.groupCollapsed = (...args: any[]) => safeWrite('groupCollapsed', ...args)
  console.groupEnd = (...args: any[]) => safeWrite('groupEnd', ...args)
  console.clear = (...args: any[]) => safeWrite('clear', ...args)

  // Override process.stdout and process.stderr write methods
  if (process.stdout && typeof process.stdout.write === 'function') {
    const originalStdoutWrite = process.stdout.write.bind(process.stdout)
    process.stdout.write = function(chunk: any, encoding?: any, callback?: any) {
      try {
        return originalStdoutWrite(chunk, encoding, callback)
      } catch (error: any) {
        if (error?.code === 'EPIPE') {
          // Return true to indicate "success" even though we didn't write
          if (typeof callback === 'function') callback()
          return true
        }
        throw error
      }
    }
  }

  if (process.stderr && typeof process.stderr.write === 'function') {
    const originalStderrWrite = process.stderr.write.bind(process.stderr)
    process.stderr.write = function(chunk: any, encoding?: any, callback?: any) {
      try {
        return originalStderrWrite(chunk, encoding, callback)
      } catch (error: any) {
        if (error?.code === 'EPIPE') {
          // Return true to indicate "success" even though we didn't write
          if (typeof callback === 'function') callback()
          return true
        }
        throw error
      }
    }
  }

  // Add error handlers
  if (process.stdout) {
    process.stdout.on('error', (err: any) => {
      if (err.code !== 'EPIPE') {
        // Only log non-EPIPE errors, and do it safely
        try {
          process.stderr.write(`stdout error: ${err.message}\n`)
        } catch {}
      }
    })
  }

  if (process.stderr) {
    process.stderr.on('error', (err: any) => {
      // For stderr errors, we can't really log anywhere, so just ignore
    })
  }
}
