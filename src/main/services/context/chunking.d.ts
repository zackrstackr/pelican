/**
 * Simple token-approximation chunking. If you have a tokenizer, replace this with model-accurate counting.
 */
export declare function chunkText(text: string, tokensPerChunk?: number, overlapTokens?: number): {
    id: string;
    text: string;
    idx: number;
}[];
