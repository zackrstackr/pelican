// Simple interface for chroma operations needed by the context indexer
import { chromaService } from '../chromaService';
import { log } from '../../utils/safeLogger';

interface ChromaItem {
  id: string;
  text: string;
  metadata: any;
  vector?: number[];
}

export async function upsert(collection: string, items: ChromaItem[], abort?: AbortSignal): Promise<void> {
  try {
    // Extract components for the chromaService.addDocuments method
    const documents = items.map(item => item.text);
    const metadatas = items.map(item => item.metadata);
    const ids = items.map(item => item.id);

    await chromaService.addDocuments(collection, documents, metadatas, ids);
  } catch (error: any) {
    log.error('ContextChroma', 'Upsert failed', error);
    throw error;
  }
}

export async function query(collection: string, queryText: string, topK: number, abort?: AbortSignal): Promise<any> {
  try {
    return await chromaService.queryCollection(collection, [queryText], topK);
  } catch (error: any) {
    log.error('ContextChroma', 'Query failed', error);
    throw error;
  }
}

export async function deleteBySha(collection: string, sha256: string, abort?: AbortSignal): Promise<void> {
  try {
    // Use the new deleteDocumentsByPrefix method to remove all chunks with this sha256 prefix
    await chromaService.deleteDocumentsByPrefix(collection, `${sha256}:`);
  } catch (error: any) {
    log.error('ContextChroma', 'Delete failed', error);
    throw error;
  }
}
