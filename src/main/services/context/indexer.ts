import fs from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow } from 'electron';
import { MAX_FILE_SIZE_MB, CONTEXT_COLLECTION } from './limits';
import { chunkText } from './chunking';
import { embedBatch } from './embedding';
import { upsert } from './chroma'; // uses our local chroma interface
import { log } from '../../utils/safeLogger';

type IndexItem = {
  name: string;
  sha256?: string;
  size?: number;
  path?: string;         // if provided, we will read from disk; otherwise expect content
  content?: string;      // optional raw content; if both present, prefer content
};

type ProgressSink = {
  emit: (event: string, payload: any) => void;
};

function getSink(): ProgressSink {
  const win = BrowserWindow.getAllWindows()[0];
  return {
    emit: (event, payload) => {
      try {
        win?.webContents.send('context:index:progress', { event, ...payload });
      } catch (error) {
        // Use safe logger instead of console.log which might EPIPE
        log.debug('ContextIndexer', 'Failed to emit progress event', error);
      }
    }
  };
}

export async function indexItems(items: IndexItem[], abort?: AbortSignal): Promise<{ indexed: number; failed: number; durationMs: number; }> {
  const sink = getSink();
  const t0 = Date.now();
  let ok = 0, ko = 0;

  log.info('ContextIndexer', `Starting indexing of ${items.length} items`);

  for (const it of items) {
    try {
      await indexOne(it, sink, abort);
      ok++;
    } catch (e: any) {
      ko++;
      log.error('ContextIndexer', `Failed to index ${it.name}`, e);
      sink.emit('error', { sha256: it.sha256, name: it.name, error: e?.message || String(e) });
    }
  }

  const result = { indexed: ok, failed: ko, durationMs: Date.now() - t0 };
  log.info('ContextIndexer', 'Indexing completed', result);
  return result;
}

async function indexOne(it: IndexItem, sink: ProgressSink, abort?: AbortSignal) {
  if (it.size > MAX_FILE_SIZE_MB * 1024 * 1024) throw new Error(`file too large > ${MAX_FILE_SIZE_MB}MB`);
  const content = await readContent(it);
  const chunks = chunkText(content);
  sink.emit('indexing', { sha256: it.sha256, name: it.name, totalChunks: chunks.length });

  const vectors = await embedBatch(chunks.map(c => c.text), abort);

  // Prepare Chroma upsert items
  const upsertItems = chunks.map((c, i) => ({
    id: `${it.sha256}:${c.id}`,
    text: c.text,
    metadata: {
      sha256: it.sha256,
      name: it.name,
      idx: c.idx,
      total: chunks.length,
    },
    vector: vectors[i],
  }));

  await upsert(CONTEXT_COLLECTION, upsertItems, abort);

  sink.emit('indexed', { sha256: it.sha256, name: it.name, chunks: chunks.length });
}

async function readContent(it: IndexItem): Promise<string> {
  if (typeof it.content === 'string') return it.content;
  if (it.path) {
    const statPath = path.resolve(it.path);
    const buf = await fs.readFile(statPath);
    // naive text decode; if you need binary/PDF, integrate a proper parser upstream
    return buf.toString('utf8');
  }
  throw new Error('no content or path provided');
}
