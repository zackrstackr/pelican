// src/renderer/src/stores/enhancedMessageStore.ts - Production-ready streaming implementation
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware'
import { migrateRetrySlice } from './retryMigration'

// Clean up legacy canvas storage before initializing new store
localStorage.removeItem('canvas-store');
localStorage.removeItem('puffin-canvas-store');
import { useOllamaStore } from './useOllamaStore'
import { useCanvasStore as useCanvasUIStore } from './canvasStore'
import { useModelSettingsStore } from '@/stores/useModelSettingsStore'
import { z } from 'zod'
import { processMessageContent, extractCodeBlocks, hasCompleteFencedBlocks, detectCompletedFence } from '@/utils/codeExtraction'
import CanvasFeatureFlags from '@/utils/canvasFeatureFlags'

// Use the proper API-compliant Message type
const MessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  createdAt: z.number(),
  model: z.string().optional(),
  metadata: z.record(z.any()).optional(),
  // Extended properties for UI state
  isStreaming: z.boolean().optional(),
  error: z.boolean().optional(),
  latency: z.number().optional(),
  // Canvas integration properties
  wasHandledByCanvas: z.boolean().optional(),
  displayContent: z.string().optional(), // Filtered content for chat display
  codeBlocks: z.array(z.any()).optional() // Extracted code blocks
})

type Message = z.infer<typeof MessageSchema>

interface EnhancedMessageState {
  messages: Message[]
  isTyping: boolean
  conversationId: string // Stable conversation identifier
  
  // Streaming state
  isStreaming: boolean
  currentStreamId: string | null
  streamCleanup: (() => void) | null
  
  // Session tracking
  sessionId: string
  sessionStartTime: Date
  totalMessages: number
  averageLatency: number

  // Canvas staging (when Canvas is closed)
  pendingArtifacts: Array<{ path: string; content: string; language?: string }>
  
  // Canvas UI State (isolated slice for dirty tracking and autosave)
  canvas: {
    // Dirty state tracking per document
    dirtyDocs: Map<string, boolean>
    // Autosave scheduling per document  
    autosaveTimers: Map<string, number>
    // Save in progress state
    savingDocs: Set<string>
    // Last save timestamps
    lastSaved: Map<string, number>
    // Failure counts for exponential backoff
    saveFailures: Map<string, number>
    // Draft content getters per document
    draftGetters: Map<string, () => string>
    // Phase 4B: Recent files selection state (isolated)
    selectedFileId: string | null
    lastOpenedId: string | null
  },
  retryCooldownSec: number
  lastRetryAt: number | null
  retriedMessageIds: string[]
  retriedByMessageId: Record<string, true>
  hydrated: boolean
  
  // Actions  
  sendMessage: (message: Message | string) => Promise<void>
  startStream: (userMessage: Message) => Promise<void>
  stopStream: () => Promise<void>
  addUserMessage: (message: Message) => void
  addAIResponse: (message: Message | { id: string; role: 'assistant'; content: string }) => void
  addErrorMessage: (error: string) => void
  clearMessages: () => void
  setIsTyping: (typing: boolean) => void
  
  // Canvas integration
  markMessageAsHandledByCanvas: (messageId: string, codeBlocks: any[]) => void
  updateStreamingMessageForCanvas: (messageId: string, content: string) => void
  
  // Canvas UI Actions (isolated)
  setDirty: (docId: string, isDirty: boolean) => void
  scheduleAutosave: (docId: string, getDraft: () => string) => void
  clearAutosave: (docId: string) => void
  setSaving: (docId: string, saving: boolean) => void
  markSaveSuccess: (docId: string) => void
  markSaveFailure: (docId: string) => void
  isDirty: (docId: string) => boolean
  isSaving: (docId: string) => boolean
  getLastSaved: (docId: string) => number | null
  
  // Phase 4B: Recent files selection management (isolated)
  setSelectedFile: (fileId: string | null) => void
  setLastOpened: (fileId: string | null) => void
  getSelectedFile: () => string | null
  getLastOpened: () => string | null
  
  // Session management
  startNewSession: () => void
  getSessionMetrics: () => { duration: number; messageCount: number; avgLatency: number }

  // Staging controls
  stageArtifacts: (files: Array<{ path: string; content: string; language?: string }>) => void
  consumePendingArtifacts: () => Promise<void>

  // Persistence and retry
  persistTurnOnComplete: (sessionId: string, meta: { userContent: string; assistantContent: string; traceId?: string; tokens?: number }) => Promise<void>
  markRetried: (messageId: string) => void
  hasRetried: (messageId: string) => boolean
  markMessageRetried: (messageId: string) => void
  isMessageRetried: (messageId: string) => boolean
}

