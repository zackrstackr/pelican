import { setTimeout as delay } from 'node:timers/promises';
import type { ServiceStatus } from '@shared/types/coreInterfaces'

type Http = typeof fetch;
type ChromaConfig = { baseUrl: string; timeoutMs: number };
type ChromaHeartbeat = { nanosecond_heartbeat?: number } | string;
export type ChromaStats = { collections: number; documents: number };

export class ChromaService {
  private http: Http;
  private cfg: ChromaConfig;
  
  constructor(httpImpl?: Http, cfg?: Partial<ChromaConfig>) {
    this.http = httpImpl ?? fetch;
    const baseUrl = process.env.CHROMA_BASE_URL ?? 'http://127.0.0.1:8000';
    const timeoutMs = cfg?.timeoutMs ?? 8000;
    this.cfg = { baseUrl, timeoutMs };
  }

  // decision: retry w/ backoff to tolerate startup races
  async waitUntilReady(maxAttempts = 6): Promise<void> {
    let attempt = 0;
    while (attempt < maxAttempts) {
      attempt++;
      try {
        const ok = await this.heartbeat();
        if (ok) return;
      } catch { /* ignore */ }
      await delay(300 * attempt);
    }
    throw new Error('Chroma not reachable after retries');
  }

  async heartbeat(): Promise<boolean> {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), this.cfg.timeoutMs).unref?.();
    try {
      const res = await this.http(`${this.cfg.baseUrl}/api/v2/heartbeat`, { signal: ctl.signal });
      if (!res.ok) return false;
      const txt = await res.text();
      return Boolean(txt);
    } finally {
      if (typeof to === 'object' && 'hasRef' in to) { /* node timer */ }
    }
  }

  async stats(): Promise<ChromaStats> {
    // decision: use collections endpoint to get basic stats
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), this.cfg.timeoutMs).unref?.();
    try {
      const res = await this.http(`${this.cfg.baseUrl}/api/v2/collections`, { signal: ctl.signal });
      if (!res.ok) throw new Error(`Chroma collections returned ${res.status}`);
      const collections = await res.json() as any[];
      
      // Count total documents across all collections
      let totalDocuments = 0;
      for (const collection of collections) {
        // Each collection may have a count property
        totalDocuments += collection.count || 0;
      }
      
      return { 
        collections: collections.length, 
        documents: totalDocuments 
      };
    } catch (e) {
      const err = new Error('ChromaConnectionError');
      (err as any).cause = e;
      throw err;
    } finally {
      if (typeof to === 'object' && 'hasRef' in to) { /* node timer */ }
    }
  }

  // Compatibility methods for existing codebase
  async initialize(): Promise<void> {
    await this.waitUntilReady();
  }

  async healthCheck(): Promise<ServiceStatus> {
    try {
      const connected = await this.heartbeat();
      return { 
        connected, 
        version: connected ? '1.0.0' : undefined,
        error: connected ? undefined : 'Connection failed'
      };
    } catch (error) {
      return { 
        connected: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  async checkStatus(): Promise<{ connected: boolean; initialized?: boolean }> {
    const connected = await this.heartbeat();
    return { connected, initialized: connected };
  }

  // Basic memory operations - simplified stubs for now
  async searchMemory(query: string, limit?: number): Promise<any[]> {
    // TODO: Implement actual search when needed
    return [];
  }

  async getMemoryAnalytics(): Promise<any> {
    const stats = await this.stats();
    return {
      collections: [
        { name: 'default', count: stats.documents }
      ]
    };
  }

  async getCollections(): Promise<Array<{ name: string }>> {
    return [{ name: 'default' }];
  }

  async deleteCollection(collectionName: { name: string } | string): Promise<void> {
    // TODO: Implement when needed
  }

  async storeChatConversation(conversationId: string, content: string, metadata?: any): Promise<void> {
    // TODO: Implement when needed
  }

  async createCollection(name: string, metadata?: any): Promise<void> {
    // TODO: Implement when needed
  }

  async addDocuments(collectionName: string, documents: string[], metadatas?: any[], ids?: string[]): Promise<void> {
    // TODO: Implement when needed
  }

  async queryCollection(collectionName: string, queryTexts: string[], nResults?: number): Promise<any> {
    // TODO: Implement when needed
    return { documents: [], metadatas: [], distances: [] };
  }

  async deleteDocumentsByPrefix(collectionName: string, prefix: string): Promise<void> {
    // TODO: Implement when needed
  }

  async searchChatHistory(query: string, limit?: number): Promise<any[]> {
    return this.searchMemory(query, limit);
  }

  async getCacheHitRate(): Promise<number> {
    return 0.8; // Mock value
  }

  async getAverageLatency(): Promise<number> {
    return 50; // Mock value
  }
}

// Export default instance for backward compatibility
export const chromaService = new ChromaService();