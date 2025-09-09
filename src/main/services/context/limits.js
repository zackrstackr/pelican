export const MAX_FILE_SIZE_MB = Number(process.env.PUFFIN_MAX_FILE_SIZE_MB ?? 20);
export const MAX_FILES_PER_BATCH = Number(process.env.PUFFIN_MAX_FILES_PER_BATCH ?? 20);
export const MAX_CONTEXT_TOKENS = Number(process.env.PUFFIN_MAX_CONTEXT_TOKENS ?? 2000);
export const DEFAULT_CHUNK_TOKENS = Number(process.env.PUFFIN_CHUNK_TOKENS ?? 800);
export const DEFAULT_CHUNK_OVERLAP = Number(process.env.PUFFIN_CHUNK_OVERLAP ?? 120);
export const EMBEDDING_MODEL = process.env.PUFFIN_EMBED_MODEL || 'nomic-embed-text';
export const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
export const CONTEXT_COLLECTION = process.env.PUFFIN_CONTEXT_COLLECTION || 'context:default';
