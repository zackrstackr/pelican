export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
  isStreaming?: boolean | undefined;
  error?: boolean | undefined;
  latency?: number | undefined;
  model?: string | undefined;
  tokens?: number | undefined;
  attachments?: Array<{ name: string; size: number; type: string; }> | undefined;
  contextFiles?: Array<{ name: string; size: number; type: string; }> | undefined;
  canvasContext?: string | null | undefined;
  displayContent?: string | undefined;
  codeBlocks?: Array<any> | undefined;
  wasHandledByCanvas?: boolean | undefined;
  metadata?: {
    model?: string | undefined;
    tokens?: number | undefined;
    corrected?: boolean | undefined;
    hasCodeBlocks?: boolean | undefined;
    canvasContext?: any;
    canvasHandled?: boolean | undefined;
    files?: Array<{ path: string; content: string; language: string; }> | undefined;
    [key: string]: any;
  } | undefined;
}

// Missing types for useServices.ts
export interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  details: {
    format: string;
    family: string;
    parameter_size: string;
    quantization_level: string;
  };
  modified_at?: string;
  status?: 'available' | 'downloading' | 'loading' | 'error' | 'removing';
}

export interface ChatResponse {
  response: string;
  tokens?: number;
  model?: string;
  created_at?: string;
  done?: boolean;
}

// Re-export Settings from shared types
// Omit re-export of Settings to avoid cross-package coupling during typecheck
