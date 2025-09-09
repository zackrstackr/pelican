import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { useCanvasStore } from '@/stores/canvasStore'
import { useCanvasStore as useCanvasFSStore } from '@/stores/useCanvasStore'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'
import { useOllamaStore } from '@/stores/useOllamaStore'
import { useAiStore } from '@/stores/aiStore'
import { detectLanguage } from '@/utils/languageDetection'
import { processCanvasMessage } from '@/utils/canvasProcessor'

// UI Components
import InputBar from '@/components/InputBar'
import ChatMessageList from '@/components/ChatMessageList'
import AIDiffOverlay from '@/components/canvas/AIDiffOverlay'
import { BlurFade } from '@/components/ui/blur-fade'
import { AnimatedCircularProgressBar } from '@/components/ui/animated-circular-progress-bar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import ModelSettingsSheet from '@/components/overlays/ModelSettingsSheet'
import { useModelSettingsStore, DEFAULT_SETTINGS } from '@/stores/useModelSettingsStore'
import ShareExportMenu from '@/components/overlays/ShareExportMenu'
import SettingsSheet from '@/components/overlays/SettingsSheet'
import { useSettingsStore } from '@/stores/useSettingsStore'

// Icons
import { Wifi, WifiOff, ChevronDown, Code2, Trash, PlusCircle, Bookmark, Globe } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'

// Types
import type { Message } from '@/types/chat'

// Automatic Canvas Writing (Restored) + Enhanced Diff Overlay
const processAIResponseForCanvas = async (
  text: string, 
  messageId: string,
  conversationId: string
): Promise<void> => {
  try {
    // STEP 1: IMMEDIATE CANVAS WRITING (like before) 
    // FIXED: Proper code block detection
    const hasCodeBlocks = /```[\w]*\n[\s\S]*?```/g.test(text)
    const lang = detectLanguage(text) ?? "txt"
    const manyLines = text.split("\n").filter(l => l.trim()).length > 8
    
    if (hasCodeBlocks || manyLines) {
      const fsStore = useCanvasFSStore.getState()
      const activePath = (window as any).__canvasActivePath as string | undefined
      const safeExt = lang === 'txt' ? 'md' : lang
      const ts = new Date().toISOString().slice(0, 19).replace(/:/g,'-')
      const internalPath = `.internal/assistant-${ts}.${safeExt}`
      const targetPath = activePath && typeof activePath === 'string' ? activePath : internalPath
      
      // Open canvas first if closed
      const canvasStore = useCanvasStore.getState()
      if (!canvasStore.open) {
        canvasStore.openCanvas()
      }

      try {
        // IMMEDIATE WRITE - Files appear in canvas instantly like before
        await fsStore.write(targetPath, text)
        console.log('🎨 Code automatically written to Canvas:', { 
          targetPath, 
          activePath: !!activePath, 
          lang, 
          lines: manyLines,
          hasCodeBlocks
        })
        
        if (activePath) {
          window.dispatchEvent(new CustomEvent('canvas:openWithPath', { detail: { path: activePath } }))
        }
      } catch (err) {
        console.error('Failed to write canvas file:', err)
      }
    }

    // STEP 2: AIDiffOverlay for existing file modifications  
    if (hasCodeBlocks) {
      const result = await processCanvasMessage(text, messageId, conversationId, {
        targetPath: (window as any).__canvasActivePath
      })
    
    if (!result.handled || !result.files.length) {
      return // No code blocks found for diff overlay
    }
    
    // Get AI store for diff overlay management (only for existing file changes)
    const aiStore = useAiStore.getState()
    
    // Process each file as a diff suggestion (for future enhancements)
    for (const file of result.files) {
      const suggestionId = crypto.randomUUID()
      
      // Determine if we have existing content to diff against
      let originalCode = ''
      if (file.path && !file.path.includes('.internal')) {
        try {
          const fsStore = useCanvasFSStore.getState()
          const fileData = await fsStore.read(file.path)
          originalCode = fileData
        } catch {
          // File doesn't exist yet, so originalCode stays empty
        }
      }
      
      // Only show diff overlay for existing files with changes
      if (originalCode && originalCode !== file.content) {
        const suggestion = {
          id: suggestionId,
          messageId,
          originalCode,
          suggestedCode: file.content,
          language: file.language,
          confidence: calculateConfidence(file.content, file.language),
          targetPath: file.path
        }
        
        // Queue suggestion for diff overlay (enhancement for existing files)
        aiStore.queueSuggestion(suggestion)
        
        console.log('🔍 Diff suggestion queued for existing file:', {
          suggestionId,
          language: file.language,
          path: file.path
        })
      }
    }
    }
    
  } catch (error) {
    console.error('Failed to process AI response for canvas:', error)
  }
}

