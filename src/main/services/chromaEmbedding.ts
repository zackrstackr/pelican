import { IEmbeddingFunction, OpenAIEmbeddingFunction } from 'chromadb';

// This is a placeholder for the actual embedding function.
// The user should replace this with their actual embedding function.
// We are using OpenAIEmbeddingFunction as a default, assuming OPENAI_API_KEY is set in the environment.
const embedder = new OpenAIEmbeddingFunction({
  openai_api_key: process.env.OPENAI_API_KEY || 'no-key', // ChromaDB client requires a key
});

export const defaultEmbeddingFn: IEmbeddingFunction = {
  generate: async (texts: string[]) => {
    return embedder.generate(texts);
  },
};
