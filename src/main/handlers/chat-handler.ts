// src/main/handlers/chat-handler.ts - Chat & streaming domain with enhanced retry logic
import { EnhancedBaseHandler } from './enhanced-base-handler'
import { ChatRequestSchema } from '../../shared/ipc-schemas'
import { z } from 'zod'
import axios from 'axios'
import { log } from '../utils/safeLogger'
import { ollamaService } from '../services/ollamaService'

interface OllamaResponse {
  model: string
  created_at: string
  response: string
  done: boolean
  context?: number[]
  total_duration?: number
  load_duration?: number
  prompt_eval_count?: number
  prompt_eval_duration?: number
  eval_count?: number
  eval_duration?: number
}

type StreamState = {
  id: string
  request: any
  active: boolean
  abortController: AbortController
  startedAt: number
  lastActivityAt: number
  model: string
  chunks: number
  bytesSent: number
  closedReason?: 'completed' | 'aborted' | 'error' | 'timeout' | 'stall'
  traceId: string
}

type ClosedSummary = Pick<StreamState, 'id' | 'model' | 'startedAt' | 'lastActivityAt' | 'chunks' | 'bytesSent' | 'closedReason' | 'traceId'>

export class ChatHandler extends EnhancedBaseHandler {
  private activeStreams = new Map<string, StreamState>()
  private closedStreams: ClosedSummary[] = []
  private ollamaBaseUrl = 'http://127.0.0.1:11434'
  
  // Debug param storage (DEV only)
  private debugParams = new Map<string, any>()

  constructor() {
    super('chat')
  }

  private genTraceId(): string {
    try { return require('crypto').randomUUID() } catch { return `trace_${Date.now()}_${Math.random().toString(36).slice(2,8)}` }
  }

  // Normalize and validate parameters for Ollama
  private normalizeOllamaParams(request: any, traceId: string): { options: any; stop?: string[]; validationWarnings: string[]; validationErrors: string[] } {
    const warnings: string[] = []
    const errors: string[] = []
    
    // Helper function to clamp values
    const clamp = (value: number, min: number, max: number, name: string): number => {
      if (value < min) {
        warnings.push(`${name} clamped from ${value} to ${min}`)
        return min
      }
      if (value > max) {
        warnings.push(`${name} clamped from ${value} to ${max}`)
        return max
      }
      return value
    }
    
    const opts: any = {
      // Core parameters with defaults and validation
      temperature: typeof request.temperature === 'number' ? clamp(request.temperature, 0, 2, 'temperature') : 0.7,
      num_predict: typeof request.maxTokens === 'number' ? clamp(request.maxTokens, 16, 8192, 'maxTokens') : 1024
    }
    
    // Map UI parameter names to Ollama API names with validation
    if (typeof request.topP === 'number') {
      opts.top_p = clamp(request.topP, 0, 1, 'topP')
    }
    if (typeof request.topK === 'number') {
      opts.top_k = clamp(request.topK, 0, 100, 'topK')
    }
    if (typeof request.repeatPenalty === 'number') {
      opts.repeat_penalty = clamp(request.repeatPenalty, 0, 2, 'repeatPenalty')
    }
    if (typeof request.seed === 'number') {
      opts.seed = Math.round(request.seed)
    }
    
    // Advanced Ollama parameters with validation
    if (typeof request.numCtx === 'number') {
      opts.num_ctx = clamp(request.numCtx, 512, 32768, 'numCtx')
    }
    if (typeof request.repeatLastN === 'number') {
      opts.repeat_last_n = clamp(request.repeatLastN, -1, 2048, 'repeatLastN')
    }
    if (typeof request.presencePenalty === 'number') {
      opts.presence_penalty = clamp(request.presencePenalty, -2, 2, 'presencePenalty')
    }
    if (typeof request.frequencyPenalty === 'number') {
      opts.frequency_penalty = clamp(request.frequencyPenalty, -2, 2, 'frequencyPenalty')
    }
    if (typeof request.tfsZ === 'number') {
      opts.tfs_z = clamp(request.tfsZ, 0, 1, 'tfsZ')
    }
    if (typeof request.typicalP === 'number') {
      opts.typical_p = clamp(request.typicalP, 0, 1, 'typicalP')
    }
    if (typeof request.mirostat === 'number') {
      opts.mirostat = clamp(request.mirostat, 0, 2, 'mirostat')
    }
    if (typeof request.mirostatEta === 'number') {
      opts.mirostat_eta = clamp(request.mirostatEta, 0, 1, 'mirostatEta')
    }
    if (typeof request.mirostatTau === 'number') {
      opts.mirostat_tau = clamp(request.mirostatTau, 0, 10, 'mirostatTau')
    }
    if (typeof request.penalizeNewline === 'boolean') {
      opts.penalize_newline = request.penalizeNewline
    }
    
    // Process stop sequences with validation
    let stop: string[] | undefined
    if (Array.isArray(request.stop) && request.stop.length > 0) {
      // Deduplicate, limit length, and validate
      const uniqueStop = Array.from(new Set(request.stop.map(String)))
      
      if (uniqueStop.length > 10) {
        warnings.push(`stop sequences truncated from ${uniqueStop.length} to 10`)
        uniqueStop.splice(10)
      }
      
      // Limit individual sequence length
      const validStop = uniqueStop.map(seq => {
        const seqStr = String(seq)
        if (seqStr.length > 256) {
          warnings.push(`stop sequence truncated: "${seqStr.slice(0, 20)}..."`)
          return seqStr.slice(0, 256)
        }
        return seqStr
      }).filter(seq => seq.length > 0)
      
      if (validStop.length > 0) {
        stop = validStop
      }
    }
    
    // Store debug params if DEV
    if (process.env.NODE_ENV === 'development') {
      const debugPayload = {
        traceId,
        timestamp: Date.now(),
        model: request.model,
        options: opts,
        stop,
        determinism: typeof request.seed === 'number',
        keysApplied: Object.keys(opts),
        hasStopSeqs: Boolean(stop && stop.length > 0),
        validationWarnings: warnings,
        validationErrors: errors
      }
      this.debugParams.set(traceId, debugPayload)
      
      // Emit debug event
      this.sendToRenderer('chat:debug-params', debugPayload)
      log.info('Component', `[Chat Debug] Params applied for ${traceId}:`, debugPayload)
    }
    
    return { options: opts, stop, validationWarnings: warnings, validationErrors: errors }
  }

