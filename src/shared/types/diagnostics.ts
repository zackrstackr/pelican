// Core Interfaces - Shared Types
export interface DiagnosticData {
  level: 'info' | 'warn' | 'error' | 'debug'
  component: string
  message: string
  data?: any
  timestamp: Date
}

export interface SystemDiagnostics {
  uptime: number
  memory: {
    used: number
    total: number
  }
  cpu: {
    usage: number
  }
  services: {
    [key: string]: 'active' | 'inactive' | 'error'
  }
}

export interface HealthCheck {
  component: string
  status: 'healthy' | 'unhealthy' | 'degraded'
  message?: string
  lastCheck: Date
}

// Minimal diagnostics summary used by Phase 3 handler
export interface Diagnostics {
  timestamp: number
  uptime: number
  memory: { rss?: number; heapTotal?: number; heapUsed?: number; external?: number; arrayBuffers?: number }
  cpu: { user?: number; system?: number }
  platform: string
  arch: string
  nodeVersion: string
  servicePools?: { status: 'healthy' | 'error'; stats?: Record<string, any>; error?: string }
  telemetry?: { status: 'healthy' | 'error'; stats?: Record<string, any>; error?: string }
}
