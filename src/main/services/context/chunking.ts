import { DEFAULT_CHUNK_TOKENS, DEFAULT_CHUNK_OVERLAP } from './limits';

/**
 * Simple token-approximation chunking. If you have a tokenizer, replace this with model-accurate counting.
 */
export function chunkText(
  text: string,
  tokensPerChunk = DEFAULT_CHUNK_TOKENS,
  overlapTokens = DEFAULT_CHUNK_OVERLAP
): { id: string; text: string; idx: number }[] {
  const normalized = normalize(text);
  const words = normalized.split(/\s+/).filter(Boolean);
  const chunks: { id: string; text: string; idx: number }[] = [];

  let start = 0;
  let idx = 0;
  while (start < words.length) {
    const end = Math.min(start + tokensPerChunk, words.length);
    const part = words.slice(start, end).join(' ');
    chunks.push({ id: `c${idx}`, text: part, idx });
    if (end === words.length) break;
    start = Math.max(0, end - overlapTokens);
    idx++;
  }
  return chunks;
}

function normalize(s: string): string {
  // strip common markdown/code fence noise and normalize whitespace
  return s
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^---[\s\S]*?---/gm, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