export const useEnhancedMessageStore = create<EnhancedMessageState>()(persist((set, get) => ({
  // State
  messages: [],
  isTyping: false,
  isStreaming: false,
  currentStreamId: null,
  streamCleanup: null,
  sessionId: `session_${Date.now()}`,
  sessionStartTime: new Date(),
  conversationId: `conv_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
  totalMessages: 0,
  averageLatency: 0,
  pendingArtifacts: [],
  
  // Canvas UI State initialization
  canvas: {
    dirtyDocs: new Map(),
    autosaveTimers: new Map(),
    savingDocs: new Set(),
    lastSaved: new Map(),
    saveFailures: new Map(),
    draftGetters: new Map(),
    selectedFileId: null,
    lastOpenedId: null
  },
  retryCooldownSec: 30,
  lastRetryAt: null as number | null,
  retriedMessageIds: [] as string[],
  retriedByMessageId: {} as Record<string, true>,
  hydrated: false,

  addUserMessage: (message: Message) => {
    set((state) => {
      // Idempotency: reject duplicate message IDs
      const existingMessage = state.messages.find(m => m.id === message.id)
      if (existingMessage) {
        return state // No change
      }
      
      // Process message content for Canvas integration
      const processed = processMessageContent(message.content)
      const enhancedMessage: Message = {
        ...message,
        displayContent: processed.narration,
        codeBlocks: processed.codeBlocks,
        wasHandledByCanvas: false
      }
      
      return {
        messages: [...state.messages, enhancedMessage],
        totalMessages: state.totalMessages + 1
      }
    })
  },

  startStream: async (userMessage: Message) => {
    const { addAIResponse, setIsTyping, isStreaming, streamCleanup } = get()
    
    // Idempotency: prevent multiple concurrent streams
    if (isStreaming) {
      return Promise.resolve()
    }
    
    const ollamaStore = useOllamaStore.getState() as any
    const model = (ollamaStore.currentModel ?? ollamaStore.selectedModel ?? ollamaStore.models?.[0]?.name) ?? 'llama3.2:latest'
    const ms = useModelSettingsStore.getState().getFor(model)

    
    set({ isStreaming: true })
    // User message already added by ChatInterface.handleSend

    const buffer: string[] = []
    const streamingMessageId = `streaming_${Date.now()}`
    
    // Create initial streaming message
    addAIResponse({ 
      id: streamingMessageId, 
      role: 'assistant', 
      content: '',
      createdAt: Date.now(),
      isStreaming: true 
    })

    // Event listener cleanup functions
    let removeChunkListener: (() => void) | null = null
    let removeCompleteListener: (() => void) | null = null  
    let removeErrorListener: (() => void) | null = null

    const cleanup = () => {
      console.log('🔍 TRACE-14: cleanup stream listeners - file:enhancedMessageStore.ts:98')
      if (removeChunkListener) {
        removeChunkListener()
        removeChunkListener = null
      }
      if (removeCompleteListener) {
        removeCompleteListener()
        removeCompleteListener = null
      }
      if (removeErrorListener) {
        removeErrorListener()
        removeErrorListener = null
      }
      // Clear cleanup reference
      set({ streamCleanup: null })
    }

    // Store cleanup function for external access (stopStream, unmount)
    set({ streamCleanup: cleanup })

    // Stream -> Canvas live integration (path + throttled FS write)
    let streamingCanvasPath: string | null = null
    let writeTimer: number | null = null
    const scheduleWrite = (path: string, content: string) => {
      if (writeTimer) {
        window.clearTimeout(writeTimer)
      }
      writeTimer = window.setTimeout(async () => {
        try { await window.api.canvas.write(path, content) } catch {}
      }, 500)
    }

    // rAF/interval-coalesced UI update ≤30Hz
    let uiTimer: number | null = null
    let lastVisibleContent = ''
    let lastCurrentContent = ''
    let lastCanvasHandled = false
    let lastCanvasFiles: Array<{ path: string; content: string; language: string }> = []
    const scheduleUIUpdate = () => {
      if (uiTimer) return
      uiTimer = window.setTimeout(() => {
        set((state) => ({
          messages: state.messages.map(msg => 
            msg.id === streamingMessageId 
              ? { 
                  ...msg, 
                  content: lastCurrentContent,
                  displayContent: lastVisibleContent,
                  isStreaming: true,
                  metadata: lastCanvasHandled ? {
                    ...msg.metadata,
                    canvasHandled: true,
                    files: lastCanvasFiles
                  } : msg.metadata
                }
              : msg
          )
        }))
        uiTimer = null
      }, 33)
    }

    const onChunk = async (data: { streamId: string; chunk: string; traceId?: string; metadata?: any }) => {
      if (!data?.chunk) return
      buffer.push(data.chunk)
      const currentContent = buffer.join('')

      // attach traceId once when available
      if (data.traceId) {
        set((state) => ({
          messages: state.messages.map(msg => 
            msg.id === streamingMessageId 
              ? { 
                  ...msg,
                  metadata: { ...msg.metadata, traceId: data.traceId }
                }
              : msg
          )
        }))
      }

      // Choose target: active file if present; otherwise hidden internal scratch
      if (!streamingCanvasPath) {
        const activePath = (window as any).__canvasActivePath as string | undefined
        if (activePath) {
          streamingCanvasPath = activePath
          window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: streamingCanvasPath } }))
        } else {
          const ts = new Date().toISOString().slice(0,19).replace(/:/g,'-')
          streamingCanvasPath = `.internal/stream-${ts}.md`
        }
      }
      // Only push live content to editor if we're targeting a visible file
      if (!streamingCanvasPath.startsWith('.internal/')) {
        window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: streamingCanvasPath, content: currentContent } }))
      }
      scheduleWrite(streamingCanvasPath, currentContent)
      
      let canvasHandled = false
      let visibleContent = currentContent
      let canvasFiles: Array<{ path: string; content: string; language: string }> = []
      
      // Canvas Pipeline V2: Streaming analysis with gate pattern
      const currentMessage = get().messages.find(m => m.id === streamingMessageId)
      if (!currentMessage?.metadata?.canvasHandled) {
        // Check for complete fenced blocks
        const hasCompleteFences = /```[\s\S]*?```/.test(currentContent)
        
        if (hasCompleteFences) {
          try {
            // Canvas Pipeline V2: Use non-hook Canvas processor
            const { processCanvasMessage } = await import('@/utils/canvasProcessor')
            
            const state = get()
            const activePathOpt = (window as any).__canvasActivePath as string | undefined
            const options: { targetPath?: string; targetContent?: string } = {}
            if (activePathOpt) options.targetPath = activePathOpt
            const analysis = await processCanvasMessage(currentContent, streamingMessageId, state.conversationId, options)
            
            if (analysis?.handled) {
              canvasHandled = true
              visibleContent = analysis.narration // Show narration only
              canvasFiles = analysis.files
              // Choose first artifact as live canvas target
              const first = canvasFiles[0]
              if (first) {
                const activePath = (window as any).__canvasActivePath as string | undefined
                const chosenPath = activePath || first.path
                if (streamingCanvasPath !== chosenPath) {
                  streamingCanvasPath = chosenPath
                  if (!chosenPath.startsWith('.internal/')) {
                    window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: chosenPath } }))
                  }
                }
                if (!chosenPath.startsWith('.internal/')) {
                  window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: chosenPath, content: first.content } }))
                }
                scheduleWrite(chosenPath, first.content)
              }
            }
          } catch (error) {
            console.warn('Canvas streaming analysis failed:', error)
          }
        }
      } else {
        // Already handled by Canvas, use existing visible content
        canvasHandled = true
        visibleContent = currentMessage?.displayContent || currentMessage?.content || currentContent
      }
      
      // Stage for coalesced UI update
      lastCurrentContent = currentContent
      lastVisibleContent = visibleContent
      lastCanvasHandled = canvasHandled
      lastCanvasFiles = canvasFiles
      scheduleUIUpdate()
      
      // Process content for Canvas integration
      const processed = processMessageContent(currentContent, false)
      
      // Canvas Pipeline V2: Feature flag gated Canvas handling
      if (CanvasFeatureFlags.isEnabled('AI_DIFF_OVERLAY')) {
        const hasCompleteFences = /```[\s\S]*?```/.test(currentContent)
        if (hasCompleteFences && processed.codeBlocks.length > 0) {
          // Notify Canvas integration hook about completed code blocks
          window.dispatchEvent(new CustomEvent('canvasCodeReady', {
            detail: {
              messageId: streamingMessageId,
              codeBlocks: processed.codeBlocks
            }
          }))
        }
      }
    }

    const onComplete = async (data?: { streamId: string; totalDuration?: number; tokenCount?: number; metadata?: any; traceId?: string }) => {
      const finalContent = buffer.join('')
      const processed = processMessageContent(finalContent, false)
      if (uiTimer) { window.clearTimeout(uiTimer); uiTimer = null }
      
      // Mark message as complete with final metadata
      set((state) => ({
        messages: state.messages.map(msg => 
          msg.id === streamingMessageId 
            ? { 
                ...msg, 
                content: finalContent,
                displayContent: processed.narration,
                codeBlocks: processed.codeBlocks,
                wasHandledByCanvas: false,
                isStreaming: false,
                metadata: {
                  ...msg.metadata,
                  tokens: data?.tokenCount,
                  totalDuration: data?.totalDuration,
                  ...data?.metadata,
                  traceId: data?.traceId || msg.metadata?.traceId
                }
              }
            : msg
        ),
        isStreaming: false, 
        currentStreamId: null
      }))
      setIsTyping(false)
      cleanup()

      // Persist turns on complete
      try {
        const userMsg = get().messages.slice().reverse().find(m => m.role === 'user')
        const sessionId = get().sessionId
        if (userMsg && sessionId) {
          const metaObj: any = { userContent: userMsg.content, assistantContent: finalContent, traceId: data?.traceId || (userMsg.metadata as any)?.traceId }
          if (typeof data?.tokenCount === 'number') metaObj.tokens = data.tokenCount
          await get().persistTurnOnComplete(sessionId, metaObj)
        }
      } catch {}
      
      // Final Canvas notification for completed message
      if (processed.codeBlocks.length > 0) {
        window.dispatchEvent(new CustomEvent('canvasCodeReady', {
          detail: {
            messageId: streamingMessageId,
            codeBlocks: processed.codeBlocks,
            isComplete: true
          }
        }))
        // Persist final artifacts
        try {
          const { processCanvasMessage } = await import('@/utils/canvasProcessor')
          const state = get()
          const activePath = (window as any).__canvasActivePath as string | undefined
          let targetContent: string | undefined
          if (activePath) {
            try {
              const readRes = await window.api.canvas.read(activePath)
              targetContent = typeof readRes === 'string' ? readRes : readRes?.content
            } catch {}
          }
          const opts2: { targetPath?: string; targetContent?: string } = {}
          if (activePath) opts2.targetPath = activePath
          if (typeof targetContent === 'string') opts2.targetContent = targetContent
          const analysis = await processCanvasMessage(finalContent, streamingMessageId, state.conversationId, opts2)
          if (analysis?.handled) {
            const activePathNow = (window as any).__canvasActivePath as string | undefined
            const canvasOpen = useCanvasUIStore.getState().open
            if (!canvasOpen) {
              // Guard: Canvas closed -> stage and notify; do not write
              get().stageArtifacts(analysis.files || [])
              get().addErrorMessage('Canvas is closed. Open Canvas to save artifacts.')
            } else if (activePathNow) {
              // analysis already respects targetPath; write only when provided
              const file = (analysis.files || []).find(f => f.path === activePathNow)
              if (file) {
                await window.api.canvas.write(activePathNow, file.content)
                window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: activePathNow } }))
                window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: activePathNow, content: file.content } }))
              }
            } else {
              const canvasOpenNow = useCanvasUIStore.getState().open
              const files = analysis.files || []
              if (!canvasOpenNow) {
                get().stageArtifacts(files)
                get().addErrorMessage('Canvas is closed. Open Canvas to save artifacts.')
              } else {
                // No active file; force user choice
                const first = files[0]
                const suggestion = first?.path || 'new.html'
                let input: string | null | undefined
                try {
                  input = window.prompt('Save Canvas artifact as:', suggestion)
                } catch {
                  input = suggestion
                }
                if (!input) {
                  get().stageArtifacts(files)
                  return
                }
                if (input.startsWith('/') || input.includes('..')) {
                  window.alert('Invalid path. Use a relative path within workspace.')
                  get().stageArtifacts(files)
                  return
                }
                await window.api.canvas.writeVersioned(input, first.content)
                window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: input } }))
                window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: input, content: first.content } }))
              }
            }
          }
        } catch (e) {
          console.warn('Canvas final save failed:', e)
        }
      }
    }

    const onError = (data: { streamId: string; error: string; code?: string; traceId?: string } | string) => {
      const errorMessage = typeof data === 'string' ? data : data.error
      console.error('Stream error:', errorMessage)
      
      // Replace streaming message with error message
      set((state) => ({
        messages: state.messages.map(msg => 
          msg.id === streamingMessageId 
            ? { 
                ...msg, 
                content: `Error: ${errorMessage || 'Streaming failed'}`,
                isStreaming: false,
                error: true,
                metadata: {
                  ...msg.metadata,
                  errorCode: typeof data === 'string' ? undefined : data.code,
                  traceId: typeof data === 'string' ? msg.metadata?.traceId : (data.traceId || msg.metadata?.traceId)
                }
              }
            : msg
        ),
        isStreaming: false, 
        currentStreamId: null
      }))
      setIsTyping(false)
      cleanup()
    }

    try {
      // Register event listeners with proper typing
      console.log('🔍 TRACE-13: registering stream listeners - messageId:', userMessage.id, 'file:enhancedMessageStore.ts:176')
      removeChunkListener = window.api.onChatStreamChunk(onChunk) || (() => {})
      removeCompleteListener = window.api.onChatStreamComplete(onComplete) || (() => {})
      removeErrorListener = window.api.onChatStreamError(onError) || (() => {})

      setIsTyping(true)
      
      console.log('🔍 TRACE-11: calling window.api.startChatStream - messageId:', userMessage.id, 'file:enhancedMessageStore.ts:182')
      
      const response = await window.api.startChatStream({
        message: userMessage.content,
        systemPrompt: ms.persona ? `Persona: ${ms.persona}` : '',
        model,
        temperature: ms.temperature,
        topP: ms.topP,
        topK: ms.topK,
        repeatPenalty: ms.repeatPenalty,
        seed: ms.seed ?? undefined,
        stop: ms.stop && ms.stop.length ? ms.stop : undefined,
        maxTokens: ms.maxTokens
      })
      
      if (!response.success) {
        throw new Error(response.error || 'Failed to start stream')
      }
      
      const streamId = response.data?.streamId || null
      set({ currentStreamId: streamId })
      
    } catch (error: any) {
      onError(error?.message || 'Unknown streaming error')
    }
  },

  stopStream: async () => {
    const { currentStreamId, streamCleanup } = get()
    console.log('🔍 TRACE-16: stopStream called - streamId:', currentStreamId, 'file:enhancedMessageStore.ts:228')
    
    if (!currentStreamId) {
      // Always return resolved Promise - never undefined!
      return Promise.resolve()
    }
    
    // Cleanup listeners first
    if (streamCleanup) {
      streamCleanup()
    }
    
    try { 
      await window.api.stopChatStream(currentStreamId) 
    } catch (error) {
      console.error('Error stopping stream:', error)
    }
    
    set({ isStreaming: false, currentStreamId: null, streamCleanup: null })
  },

  sendMessage: async (messageInput: Message | string) => {
    console.log('🔍 TRACE-9: store.sendMessage - input:', typeof messageInput === 'string' ? 'string' : messageInput.id, 'file:enhancedMessageStore.ts:217')
    // Create proper Message object
    let userMessage: Message
    
    if (typeof messageInput === 'string') {
      userMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: messageInput,
        createdAt: Date.now()
      }
      // Only add user message if it's a new string input (direct API usage)
      // For Message objects, assume the caller has already added it optimistically
      console.log('🔍 TRACE-10a: store.sendMessage calling addUserMessage for string input - messageId:', userMessage.id, 'file:enhancedMessageStore.ts:230')
      get().addUserMessage(userMessage)
    } else {
      userMessage = messageInput
      // REMOVED: addUserMessage call for Message objects - already added by ChatInterface.handleSend
      console.log('🔍 TRACE-10b: store.sendMessage skipping addUserMessage for Message object - messageId:', userMessage.id, 'file:enhancedMessageStore.ts:233')
    }

    // Trigger AI response for user messages
    if (userMessage.role === 'user') {
      const { setIsTyping, addAIResponse, addErrorMessage } = get()
      
      try {
        setIsTyping(true)
        const startTime = Date.now()
        
        // Get model from Ollama store
        const ollamaStore = useOllamaStore.getState() as any
        const model = (ollamaStore.currentModel ?? ollamaStore.selectedModel ?? ollamaStore.models?.[0]?.name) ?? 'llama3.2:latest'
        const ms = useModelSettingsStore.getState().getFor(model)

        
        // Call AI via window.api
        console.log('🔍 TRACE-12: calling window.api.chatWithAI - messageId:', userMessage.id, 'file:enhancedMessageStore.ts:252')
        
        const response = await window.api.chatWithAI({
          message: userMessage.content,
          systemPrompt: ms.persona ? `Persona: ${ms.persona}` : '',
          model,
          temperature: ms.temperature,
          topP: ms.topP,
          topK: ms.topK,
          repeatPenalty: ms.repeatPenalty,
          seed: ms.seed ?? undefined,
          stop: ms.stop && ms.stop.length ? ms.stop : undefined,
          maxTokens: ms.maxTokens
        })

        const latency = Date.now() - startTime

        if (response.success && response.data) {
          addAIResponse({
            id: crypto.randomUUID(),
            role: 'assistant',
            content: response.data.response || '',
            createdAt: Date.now(),
            latency,
            model,
            metadata: {
              tokens: response.data.tokens
            }
          })
        } else {
          addErrorMessage(`AI Error: ${response.error || 'Unknown error'}`)
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
        console.error('Enhanced message store AI call failed:', error)
        get().addErrorMessage(`Failed to get AI response: ${errorMessage}`)
      } finally {
        setIsTyping(false)
      }
    }
  },

  addAIResponse: async (messageInput: Message | { id: string; role: 'assistant'; content: string }) => {
    console.log('🔍 TRACE-15: store.addAIResponse - messageId:', typeof messageInput === 'object' && 'id' in messageInput ? messageInput.id : 'no-id', 'file:enhancedMessageStore.ts:298')
    let message: Message
    
    if ('createdAt' in messageInput) {
      // Already a complete Message object
      message = messageInput as Message
    } else {
      // Convert minimal object to full Message
      message = {
        id: messageInput.id || crypto.randomUUID(),
        role: 'assistant',
        content: messageInput.content,
        createdAt: Date.now()
      }
    }
    
    // Canvas Pipeline V2: Non-stream analysis
    if (!message.isStreaming) {
      try {
        // Canvas Pipeline V2: Use non-hook Canvas processor
        const { processCanvasMessage } = await import('@/utils/canvasProcessor')
        const state = get()
        const activePath = (window as any).__canvasActivePath as string | undefined
        let targetContent: string | undefined
        if (activePath) {
          try {
            const readRes = await window.api.canvas.read(activePath)
            targetContent = typeof readRes === 'string' ? readRes : readRes?.content
          } catch {}
        }
        const opts3: { targetPath?: string; targetContent?: string } = {}
        if (activePath) opts3.targetPath = activePath
        if (typeof targetContent === 'string') opts3.targetContent = targetContent
        const canvasAnalysis = await processCanvasMessage(message.content, message.id, state.conversationId, opts3)
        
        if (canvasAnalysis?.handled) {
          // Canvas handled: strip fences, set metadata  
          message = {
            ...message,
            content: canvasAnalysis.narration, // Fences stripped
            metadata: {
              ...message.metadata,
              canvasHandled: true,
              files: canvasAnalysis.files
            }
          }
          // Persist artifacts to workspace with write guard and bind target context
          const canvasOpen = useCanvasUIStore.getState().open
          if (!canvasOpen) {
            get().stageArtifacts(canvasAnalysis.files || [])
            get().addErrorMessage('Canvas is closed. Open Canvas to save artifacts.')
          } else {
            if (activePath && canvasAnalysis.files?.length) {
              const file = canvasAnalysis.files.find(f => f.path === activePath) || canvasAnalysis.files[0]
              await window.api.canvas.write(activePath, file.content)
              window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: activePath } }))
              window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: activePath, content: file.content } }))
            } else if (canvasAnalysis.files?.length) {
              const first = canvasAnalysis.files[0]
              const suggestion = first?.path || 'new.html'
              let input: string | null | undefined
              try { input = window.prompt('Save Canvas artifact as:', suggestion) } catch { input = suggestion }
              if (!input) {
                get().stageArtifacts(canvasAnalysis.files)
              } else if (input.startsWith('/') || input.includes('..')) {
                window.alert('Invalid path. Use a relative path within workspace.')
                get().stageArtifacts(canvasAnalysis.files)
              } else {
                await window.api.canvas.writeVersioned(input, first.content)
                window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: input } }))
                window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: input, content: first.content } }))
              }
            }
          }
        }
      } catch (error) {
        console.warn('Canvas analysis failed:', error)
      }
    }
    
    set((state) => {
      // Find existing message with same ID (for streaming updates)
      const existingIndex = state.messages.findIndex(m => m.id === message.id)
      
      let newMessages: Message[]
      if (existingIndex >= 0) {
        newMessages = [...state.messages]
        newMessages[existingIndex] = message
      } else {
        newMessages = [...state.messages, message]
      }
      
      // Update average latency if this message has latency data
      const newLatency = message.latency || 0
      const newAverage = state.averageLatency > 0 
        ? (state.averageLatency + newLatency) / 2 
        : newLatency

      return {
        messages: newMessages,
        isTyping: false,
        averageLatency: newAverage
      }
    })
  },

  addErrorMessage: (error: string) => {
    const message: Message = {
      id: crypto.randomUUID(),
      role: 'system',
      content: `Error: ${error}`,
      createdAt: Date.now(),
      error: true
    }
    
    set((state) => ({
      messages: [...state.messages, message],
      isTyping: false
    }))
  },

  clearMessages: () => set({
    messages: [],
    totalMessages: 0,
    averageLatency: 0
  }),

  setIsTyping: (typing: boolean) => set({ isTyping: typing }),

  startNewSession: () => set({
    sessionId: `session_${Date.now()}`,
    sessionStartTime: new Date(),
    messages: [],
    totalMessages: 0,
    averageLatency: 0
  }),

  getSessionMetrics: () => {
    const state = get()
    return {
      duration: Date.now() - state.sessionStartTime.getTime(),
      messageCount: state.totalMessages,
      avgLatency: state.averageLatency
    }
  },

  // Export functions for compatibility with ShareExportMenu
  exportAsJSON: () => {
    const { messages } = get()
    return {
      exportedAt: new Date().toISOString(),
      messageCount: messages.length,
      messages: messages.map(msg => ({
        ...msg,
        timestamp: new Date(msg.createdAt).toISOString()
      }))
    }
  },
  
  exportAsMarkdown: () => {
    const { messages } = get()
    const header = `# Puffin Chat Export\n\nExported on: ${new Date().toLocaleString()}\nTotal messages: ${messages.length}\n\n---\n\n`
    
    const content = messages.map(msg => {
      const timestamp = new Date(msg.createdAt).toLocaleString()
      const role = msg.role === 'user' ? '**User**' : msg.role === 'assistant' ? '**Assistant**' : '**System**'
      const model = msg.model ? ` (${msg.model})` : ''
      
      return `## ${role}${model}\n*${timestamp}*\n\n${msg.content}\n\n---\n`
    }).join('\n')
    
    return header + content
  },
  
  getLastAssistantMessage: () => {
    const { messages } = get()
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') {
        return messages[i]
      }
    }
    return null
  },

  // Canvas Pipeline V2 integration methods  
  markMessageAsHandledByCanvas: (messageId: string, files: Array<{ path: string; content: string; language: string }>) => {
    set((state) => ({
      messages: state.messages.map(msg => 
        msg.id === messageId 
          ? { 
              ...msg, 
              wasHandledByCanvas: true,
              metadata: {
                ...msg.metadata,
                canvasHandled: true,
                files: files
              }
            }
          : msg
      )
    }))
    
    // Update dev tap
    const __isDev = import.meta.env.DEV
    if (__isDev) {
      (window as any).__lastChatCommit = {
        messageId,
        canvasHandled: true,
        files
      }
    }
  },

  updateStreamingMessageForCanvas: (messageId: string, content: string) => {
    const processed = processMessageContent(content, false)
    
    set((state) => ({
      messages: state.messages.map(msg => 
        msg.id === messageId 
          ? { 
              ...msg, 
              content,
              displayContent: processed.narration,
              codeBlocks: processed.codeBlocks
            }
          : msg
      )
    }))
  },

  stageArtifacts: (files) => {
    if (!files || files.length === 0) return
    set((state) => {
      const next = [...state.pendingArtifacts, ...files]
      try {
        const prevCount = Number(localStorage.getItem('canvas-pending-count') || '0')
        localStorage.setItem('canvas-pending-count', String(prevCount + files.length))
        window.dispatchEvent(new CustomEvent('canvas:pendingWrites', { detail: { count: prevCount + files.length } }))
      } catch {}
      return { pendingArtifacts: next }
    })
  },

  consumePendingArtifacts: async () => {
    const { pendingArtifacts } = get()
    if (!pendingArtifacts || pendingArtifacts.length === 0) return
    const fs = (window as any).api?.canvas
    const visible = pendingArtifacts.filter((f) => !f.path?.startsWith?.('.internal/'))
    for (const f of visible) {
      try {
        const suggestion = f.path || 'new.html'
        let input: string | null | undefined
        try { input = window.prompt(`You created an artifact while Canvas was closed. Save as:`, suggestion) } catch { input = suggestion }
        if (!input) continue
        if (input.startsWith('/') || input.includes('..')) {
          window.alert('Invalid path. Use a relative path within workspace.')
          continue
        }
        await fs.writeVersioned?.(input, f.content) ?? fs.write(input, f.content)
        window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: input } }))
        window.dispatchEvent(new CustomEvent('canvas:updateContent', { detail: { path: input, content: f.content } }))
      } catch (e) {
        console.warn('Failed to persist staged artifact:', e)
      }
    }
    set({ pendingArtifacts: [] })
    try {
      localStorage.removeItem('canvas-pending-count')
      window.dispatchEvent(new CustomEvent('canvas:pendingWrites', { detail: { count: 0 } }))
    } catch {}
  },

  persistTurnOnComplete: async (sessionId, meta) => {
    try {
      const now = Date.now()
      // dedupe by traceId
      const existing = get().messages.find(m => m.metadata?.traceId === meta.traceId && m.role === 'assistant')
      if (existing) return
      await (window as any).api?.memory?.append?.(sessionId, { role: 'user', content: meta.userContent, createdAt: now, traceId: meta.traceId })
      await (window as any).api?.memory?.append?.(sessionId, { role: 'assistant', content: meta.assistantContent, createdAt: now, tokens: meta.tokens, traceId: meta.traceId })
      await (window as any).api?.memory?.summarizeIfNeeded?.(sessionId)
      window.dispatchEvent(new CustomEvent('memory:turn_persisted', { detail: { sessionId, traceId: meta.traceId } }))
    } catch (e) {
      console.warn('persistTurnOnComplete failed:', e)
    }
  },

  markRetried: (messageId: string) => {
    set((state) => ({ lastRetryAt: Date.now(), retriedMessageIds: Array.from(new Set([...(state.retriedMessageIds||[]), messageId])) }))
  },
  hasRetried: (messageId: string) => {
    const state = get()
    return (state.retriedMessageIds||[]).includes(messageId)
  },
  markMessageRetried: (messageId: string) => {
    set((state) => ({
      retriedByMessageId: { ...(state.retriedByMessageId||{}), [messageId]: true },
      messages: state.messages.map(m => m.id === messageId ? { ...m, metadata: { ...(m.metadata||{}), retriedOnce: true } } : m)
    }))
  },
  isMessageRetried: (messageId: string) => {
    const state = get()
    return Boolean((state.retriedByMessageId||{})[messageId])
  },

  // Canvas UI Actions Implementation (isolated from chat state)
  setDirty: (docId: string, isDirty: boolean) => {
    set((state) => {
      const newDirtyDocs = new Map(state.canvas.dirtyDocs)
      if (isDirty) {
        newDirtyDocs.set(docId, true)
      } else {
        newDirtyDocs.delete(docId)
      }
      return {
        canvas: {
          ...state.canvas,
          dirtyDocs: newDirtyDocs
        }
      }
    })
  },

  scheduleAutosave: (docId: string, getDraft: () => string) => {
    const state = get()
    
    // Clear existing timer
    const existingTimer = state.canvas.autosaveTimers.get(docId)
    if (existingTimer) {
      window.clearTimeout(existingTimer)
    }
    
    // Store draft getter
    state.canvas.draftGetters.set(docId, getDraft)
    
    // Calculate backoff delay based on failure count
    const failures = state.canvas.saveFailures.get(docId) || 0
    const baseDelay = 1000 // 1 second base
    const backoffDelay = Math.min(baseDelay * Math.pow(2, failures), 30000) // Max 30s
    
    // Simplified scheduling with direct setTimeout
    const performAutosave = async () => {
      const currentState = get()
      const getDraftFn = currentState.canvas.draftGetters.get(docId)
      
      if (!getDraftFn || currentState.canvas.savingDocs.has(docId)) return
      
      try {
        get().setSaving(docId, true)
        const content = getDraftFn()
        await window.api.canvas.write(docId, content)
        get().markSaveSuccess(docId)
        
        // Emit autosave telemetry
        window.dispatchEvent(new CustomEvent('canvas:autosaved', {
          detail: { docId, size: content.length }
        }))
      } catch (error) {
        console.warn(`Autosave failed for ${docId}:`, error)
        get().markSaveFailure(docId)
        
        // Emit failure telemetry
        window.dispatchEvent(new CustomEvent('canvas:autosave_failed', {
          detail: { docId, error: error instanceof Error ? error.message : String(error) }
        }))
      } finally {
        get().setSaving(docId, false)
        get().clearAutosave(docId)
      }
    }
    
    // Schedule autosave with setTimeout 
    const timeoutId = window.setTimeout(() => {
      performAutosave().catch(console.error)
    }, backoffDelay)
    
    set((state) => {
      const newTimers = new Map(state.canvas.autosaveTimers)
      newTimers.set(docId, timeoutId)
      return {
        canvas: {
          ...state.canvas,
          autosaveTimers: newTimers
        }
      }
    })


  },

  clearAutosave: (docId: string) => {
    set((state) => {
      const existingTimer = state.canvas.autosaveTimers.get(docId)
      if (existingTimer) {
        window.clearTimeout(existingTimer)
      }
      
      const newTimers = new Map(state.canvas.autosaveTimers)
      newTimers.delete(docId)
      
      const newGetters = new Map(state.canvas.draftGetters)
      newGetters.delete(docId)
      
      return {
        canvas: {
          ...state.canvas,
          autosaveTimers: newTimers,
          draftGetters: newGetters
        }
      }
    })
  },

  setSaving: (docId: string, saving: boolean) => {
    set((state) => {
      const newSavingDocs = new Set(state.canvas.savingDocs)
      if (saving) {
        newSavingDocs.add(docId)
      } else {
        newSavingDocs.delete(docId)
      }
      return {
        canvas: {
          ...state.canvas,
          savingDocs: newSavingDocs
        }
      }
    })
  },

  markSaveSuccess: (docId: string) => {
    set((state) => {
      const newLastSaved = new Map(state.canvas.lastSaved)
      newLastSaved.set(docId, Date.now())
      
      const newFailures = new Map(state.canvas.saveFailures)
      newFailures.delete(docId) // Reset failure count on success
      
      return {
        canvas: {
          ...state.canvas,
          lastSaved: newLastSaved,
          saveFailures: newFailures
        }
      }
    })
  },

  markSaveFailure: (docId: string) => {
    set((state) => {
      const newFailures = new Map(state.canvas.saveFailures)
      const currentFailures = newFailures.get(docId) || 0
      newFailures.set(docId, currentFailures + 1)
      
      return {
        canvas: {
          ...state.canvas,
          saveFailures: newFailures
        }
      }
    })
  },

  isDirty: (docId: string) => {
    const state = get()
    return state.canvas.dirtyDocs.get(docId) || false
  },

  isSaving: (docId: string) => {
    const state = get()
    return state.canvas.savingDocs.has(docId)
  },

  getLastSaved: (docId: string) => {
    const state = get()
    return state.canvas.lastSaved.get(docId) || null
  },

  // Phase 4B: Recent files selection management (isolated)
  setSelectedFile: (fileId: string | null) => {
    set((state) => ({
      canvas: {
        ...state.canvas,
        selectedFileId: fileId
      }
    }))
  },

  setLastOpened: (fileId: string | null) => {
    set((state) => ({
      canvas: {
        ...state.canvas,
        lastOpenedId: fileId
      }
    }))
  },

  getSelectedFile: () => {
    const state = get()
    return state.canvas.selectedFileId
  },

  getLastOpened: () => {
    const state = get()
    return state.canvas.lastOpenedId
  }
  }), {
  name: 'enhanced-message-store',
  storage: createJSONStorage(() => localStorage),
  version: 2,
  onRehydrateStorage: () => (state, error) => {
    if (error) {
      console.warn('retry slice hydration failed:', error)
    } else {
      // Defer to ensure store is initialized
      window.setTimeout(() => { try { useEnhancedMessageStore.setState({ hydrated: true }) } catch {} }, 0)
    }
  },
  partialize: (state) => ({
    retriedByMessageId: state.retriedByMessageId,
    lastRetryAt: state.lastRetryAt,
    retryCooldownSec: state.retryCooldownSec,
    retriedMessageIds: (state as any).retriedMessageIds
  }),
  migrate: (persisted: any, from) => migrateRetrySlice(persisted, from)
}))

