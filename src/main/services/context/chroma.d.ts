interface ChromaItem {
    id: string;
    text: string;
    metadata: any;
    vector?: number[];
}
export declare function upsert(collection: string, items: ChromaItem[], abort?: AbortSignal): Promise<void>;
export declare function query(collection: string, queryText: string, topK: number, abort?: AbortSignal): Promise<any>;
export declare function deleteBySha(collection: string, sha256: string, abort?: AbortSignal): Promise<void>;
export {};