// Helper function to calculate suggestion confidence
function calculateConfidence(content: string, language: string): number {
  let confidence = 0.5 // Base confidence
  
  // Language-specific patterns
  if (language !== 'plaintext' && language !== 'txt') {
    confidence += 0.2
  }
  
  // Content quality indicators
  if (content.length > 50) confidence += 0.1
  if (content.includes('function') || content.includes('class')) confidence += 0.1
  if (content.includes('import') || content.includes('from')) confidence += 0.1
  if (content.split('\n').length > 5) confidence += 0.1
  
  return Math.min(1.0, confidence)
}

// Memory and Connection Types
type MemoryHealth = 'good' | 'warning' | 'full' | 'offline'

interface ConnectionStatus {
  ollama: boolean
  chroma: boolean
  memory: MemoryHealth
  lastUpdate: number
}

interface BadgeItem {
  id: string
  label: string
  variant: 'default' | 'secondary' | 'destructive' | 'outline'
  icon: React.ComponentType<{ className?: string | undefined }>
}

export default function ChatInterface(): JSX.Element {
  // Canonical store usage - exactly as specified
  const { 
    isTreeOpen,
    open: isCanvasOpen, 
    openCanvas, 
    closeCanvas, 
    toggleTree
  } = useCanvasStore()

  // Enhanced message store
  const {
    messages,
    isTyping,
    sendMessage,
    startStream,
    stopStream,
    isStreaming,
    addUserMessage,
    addAIResponse,
    addErrorMessage,
    setIsTyping,
    clearMessages
  } = useEnhancedMessageStore()

  // Global model store
  const {
    currentModel,
    selectedModel,
    models: availableModels,
    setCurrentModel,
    setSelectedModel,
    setModels,
    setDefaultModel,
    defaultModel,
    isLoading: modelsLoading,
    error: modelsError
  } = useOllamaStore()
  
  // AI diff overlay store
  const {
    isVisible: isDiffVisible,
    currentSuggestion,
    isProcessing: isDiffProcessing,
    acceptSuggestion,
    rejectSuggestion,
    applySuggestion,
    hideDiffOverlay
  } = useAiStore()
  
  // Local component state
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    ollama: false,
    chroma: false,
    memory: 'offline',
    lastUpdate: 0
  })

  const [inputValue, setInputValue] = useState('')
  const streamingEnabled = useSettingsStore((s) => s.streamingEnabled)
  const [contextFiles, setContextFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Stable state for Model Settings popover (button to the right of model selector)
  const [modelSettingsOpen, setModelSettingsOpen] = useState(false)
  const iconClasses = "w-6 h-6"
  
  const handleWorldInteraction = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault()
    if (!e.currentTarget) return
    // TODO: Implement world settings interaction
    console.log('World interaction initiated')
    window.dispatchEvent(new Event('world-settings:open'))
  }, [])
  
  // Refs
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  // Computed values
  const streamingMessage = useMemo(() => {
    const lastMessage = messages[messages.length - 1]
    return lastMessage?.isStreaming ? lastMessage.content : ''
  }, [messages])

  const safeMessages: Message[] = useMemo(
    () =>
      messages.map((msg) => ({
        ...msg,
        isStreaming: msg.isStreaming ?? false,
        error: msg.error ?? false,
        latency: msg.latency ?? 0,
        model: msg.model ?? '',
      })),
    [messages]
  )

  const modelItems = useMemo(
    () =>
      availableModels.map((model) => ({
        id: model.name,
        label: model.name,
        isActive: model.name === (currentModel || selectedModel),
        category: model.name.includes('code') ? 'code' : model.name.includes('vision') ? 'vision' : 'general'
      })),
    [availableModels, currentModel, selectedModel]
  )

  // Load model settings on mount (once)
  useEffect(() => { try { useModelSettingsStore.getState().load() } catch {} }, [])

  // Canvas update notification removed per request

  const formattedMessages = useMemo<Message[]>(() => {
    const seen = new Set<string>()
    return messages.map((msg) => {
      let id = msg.id
      if (seen.has(id)) {
        id = crypto.randomUUID()
      }
      seen.add(id)
      return {
        id,
        role: msg.role,
        content: msg.content,
        createdAt: msg.createdAt,
        model: msg.model,
        metadata: {
          tokens: (msg as { tokens?: number }).tokens,
          hasCodeBlocks: msg.content.includes('```'),
          canvasContext: (msg as { canvasContext?: unknown }).canvasContext
        },
        isStreaming: false,
        error: msg.error,
        latency: msg.latency
      }
    })
  }, [messages])

  // AI diff overlay integration - process AI responses for code suggestions
  useEffect(() => {
    const lastMessage = messages[messages.length - 1]
    if (lastMessage?.role === 'assistant' && lastMessage.content && !lastMessage.isStreaming) {
      // Generate conversation ID from first few messages or use a default
      const conversationId = messages.length > 0 ? 
        `conv-${messages[0]?.id?.slice(0, 8) || 'default'}` : 
        'conv-default'
      
      void processAIResponseForCanvas(
        lastMessage.content,
        lastMessage.id,
        conversationId
      )
    }
  }, [messages])

  // Focus management
  useEffect(() => {
    if (!isCanvasOpen && inputRef.current) {
      setTimeout(() => {
        inputRef.current?.focus()
      }, 100)
    }
  }, [isCanvasOpen])

  // Message handling with context
  const buildContextualMessage = useCallback(
    (message: string, contextFiles?: File[]) => {
      const enhancedContent = message
      const meta: Record<string, unknown> = {}
      
      if (contextFiles && contextFiles.length > 0) {
        meta.contextFiles = contextFiles.map((f) => ({ name: f.name, size: f.size, type: f.type }))
      }
      // Attach current model settings for downstream usage
      try {
        const activeModel = (currentModel || selectedModel) || 'default'
        const s = useModelSettingsStore.getState().getFor(activeModel)
        meta.modelSettings = s
      } catch {}
      
      return { content: enhancedContent, metadata: meta }
    },
    [currentModel, selectedModel]
  )

  // Main send handler
  const handleSend = useCallback(
    async (message: string, attachments?: File[]) => {
      if (!message.trim() || isTyping) return
      if (!(currentModel || selectedModel)) {
        addErrorMessage('Please select a model before sending.')
        return
      }
      const { content, metadata } = buildContextualMessage(message, contextFiles)
      const messageId = crypto.randomUUID()
      
      const userMessage: Message = {
        id: messageId,
        role: 'user',
        content,
        createdAt: Date.now(),
        model: (currentModel ?? undefined) ?? (selectedModel ?? undefined),
        metadata: {
          ...metadata,
          attachments: attachments?.map((f) => ({ name: f.name, size: f.size, type: f.type }))
        }
      }

      try {
        addUserMessage(userMessage)
        if (streamingEnabled) {
          await startStream(userMessage)
        } else {
          await sendMessage(userMessage)
        }
        setInputValue('')
        if (contextFiles.length) {
          // Clear context after send
          setContextFiles([])
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        addErrorMessage(`Failed to send message: ${msg}`)
      }
    },
    [isTyping, buildContextualMessage, startStream, sendMessage, addUserMessage, addErrorMessage, streamingEnabled, currentModel, selectedModel, contextFiles]
  )

  // AI Diff Overlay Handlers
  const handleAcceptSuggestion = useCallback(async () => {
    if (!currentSuggestion) return
    
    const success = await acceptSuggestion(currentSuggestion.id)
    if (success) {
      console.log('✅ AI suggestion accepted:', currentSuggestion.id)
    }
  }, [currentSuggestion, acceptSuggestion])
  
  const handleRejectSuggestion = useCallback(() => {
    if (!currentSuggestion) return
    
    rejectSuggestion(currentSuggestion.id)
    console.log('❌ AI suggestion rejected:', currentSuggestion.id)
  }, [currentSuggestion, rejectSuggestion])
  
  const handleApplySuggestion = useCallback(async () => {
    if (!currentSuggestion) return
    
    const success = await applySuggestion(currentSuggestion.id)
    if (success) {
      console.log('📝 AI suggestion applied as preview:', currentSuggestion.id)
    }
  }, [currentSuggestion, applySuggestion])
  
  const handleCloseDiffOverlay = useCallback(() => {
    hideDiffOverlay()
  }, [hideDiffOverlay])

  // Other handlers
  const handleFileUpload = useCallback(async (files: FileList) => {
    for (const file of Array.from(files)) {
      const m: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `File received: ${file.name}`,
        createdAt: Date.now(),
        model: (currentModel ?? undefined) ?? (selectedModel ?? undefined),
        metadata: { size: file.size, type: file.type }
      }
      addAIResponse(m)
    }
  }, [addAIResponse, currentModel, selectedModel])

  const handleModelChange = useCallback((modelName: string) => {
    setCurrentModel(modelName)
    setSelectedModel(modelName)
  }, [setCurrentModel, setSelectedModel])

  // Load models function for both mount and refresh
  const loadModels = useCallback(async () => {
    try {
      const response = await window.api.getOllamaModels()
      if (response.success && response.data) {
        const models = response.data.map((model: any) => ({
          name: model.name,
          size: model.size,
          modified: model.modified_at
        }))
        setModels(models)
        const names = models.map(m => m.name)
        if (!(currentModel || selectedModel) && defaultModel && names.includes(defaultModel)) {
          setCurrentModel(defaultModel)
          setSelectedModel(defaultModel)
        }
      }
    } catch (error) {
      console.error('Failed to load models:', error)
    }
  }, [setModels, currentModel, selectedModel, defaultModel, setCurrentModel, setSelectedModel])

  // Load models on mount
  useEffect(() => {
    loadModels()
  }, [loadModels])

  // Status heartbeat
  useEffect(() => {
    const check = async (): Promise<void> => {
      const ok = true
      const next: ConnectionStatus = {
        ollama: ok,
        chroma: ok,
        memory: ok ? 'good' as const : 'offline',
        lastUpdate: Date.now()
      }
      setConnectionStatus(next)
    }
    void check()
    const id = setInterval(() => void check(), 30000)
    return () => clearInterval(id)
  }, [])

  // Auto-scroll on message updates
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streamingMessage])

  // Cleanup streaming on unmount
  useEffect(() => {
    return () => {
      void stopStream()
    }
  }, [stopStream])

  return (
    <motion.div
      className="flex flex-col h-full w-full overflow-hidden"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: 'easeOut' }}
    >
      {/* Top Bar: no background, simple layout */}
      <motion.div
        className="mx-4 mt-4 px-4 py-2 flex items-center justify-between"
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
      >
        <div className="flex items-center gap-3">
          {/* Model selector lives inside a Popover; clean dropdown inside */}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="ui rounded-md text-sm px-0 py-0 border-none shadow-none hover:bg-transparent focus:outline-none"
                title="Change model"
                aria-label="Change model"
              >
                <Badge variant="verified" className="text-sm px-3 py-1">
                  <span className="truncate max-w-[240px] block">{currentModel || selectedModel || 'Select Model'}</span>
                </Badge>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto min-w-[240px] p-3 bg-[var(--bg-glass)] backdrop-blur-md border border-[var(--border)] rounded-xl shadow-2xl" align="start">
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] text-white/50 mb-1">Model</div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-auto border-white/15 text-white hover:bg-white/5 flex items-center justify-between gap-2 overflow-hidden px-3"
                      >
                        <span className="truncate text-left">
                          {currentModel || selectedModel || 'Select Model'}
                        </span>
                        <ChevronDown className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="min-w-[200px] bg-[var(--bg-glass)] backdrop-blur-md border border-[var(--border)] rounded-lg shadow-2xl text-white" align="start">
                      <DropdownMenuLabel className="text-white/70">Models</DropdownMenuLabel>
                      {availableModels.map((m) => (
                        <DropdownMenuItem
                          key={m.name}
                          onClick={() => { setCurrentModel(m.name); setSelectedModel(m.name) }}
                          className={cn('flex items-center justify-between rounded-md text-white/90 hover:bg-white/10 focus:bg-white/10')}
                        >
                          <span>{m.name}</span>
                          {(m.name === (currentModel || selectedModel)) && <div className="w-2 h-2 rounded-full bg-white/60" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <Button
                  variant="secondary"
                  className="w-auto px-3"
                  onClick={() => window.dispatchEvent(new Event('modellife:open'))}
                >
                  Open Model Life File
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          {/* Model Settings */}
          <ModelSettingsSheet model={currentModel || selectedModel} onRefreshModels={loadModels} />

          {/* Canvas update notification removed */}

          <Button
            variant="ghost"
            size="icon"
            className="border-none shadow-none"
            onClick={clearMessages}
            title="Clear Chat"
            aria-label="Clear Chat"
          >
            <Trash className="w-5 h-5" strokeWidth={2} />
          </Button>

          {/* Streaming toggle moved to Settings sheet */}
        </div>

        {/* Right section - Connection, settings, theme + share */}
        <div className="flex items-center gap-3 text-sm">
          {/* Connection status icon only */}
          <AnimatePresence mode="wait">
            {connectionStatus.ollama && connectionStatus.chroma ? (
              <motion.div
                key="online"
                className="flex items-center text-green-500"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                title="Online"
              >
                <Wifi className="w-5 h-5" strokeWidth={2} />
              </motion.div>
            ) : (
              <motion.div
                key="offline"
                className="flex items-center text-red-500"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                title="Offline"
              >
                <WifiOff className="w-5 h-5" strokeWidth={2} />
              </motion.div>
            )}
          </AnimatePresence>

          <SettingsSheet />

          {/* Share at top-right; theme toggle moved to Settings */}
          <ShareExportMenu />
        </div>
      </motion.div>

      {/* File Tree Toggle: translucent bookmark tab from left edge */}
      <button
        className="bookmark-tab"
        onClick={toggleTree}
        title={isTreeOpen ? 'Hide File Tree' : 'Show File Tree'}
        aria-label="Toggle File Tree"
        data-testid="filetree-toggle"
      >
        <Bookmark className="w-4 h-4" strokeWidth={2} />
      </button>

      {/* Messages */}
      <div className="flex-1 overflow-auto relative px-4">
        <BlurFade delay={0.2}>
          <div className="mx-auto w-[80%] max-w-[1200px]">
            <ChatMessageList
              messages={formattedMessages}
              onMessageCorrection={() => {}}
              onMessageReaction={() => {}}
              isThinking={isTyping}
              streamingMessage={isTyping ? streamingMessage : ''}
            />
          </div>
        </BlurFade>

        <AnimatePresence>
          {isTyping && (
            <motion.div
              className="absolute bottom-4 left-1/2 -translate-x-1/2"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
            >
              <div className="bg-background/90 backdrop-blur-sm border rounded-md px-4 py-2 shadow-lg">
                <div className="flex items-center gap-3">
                  <AnimatedCircularProgressBar
                    max={100}
                    min={0}
                    value={75}
                    gaugePrimaryColor="rgba(255,255,255,0.6)"
                    gaugeSecondaryColor="rgba(255,255,255,0.12)"
                    className="w-6 h-6"
                  />
                  <span className="text-sm font-medium">AI is thinking...</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={endRef} />
      </div>

      {/* Input */}
      <motion.div
        className="flex flex-col items-center"
        initial={{ opacity: 0, y: 20 }} 
        animate={{ opacity: 1, y: 0 }} 
        transition={{ duration: 0.22, delay: 0.12 }}
      >
        <InputBar
          value={inputValue}
          onChange={setInputValue}
          onSubmit={handleSend}
          onFileUpload={handleFileUpload}
          isLoading={isTyping}
          placeholder="Message Puffin AI..."
          devMode={Boolean(import.meta.env?.DEV)}
          className="mx-auto mt-2 mb-[13px] w-[60%] max-w-[800px]"
          controlHeight={38}
          leftAccessories={
            <div className="flex items-center gap-0.5">
              {/* Context Upload */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || [])
                  setContextFiles(files)
                }}
              />
              <Button
                variant="ghost"
                className="p-0"
                style={{ height: 44, width: 44 }}
                title={contextFiles.length ? `${contextFiles.length} context file(s) selected` : 'Upload context'}
                aria-label="Upload context"
                onClick={() => fileInputRef.current?.click()}
              >
                <PlusCircle className="w-6 h-6" strokeWidth={2} />
              </Button>
              {/* Canvas Toggle */}
              <Button
                variant="ghost"
                className="p-0"
                style={{ height: 44, width: 44 }}
                title="Toggle Canvas"
                aria-label="Toggle Canvas"
                onClick={() => window.dispatchEvent(new Event('canvas:toggle'))}
              >
                <Code2 className="w-6 h-6" strokeWidth={2} />
              </Button>
              {/* World Icon */}
              <Button
                variant="ghost"
                className="h-11 w-11 p-0 hover:bg-accent/50 transition-colors"
                title="World settings and integrations"
                aria-label="Open world settings"
                onClick={handleWorldInteraction}
                data-testid="world-settings-button"
              >
                <Globe className={iconClasses} aria-hidden="true" />
              </Button>
            </div>
          }
          
        />
        {/* Fine print below input */}
        <div className="mx-auto w-[60%] max-w-[800px] mt-1">
          <span className="text-[11px] text-white/40 text-center block w-full">please be kind to AI models</span>
        </div>
      </motion.div>

      {/* AI Diff Overlay - Production-ready apply/reject workflow */}
      <AIDiffOverlay
        isVisible={isDiffVisible}
        originalCode={currentSuggestion?.originalCode || ''}
        suggestedCode={currentSuggestion?.suggestedCode || ''}
        onAccept={handleAcceptSuggestion}
        onReject={handleRejectSuggestion}
        onApply={handleApplySuggestion}
        onClose={handleCloseDiffOverlay}
      />
    </motion.div>
  )
}
