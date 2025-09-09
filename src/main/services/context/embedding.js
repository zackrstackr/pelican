import { EMBEDDING_MODEL, OLLAMA_HOST } from './limits';
export async function embedBatch(texts, abort) {
    // Batches each text individually; you can optimize to real batching if your embed model supports it.
    const results = [];
    for (const t of texts) {
        const vec = await embedOne(t, abort);
        results.push(vec);
    }
    return results;
}
async function embedOne(text, abort) {
    const body = JSON.stringify({ model: EMBEDDING_MODEL, input: text });
    const res = await fetch(`${OLLAMA_HOST}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: abort,
    });
    if (!res.ok) {
        const msg = await safeText(res);
        throw new Error(`embedding failed: ${res.status} ${msg}`);
    }
    const json = await res.json();
    if (!json || !Array.isArray(json.embedding))
        throw new Error('invalid embedding response');
    return json.embedding;
}
async function safeText(res) {
    try {
        return await res.text();
    }
    catch {
        return '';
    }
}
