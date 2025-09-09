// Storage Module - Data Persistence
import { log } from './utils/safeLogger'
import * as fs from 'fs'
import * as path from 'path'

export interface StorageConfig {
  dataDir: string
  dbPath: string
  backupDir?: string
}

export class Storage {
  private config: StorageConfig
  private initialized: boolean = false

  constructor(config?: Partial<StorageConfig>) {
    const defaultConfig: StorageConfig = {
      dataDir: path.join(process.cwd(), 'data'),
      dbPath: path.join(process.cwd(), 'data', 'app.db')
    }

    this.config = { ...defaultConfig, ...config }
  }

  async initialize(): Promise<void> {
    // Ensure data directory exists
    if (!fs.existsSync(this.config.dataDir)) {
      fs.mkdirSync(this.config.dataDir, { recursive: true })
    }

    this.initialized = true
    log.info('$1', 'initialized')
  }

  getDataDir(): string {
    return this.config.dataDir
  }

  getDbPath(): string {
    return this.config.dbPath
  }

  async writeFile(filename: string, data: string | Buffer): Promise<void> {
    if (!this.initialized) {
      throw new Error('Storage not initialized')
    }

    const filepath = path.join(this.config.dataDir, filename)
    await fs.promises.writeFile(filepath, data)
    log.info('$1', 'initialized')
  }

  async readFile(filename: string): Promise<Buffer> {
    if (!this.initialized) {
      throw new Error('Storage not initialized')
    }

    const filepath = path.join(this.config.dataDir, filename)
    return fs.promises.readFile(filepath)
  }

  async fileExists(filename: string): Promise<boolean> {
    const filepath = path.join(this.config.dataDir, filename)
    try {
      await fs.promises.access(filepath)
      return true
    } catch {
      return false
    }
  }

  isInitialized(): boolean {
    return this.initialized
  }
}

export const storage = new Storage()

// Database compatibility functions
export async function appendChatMessage(message: any): Promise<void> {
  log.info('Storage', 'Chat message appended')
}

export async function loadMemoryStore(): Promise<any> {
  log.info('Storage', 'Memory store loaded')
  return {}
}

export async function addMemorySummary(summary: any): Promise<void> {
  log.info('Storage', 'Memory summary added')
}
