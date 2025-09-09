/**
 * CANVAS TELEMETRY - Performance and usage analytics for canvas operations
 * 
 * Tracks canvas performance, user interactions, and system health.
 * Data stays local unless user explicitly opts into telemetry sharing.
 */

interface TelemetryEvent {
  event: string
  timestamp: number
  data?: Record<string, any>
  sessionId: string
}

interface PerformanceMetric {
  operation: string
  duration: number
  timestamp: number
  metadata?: Record<string, any>
}

class CanvasTelemetry {
  private events: TelemetryEvent[] = []
  private metrics: PerformanceMetric[] = []
  private sessionId: string = Math.random().toString(36).substring(7)
  private maxEvents = 1000 // Prevent memory leaks

  /**
   * Track user interactions with canvas
   */
  trackEvent(event: string, data?: Record<string, any>): void {
    if (this.events.length >= this.maxEvents) {
      this.events.shift() // Remove oldest event
    }

    const evt: TelemetryEvent = {
      event,
      timestamp: Date.now(),
      sessionId: this.sessionId
    }
    if (data !== undefined) {
      (evt as any).data = data
    }
    this.events.push(evt)
  }

  /**
   * Track performance metrics
   */
  trackPerformance(operation: string, duration: number, metadata?: Record<string, any>): void {
    if (this.metrics.length >= this.maxEvents) {
      this.metrics.shift()
    }

    const metric: PerformanceMetric = {
      operation,
      duration,
      timestamp: Date.now()
    }
    if (metadata !== undefined) {
      (metric as any).metadata = metadata
    }
    this.metrics.push(metric)

    // Log slow operations in development
    if (duration > 100 && import.meta.env.DEV) {
      console.warn(`[Canvas] Slow operation: ${operation} took ${duration}ms`, metadata)
    }
  }

  /**
   * Measure and track function execution time
   */
  measure<T>(operation: string, fn: () => T, metadata?: Record<string, any>): T {
    const start = performance.now()
    const result = fn()
    const duration = performance.now() - start
    this.trackPerformance(operation, duration, metadata)
    return result
  }

  /**
   * Get recent telemetry data for debugging
   */
  getRecentEvents(limit = 50): TelemetryEvent[] {
    return this.events.slice(-limit)
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary(): Record<string, { avg: number, max: number, count: number }> {
    const summary: Record<string, { total: number, max: number, count: number }> = {}
    
    this.metrics.forEach(metric => {
      if (!summary[metric.operation]) {
        summary[metric.operation] = { total: 0, max: 0, count: 0 }
      }
      summary[metric.operation].total += metric.duration
      summary[metric.operation].max = Math.max(summary[metric.operation].max, metric.duration)
      summary[metric.operation].count++
    })

    // Convert totals to averages
    const result: Record<string, { avg: number, max: number, count: number }> = {}
    Object.entries(summary).forEach(([op, data]) => {
      result[op] = {
        avg: Math.round(data.total / data.count),
        max: Math.round(data.max),
        count: data.count
      }
    })

    return result
  }

  /**
   * Clear telemetry data
   */
  clear(): void {
    this.events = []
    this.metrics = []
  }
}

// Export singleton instance
export const canvasTelemetry = new CanvasTelemetry()

// Convenience methods for common canvas operations
export const trackCanvasEvent = (event: string, data?: Record<string, any>) => 
  canvasTelemetry.trackEvent(`canvas.${event}`, data)

export const measureCanvasOperation = <T>(operation: string, fn: () => T, metadata?: Record<string, any>): T =>
  canvasTelemetry.measure(`canvas.${operation}`, fn, metadata)

// Auto-initialize in development for debugging
if (import.meta.env.DEV) {
  (window as any).__canvasTelemetry = canvasTelemetry
  console.log('🔍 Canvas telemetry available at window.__canvasTelemetry')
}

export default canvasTelemetry
