// Simple interface for chroma operations needed by the context indexer
import { chromaService } from '../chromaService';
import { log } from '../../utils/safeLogger';
export async function upsert(collection, items, abort) {
    try {
        // Extract components for the chromaService.addDocuments method
        const documents = items.map(item => item.text);
        const metadatas = items.map(item => item.metadata);
        const ids = items.map(item => item.id);
        await chromaService.addDocuments(collection, documents, metadatas, ids);
    }
    catch (error) {
        log.error('ContextChroma', 'Upsert failed', error);
        throw error;
    }
}
export async function query(collection, queryText, topK, abort) {
    try {
        return await chromaService.queryCollection(collection, [queryText], topK);
    }
    catch (error) {
        log.error('ContextChroma', 'Query failed', error);
        throw error;
    }
}
export async function deleteBySha(collection, sha256, abort) {
    try {
        // Use the new deleteDocumentsByPrefix method to remove all chunks with this sha256 prefix
        await chromaService.deleteDocumentsByPrefix(collection, `${sha256}:`);
    }
    catch (error) {
        log.error('ContextChroma', 'Delete failed', error);
        throw error;
    }
}