// Helper: choose best code block content for a target file path
function selectBestBlockForPath(blocks: Array<{ language: string | null; content: string }>, path: string): { content: string } | null {
  if (!Array.isArray(blocks) || blocks.length === 0) return null
  const ext = (path.split('.').pop() || '').toLowerCase()
  const byLang: Record<string,string[]> = {}
  for (const b of blocks) {
    const lang = (b.language || '').toLowerCase()
    if (!byLang[lang]) byLang[lang] = []
    byLang[lang].push(b.content)
  }
  const matches: Record<string,string[]> = {
    html: [...(byLang['html']||[]), ...(byLang['htm']||[])],
    tsx: [...(byLang['tsx']||[]), ...(byLang['typescriptreact']||[])],
    jsx: [...(byLang['jsx']||[]), ...(byLang['javascriptreact']||[])],
    ts: [...(byLang['ts']||[]), ...(byLang['typescript']||[])],
    js: [...(byLang['js']||[]), ...(byLang['javascript']||[])],
    css: [...(byLang['css']||[])],
    md: [...(byLang['md']||[]), ...(byLang['markdown']||[])],
    json: [...(byLang['json']||[])],
    py: [...(byLang['py']||[]), ...(byLang['python']||[])],
  }
  const list = matches[ext]
  if (list && list.length) return { content: list[list.length-1] }
  if (blocks.length === 1) return { content: blocks[0].content }
  return null
}
