type IndexItem = {
    name: string;
    sha256?: string;
    size?: number;
    path?: string;
    content?: string;
};
export declare function indexItems(items: IndexItem[], abort?: AbortSignal): Promise<{
    indexed: number;
    failed: number;
    durationMs: number;
}>;
export {};
