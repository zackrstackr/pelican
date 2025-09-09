/**
 * CORE INTERFACES - Shared contract definitions for main process services
 * 
 * These interfaces define the contracts between different subsystems:
 * - Storage: File persistence and data directory management
 * - Logger: Structured logging with EPIPE protection  
 * - Service: Lifecycle management for background services
 * - ChromaInterface: Vector database operations for RAG
 * - Error handling: Consistent error context across processes
 * 
 * USAGE:
 * - Imported by both main and renderer processes
 * - Enforces consistent API contracts
 * - Enables proper TypeScript checking across IPC boundaries
 */
export interface StorageInterface {
  initialize(): Promise<void>
  readFile(filename: string): Promise<Uint8Array>
  writeFile(filename: string, data: string | Uint8Array): Promise<void>
  fileExists(filename: string): Promise<boolean>
  getDataDir(): string
  getDbPath(): string
}

export interface Logger {
  info(component: string, message: string, data?: any): void
  warn(component: string, message: string, data?: any): void
  error(component: string, message: string, error?: any): void
  debug(component: string, message: string, data?: any): void
}

export interface ServiceInterface {
  initialize(): Promise<void>
  shutdown(): Promise<void>
  isInitialized(): boolean
}

export interface ChromaInterface {
  query(query: string, options?: any): Promise<any[]>
  addDocuments(documents: any[]): Promise<void>
  getCollection(name: string): Promise<any>
}

// Compatibility types expected by various handlers/services
export interface ServiceStatus {
  connected: boolean
  version?: string
  error?: string
}

export interface ErrorContext {
  operation: string
  component: 'main' | 'renderer' | 'preload' | 'service'
  sessionId: string
  metadata?: Record<string, any>
}