  register(): void {
    // Chat with AI (single response) - Enhanced with validation and debug
    this.registerEnhancedHandler(
      'with-ai',
      ChatRequestSchema,
      z.object({
        response: z.string(),
        tokens: z.number().optional(),
        metadata: z.record(z.any()).optional()
      }),
      async (request) => {
        const traceId = this.genTraceId()
        console.log('🧪 DEBUG: chat handler called with request:', request);
        log.throttled('Chat', `Processing AI request for model ${request.model}`, { preview: request.message.substring(0, 100), traceId })

        // Normalize and validate parameters
        const { options, stop, validationWarnings, validationErrors } = this.normalizeOllamaParams(request, traceId)
        
        // Emit telemetry
        this.sendToRenderer('chat:params-applied', {
          traceId,
          model: request.model,
          keysApplied: Object.keys(options),
          hasStopSeqs: Boolean(stop && stop.length > 0),
          determinism: typeof request.seed === 'number'
        })
        
        if (validationWarnings.length > 0) {
          this.sendToRenderer('chat:params-rejected', {
            traceId,
            reasons: validationWarnings
          })
        }

        const result = await ollamaService.generateResponse({
          model: request.model,
          prompt: request.message,
          system: request.systemPrompt,
          stop,
          options,
          stream: false
        } as any)

        return {
          response: result.response,
          tokens: result.eval_count || Math.floor(request.message.length / 4),
          metadata: {
            traceId,
            determinism: typeof request.seed === 'number',
            validationWarnings: validationWarnings.length > 0 ? validationWarnings : undefined
          }
        }
      },
      {
        // Custom retry options for Ollama requests
        maxAttempts: 3,
        baseDelay: 2000,
        retryCondition: (error: any) => {
          // Retry on network errors and timeouts, but not on model not found
          return (error.code === 'ECONNREFUSED' || 
                  error.code === 'ECONNABORTED') &&
                 !error.message?.includes('not found')
        }
      }
    )

    // Start streaming chat - Enhanced with validation and debug
    this.registerEnhancedHandler(
      'start-stream',
      ChatRequestSchema,
      z.object({
        streamId: z.string(),
        metadata: z.record(z.any()).optional()
      }),
      async (request) => {
        const traceId = this.genTraceId()
        
        // Pre-flight health check
        const health = await ollamaService.healthCheck()
        if (!health.healthy) {
          throw new Error('Ollama is offline; cannot start stream')
        }
        const streamId = `stream_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        
        log.info('Component', `[Chat] Starting stream ${streamId} for model ${request.model}`, { traceId })
        
        // Normalize and validate parameters
        const { options, stop, validationWarnings, validationErrors } = this.normalizeOllamaParams(request, traceId)
        
        // Emit telemetry
        this.sendToRenderer('chat:params-applied', {
          traceId,
          model: request.model,
          keysApplied: Object.keys(options),
          hasStopSeqs: Boolean(stop && stop.length > 0),
          determinism: typeof request.seed === 'number'
        })
        
        if (validationWarnings.length > 0) {
          this.sendToRenderer('chat:params-rejected', {
            traceId,
            reasons: validationWarnings
          })
        }
        
        // Start real Ollama streaming
        const stream: StreamState = {
          id: streamId,
          request: { ...request, normalizedOptions: options, stop },
          active: true,
          abortController: new AbortController(),
          startedAt: Date.now(),
          lastActivityAt: Date.now(),
          model: request.model,
          chunks: 0,
          bytesSent: 0,
          traceId
        }
        
        this.activeStreams.set(streamId, stream)
        
        // Start streaming in background with normalized params
        this.startOllamaStream(streamId, { ...request, normalizedOptions: options, stop })
        
        return { 
          streamId,
          metadata: {
            traceId,
            determinism: typeof request.seed === 'number',
            validationWarnings: validationWarnings.length > 0 ? validationWarnings : undefined
          }
        }
      },
      {
        // No retry for streaming operations
        maxAttempts: 1
      }
    )

    // Debug endpoint (DEV only)
    if (process.env.NODE_ENV === 'development') {
      this.registerEnhancedHandler(
        'debug-last-params',
        z.string(), // traceId
        z.any(),
        async (traceId) => {
          const debugPayload = this.debugParams.get(traceId)
          if (!debugPayload) {
            throw new Error(`No debug params found for traceId: ${traceId}`)
          }
          return debugPayload
        }
      )
    }

    // Stop streaming chat - Enhanced with telemetry
    this.registerEnhancedHandler(
      'stop-stream',
      z.string(),
      z.object({}),
      async (streamId) => {
        log.info('Component', `[Chat] Stopping stream ${streamId}`)
        
        const stream = this.activeStreams.get(streamId)
        if (stream && stream.active) {
          stream.closedReason = 'aborted'
          stream.active = false
          stream.abortController?.abort()
        }
        
        return {}
      }
    )

    // Get chat status (active streams)
    this.registerEnhancedHandler(
      'get-status',
      null,
      z.object({
        activeStreams: z.number(),
        streams: z.array(z.object({ id: z.string(), model: z.string(), startedAt: z.number(), elapsed: z.number(), lastActivityAt: z.number(), chunks: z.number(), bytesSent: z.number() })),
        closed: z.array(z.object({ id: z.string(), model: z.string(), startedAt: z.number(), lastActivityAt: z.number(), chunks: z.number(), bytesSent: z.number(), closedReason: z.string().optional(), traceId: z.string() }))
      }),
      async () => {
        const now = Date.now()
        const streams = Array.from(this.activeStreams.values()).map(s => ({ id: s.id, model: s.model, startedAt: s.startedAt, elapsed: now - s.startedAt, lastActivityAt: s.lastActivityAt, chunks: s.chunks, bytesSent: s.bytesSent }))
        return { activeStreams: streams.length, streams, closed: this.closedStreams }
      }
    )
  }

  private async startOllamaStream(streamId: string, request: any): Promise<void> {
    const stream = this.activeStreams.get(streamId)
    if (!stream) return

    // Coalescing + watchdogs
    const STALL_MS = Number(process.env.CHAT_STALL_MS || 3000)
    const TOTAL_TIMEOUT_MS = Number(process.env.CHAT_TOTAL_TIMEOUT_MS || 120000)
    const EMIT_INTERVAL_MS = 33
    const MAX_QUEUE = 200

    let stallTimer: NodeJS.Timeout | null = null
    let totalTimer: NodeJS.Timeout | null = null
    let emitTimer: NodeJS.Timeout | null = null
    const buffer: string[] = []
    let closedReason: StreamState['closedReason'] | undefined

    const flush = () => {
      if (!buffer.length || !stream.active) return
      const combined = buffer.join('')
      buffer.length = 0
      stream.chunks += 1
      try { stream.bytesSent += Buffer.byteLength(combined, 'utf8') } catch {}
      this.sendToRenderer('chat:stream-chunk', { streamId, chunk: combined, traceId: stream.traceId })
    }

    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = setTimeout(() => {
        if (!stream.active) return
        closedReason = 'stall'
        stream.active = false
        stream.abortController.abort()
        this.sendToRenderer('chat:stream-error', { streamId, error: 'Stream stalled', code: 'CHAT_STALL', traceId: stream.traceId })
      }, STALL_MS)
    }

    const startTimers = () => {
      resetStall()
      if (totalTimer) clearTimeout(totalTimer)
      totalTimer = setTimeout(() => {
        if (!stream.active) return
        closedReason = 'timeout'
        stream.active = false
        stream.abortController.abort()
        this.sendToRenderer('chat:stream-error', { streamId, error: 'Stream timed out', code: 'CHAT_TIMEOUT', traceId: stream.traceId })
      }, TOTAL_TIMEOUT_MS)
      if (!emitTimer) emitTimer = setInterval(flush, EMIT_INTERVAL_MS)
    }

    const clearTimers = () => {
      if (stallTimer) clearTimeout(stallTimer)
      if (totalTimer) clearTimeout(totalTimer)
      if (emitTimer) clearInterval(emitTimer)
      stallTimer = totalTimer = emitTimer = null
    }

    try {
      log.info('Component', `[Chat] Starting Ollama stream for ${request.model}`, { traceId: stream.traceId })
      
      // Use pre-normalized options from the request
      const opts = request.normalizedOptions || {}
      const stop = request.stop
      
      startTimers()
      const doAttempt = async () => {
        for await (const delta of ollamaService.streamGenerate({
          model: request.model,
          prompt: request.message,
          system: request.systemPrompt,
          stop,
          options: opts,
          stream: true,
          signal: stream.abortController.signal,
          timeoutMs: TOTAL_TIMEOUT_MS
        })) {
          if (!stream.active) break
          stream.lastActivityAt = Date.now()
          resetStall()
          buffer.push(delta as any)
          if (buffer.length > MAX_QUEUE) buffer.splice(0, buffer.length - MAX_QUEUE)
        }
      }
      
      try {
        await doAttempt()
      } catch (err: any) {
        if (stream.abortController.signal.aborted) throw err
        const code = err?.response?.status
        if (code && code >= 500 && code < 600) {
          const jitter = 300 + Math.floor(Math.random() * 500)
          await new Promise(r => setTimeout(r, jitter))
          await doAttempt()
        } else {
          throw err
        }
      }

      flush()
      if (stream.active) {
        closedReason = 'completed'
        this.sendToRenderer('chat:stream-complete', { streamId, traceId: stream.traceId })
      }

    } catch (error: any) {
      log.error('[Chat] Stream ${streamId} error:', '[Chat] Stream ${streamId} error:', error.message)
      
      if (stream.active) {
        stream.active = false
        
        // Send error event to renderer
        this.sendToRenderer('chat:stream-error', {
          streamId,
          error: error.message,
          code: error.code || 'STREAM_ERROR',
          traceId: stream.traceId
        })
        closedReason = 'error'
      }
    } finally {
      clearTimers()
      const s = this.activeStreams.get(streamId)
      if (s) this.activeStreams.delete(streamId)
      const summary: ClosedSummary = {
        id: stream.id,
        model: stream.model,
        startedAt: stream.startedAt,
        lastActivityAt: stream.lastActivityAt,
        chunks: stream.chunks,
        bytesSent: stream.bytesSent,
        closedReason: closedReason || stream.closedReason || (!stream.active ? 'aborted' : undefined),
        traceId: stream.traceId
      }
      this.closedStreams.push(summary)
      const MAX_CLOSED = 20
      if (this.closedStreams.length > MAX_CLOSED) this.closedStreams.splice(0, this.closedStreams.length - MAX_CLOSED)
    }
  }

  // Helper method to check if Ollama is available
  async isOllamaAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`, { timeout: 5000 })
      return response.status === 200
    } catch {
      return false
    }
  }

  // Get available models from Ollama
  async getAvailableModels(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`, { timeout: 10000 })
      return response.data.models?.map((model: any) => model.name) || []
    } catch {
      return []
    }
  }
}
