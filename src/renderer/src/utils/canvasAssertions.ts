/**
 * CANVAS ASSERTIONS - Development-time validation for canvas operations
 * 
 * Provides type-safe assertions and validation for canvas state consistency.
 * Only active in development mode to prevent performance impact in production.
 */

interface ValidationRule<T> {
  name: string
  validator: (value: T) => boolean
  message: string
}

class CanvasAssertions {
  private enabled: boolean = import.meta.env.DEV

  /**
   * Assert that a condition is true, with helpful error context
   */
  assert(condition: boolean, message: string, context?: Record<string, any>): asserts condition {
    if (!this.enabled) return

    if (!condition) {
      console.error(`[Canvas Assertion Failed] ${message}`, context)
      throw new Error(`Canvas assertion failed: ${message}`)
    }
  }

  /**
   * Validate canvas file path format
   */
  validateFilePath(path: string): void {
    if (!this.enabled) return

    this.assert(typeof path === 'string', 'File path must be a string', { path })
    this.assert(path.length > 0, 'File path cannot be empty', { path })
    this.assert(!path.startsWith('/'), 'Canvas paths should be relative', { path })
    this.assert(!path.includes('..'), 'Canvas paths should not escape workspace', { path })
  }

  /**
   * Validate canvas store state consistency
   */
  validateStoreState(state: any): void {
    if (!this.enabled) return

    this.assert(state !== null && state !== undefined, 'Canvas store state cannot be null/undefined')
    
    if (state.currentFile) {
      this.validateFilePath(state.currentFile)
    }

    if (state.files) {
      this.assert(Array.isArray(state.files) || typeof state.files === 'object', 
        'Canvas files must be array or object', { filesType: typeof state.files })
    }
  }

  /**
   * Validate Monaco editor integration
   */
  validateMonacoEditor(editor: any): void {
    if (!this.enabled) return

    this.assert(editor !== null, 'Monaco editor instance cannot be null')
    this.assert(typeof editor.getValue === 'function', 'Editor must have getValue method')
    this.assert(typeof editor.setValue === 'function', 'Editor must have setValue method')
  }

  /**
   * Validate IPC operation parameters
   */
  validateIPCParams(operation: string, params: any): void {
    if (!this.enabled) return

    this.assert(typeof operation === 'string', 'IPC operation must be string', { operation })
    this.assert(operation.length > 0, 'IPC operation cannot be empty', { operation })
    
    // Validate common canvas operations
    if (operation.includes('canvas:save') && params) {
      this.assert(params.path, 'Canvas save operation requires path', params)
      this.assert(params.content !== undefined, 'Canvas save operation requires content', params)
    }
  }

  /**
   * Performance assertion - warn about slow operations
   */
  assertPerformance(operation: string, duration: number, threshold = 100): void {
    if (!this.enabled) return

    if (duration > threshold) {
      console.warn(`[Canvas Performance] ${operation} took ${duration}ms (threshold: ${threshold}ms)`)
    }

    // Fail in development if operation is extremely slow
    this.assert(duration < threshold * 10, 
      `Canvas operation ${operation} is too slow: ${duration}ms`, 
      { operation, duration, threshold })
  }

  /**
   * Generic validation with custom rules
   */
  validate<T>(value: T, rules: ValidationRule<T>[]): void {
    if (!this.enabled) return

    for (const rule of rules) {
      this.assert(rule.validator(value), rule.message, { rule: rule.name, value })
    }
  }
}

// Export singleton instance
export const canvasAssertions = new CanvasAssertions()

// Convenience methods for common assertions
export const assertCanvasPath = (path: string) => canvasAssertions.validateFilePath(path)
export const assertStoreState = (state: any) => canvasAssertions.validateStoreState(state)  
export const assertMonacoEditor = (editor: any) => canvasAssertions.validateMonacoEditor(editor)
export const assertIPCParams = (operation: string, params: any) => canvasAssertions.validateIPCParams(operation, params)

// Development-only global access
if (import.meta.env.DEV) {
  (window as any).__canvasAssertions = canvasAssertions
  console.log('🔧 Canvas assertions available at window.__canvasAssertions')
}

export default canvasAssertions