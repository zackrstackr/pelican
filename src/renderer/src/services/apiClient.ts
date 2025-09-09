/**
 * Centralized API client for Puffin
 * 
 * This client abstracts all IPC calls to the main process,
 * providing a clean, typed interface for renderer components.
 */

// Event listeners for streaming
type StreamChunkCallback = (chunk: { text?: string }) => void;
type StreamCompleteCallback = () => void;
type StreamErrorCallback = (error: unknown) => void;

// Memory and context types
interface ContextResult {
  id: string;
  text: string;
  metadata?: Record<string, unknown>;
  similarity?: number;
}

interface MemoryStats {
  count: number;
  size: number;
  lastUpdated: string | null;
}

interface ContextDebugInfo {
  enabled: boolean;
  dbPath?: string;
  collections?: string[];
  status: 'active' | 'inactive' | 'error';
  error?: string;
}

import { ipcClient } from './ipc-client'

class ApiClient {
  private chunkListeners: StreamChunkCallback[] = [];
  private completeListeners: StreamCompleteCallback[] = [];
  private errorListeners: StreamErrorCallback[] = [];

  constructor() {
    // Set up event listeners for streaming
    window.api.onChatStreamChunk((chunk: any) => {
      const payload = typeof chunk === 'string' ? { text: chunk } : chunk;
      this.chunkListeners.forEach(listener => listener(payload));
    });

    window.api.onChatStreamComplete(() => {
      this.completeListeners.forEach(listener => listener());
    });

    window.api.onChatStreamError((error: any) => {
      this.errorListeners.forEach(listener => listener(error));
    });
  }

  // Stream event handling
  onStreamChunk(callback: StreamChunkCallback) {
    this.chunkListeners.push(callback);
    return () => {
      this.chunkListeners = this.chunkListeners.filter(c => c !== callback);
    };
  }

  onStreamComplete(callback: StreamCompleteCallback) {
    this.completeListeners.push(callback);
    return () => {
      this.completeListeners = this.completeListeners.filter(c => c !== callback);
    };
  }

  onStreamError(callback: StreamErrorCallback) {
    this.errorListeners.push(callback);
    return () => {
      this.errorListeners = this.errorListeners.filter(c => c !== callback);
    };
  }

  // Memory and context methods
  async searchContext(query: string): Promise<ContextResult[]> {
    const data = await ipcClient.invoke<{ items?: ContextResult[]; results?: ContextResult[]; }>('context:search', { query, topK: 8 })
    if (Array.isArray((data as any)?.items)) return (data as any).items
    if (Array.isArray((data as any)?.results)) return (data as any).results
    if (Array.isArray(data as any)) return data as any
    return []
  }

  async getContextDebugInfo(): Promise<ContextDebugInfo> {
    try {
      const data = await ipcClient.invoke<ContextDebugInfo>('memory:get-debug-info')
      return data
    } catch (e: any) {
      return { enabled: false, status: 'error', error: e?.message }
    }
  }

  async resetMemory(): Promise<boolean> {
    await ipcClient.invoke('memory:reset')
    return true
  }

  async setMemoryEnabled(enabled: boolean): Promise<boolean> {
    await ipcClient.invoke('memory:set-enabled', enabled)
    return true
  }

  async getMemoryStats(): Promise<MemoryStats> {
    const data = await ipcClient.invoke<{ totalItems?: number; totalSize?: number; lastAccess?: string }>('memory:get-stats')
    return { count: data.totalItems ?? 0, size: data.totalSize ?? 0, lastUpdated: data.lastAccess ?? null }
  }

  async enrichWithMemory(text: string): Promise<string> {
    try {
      const data = await ipcClient.invoke<string>('memory:enrich', text)
      return data
    } catch {
      return text
    }
  }

  async addMemorySummary(content: string): Promise<boolean> {
    await ipcClient.invoke('memory:add-summary', content)
    return true
  }

  // Chat methods
  async startStream(params: { 
    message: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  }) {
    return ipcClient.invoke('chat:start-stream', params as any)
  }

  async stopStream(id?: string): Promise<boolean> {
    if (!id) return false;
    await ipcClient.invoke('chat:stop-stream', id)
    return true
  }

  async chatOnce(params: { 
    message: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  }): Promise<string> {
    console.log('🧪 DEBUG: apiClient.chatOnce called with:', params);
    const data = await ipcClient.invoke<{ response: string }>('chat:with-ai', params as any)
    return data.response
  }

  // Ollama methods
  async listModels() {
    try {
      const data = await ipcClient.invoke<any[]>('models:get-ollama')
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  }
}

// Export a singleton instance
export const apiClient = new ApiClient();
