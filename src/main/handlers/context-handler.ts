// src/main/handlers/context-handler.ts - Context file indexing and search
import { BaseHandler } from './base-handler'
import { IpcMainInvokeEvent } from 'electron'
import { 
  ContextIndexRequestSchema, 
  ContextRemoveRequestSchema, 
  ContextSearchRequestSchema
} from '../../shared/ipc-schemas'
import { indexItems } from '../services/context/indexer'
import { query, deleteBySha } from '../services/context/chroma'
import { CONTEXT_COLLECTION } from '../services/context/limits'
import { log } from '../utils/safeLogger'
import * as path from 'path';
import * as crypto from 'crypto';

export class ContextHandler extends BaseHandler {
  constructor() {
    super('context')
  }

  register(): void {
    this.setupRoutes()
  }

  setupRoutes(): void {
    this.registerSimpleHandler('context:index', this.handleIndex.bind(this))
    this.registerSimpleHandler('context:remove', this.handleRemove.bind(this))
    this.registerSimpleHandler('context:search', this.handleSearch.bind(this))
  }

  private async handleIndex(event: IpcMainInvokeEvent, payload: any): Promise<any> {
    try {
      const validated = ContextIndexRequestSchema.parse(payload)
      
      const items = validated.items.map(it => ({
        ...it,
        name: it.name ?? path.basename(it.path ?? crypto.randomUUID()),
      }));

      const result = await indexItems(items)
      
      return {
        success: true,
        data: {
          indexed: result.indexed,
          failed: result.failed,
          durationMs: result.durationMs
        }
      }
    } catch (error: any) {
      log.error('ContextHandler', 'Index failed', error)
      return {
        success: false,
        error: error.message || 'Failed to index files'
      }
    }
  }

  private async handleRemove(event: IpcMainInvokeEvent, payload: any): Promise<any> {
    try {
      const validated = ContextRemoveRequestSchema.parse(payload)
      
      await deleteBySha(CONTEXT_COLLECTION, validated.sha256)
      
      return {
        success: true,
        data: { removed: validated.sha256 }
      }
    } catch (error: any) {
      log.error('ContextHandler', 'Remove failed', error)
      return {
        success: false,
        error: error.message || 'Failed to remove file'
      }
    }
  }

  private async handleSearch(event: IpcMainInvokeEvent, payload: any): Promise<any> {
    try {
      const validated = ContextSearchRequestSchema.parse(payload)
      
      const results = await query(CONTEXT_COLLECTION, validated.query, validated.topK)
      
      // Transform chroma results to our expected format
      const items = results?.ids?.[0]?.map((id: string, i: number) => ({
        id,
        text: results.documents?.[0]?.[i] || '',
        score: 1 - (results.distances?.[0]?.[i] || 0), // Convert distance to similarity
        sourceName: results.metadatas?.[0]?.[i]?.name,
        sha256: results.metadatas?.[0]?.[i]?.sha256
      })) || []
      
      return {
        success: true,
        data: { items }
      }
    } catch (error: any) {
      log.error('ContextHandler', 'Search failed', error)
      return {
        success: false,
        error: error.message || 'Failed to search context'
      }
    }
  }
}
