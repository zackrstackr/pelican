// src/renderer/src/stores/enhancedOllamaStore.ts - Updated to use typed API
import { create } from 'zustand'
import { useGoogleMonitoringStore } from './googleMonitoringStore'
import { useModelSettingsStore } from './useModelSettingsStore'

interface EnhancedOllamaState {
  // Existing state
  currentModel: string
  availableModels: string[]
  isLoading: boolean
  lastError: string | null
  
  // Google-style metrics
  connectionStatus: 'connected' | 'disconnected' | 'degraded'
  lastLatency: number
  requestCount: number
  errorCount: number
  
  // Actions
  setCurrentModel: (model: string) => void
  setConnectionStatus: (status: 'connected' | 'disconnected' | 'degraded') => void
  
  // Enhanced respond with monitoring
  respond: (prompt: string) => Promise<string>
  
  // Health monitoring
  checkHealth: () => Promise<void>
}

export const useEnhancedOllamaStore = create<EnhancedOllamaState>((set, get) => ({
  // State
  currentModel: 'tinydolphin:latest',
  availableModels: [],
  isLoading: false,
  lastError: null,
  connectionStatus: 'disconnected',
  lastLatency: 0,
  requestCount: 0,
  errorCount: 0,

  // Actions
  setCurrentModel: (model: string) => set({ currentModel: model }),
  
  setConnectionStatus: (status) => set({ connectionStatus: status }),

  // Enhanced respond with Google-style monitoring
  respond: async (prompt: string) => {
    const startTime = Date.now()
    const { currentModel } = get()
    
    set({ isLoading: true, lastError: null })
    
    try {
      // Track chat performance in backend via typed API
      const performanceResult = await window.api.trackChatPerformance({
        model: currentModel,
        messageLength: prompt.length,
        timestamp: new Date().toISOString()
      })

      if (!performanceResult.success) {
        console.warn('Failed to track chat performance:', performanceResult.error)
      }

      // Get model settings for the current model
      const modelSettings = useModelSettingsStore.getState().getFor(currentModel)

      // Make the actual request via typed API
      const response = await window.api.chatWithAI({
        message: prompt,
        model: currentModel,
        
        // Core sampling parameters
        temperature: modelSettings.temperature,
        topP: modelSettings.topP,
        topK: modelSettings.topK,
        repeatPenalty: modelSettings.repeatPenalty,
        maxTokens: modelSettings.maxTokens,
        seed: modelSettings.seed || undefined,
        stop: modelSettings.stop && modelSettings.stop.length > 0 ? modelSettings.stop : undefined,
        
        // Advanced Ollama parameters
        numCtx: modelSettings.numCtx,
        repeatLastN: modelSettings.repeatLastN,
        presencePenalty: modelSettings.presencePenalty,
        frequencyPenalty: modelSettings.frequencyPenalty,
        tfsZ: modelSettings.tfsZ,
        typicalP: modelSettings.typicalP,
        mirostat: modelSettings.mirostat,
        mirostatEta: modelSettings.mirostatEta,
        mirostatTau: modelSettings.mirostatTau,
        penalizeNewline: modelSettings.penalizeNewline
      })

      if (!response.success) {
        throw new Error(response.error || 'Failed to get AI response')
      }

      const latency = Date.now() - startTime
      
      // Update local metrics
      set((state) => ({
        lastLatency: latency,
        requestCount: state.requestCount + 1,
        connectionStatus: 'connected',
        isLoading: false
      }))

      // Record in monitoring store
      useGoogleMonitoringStore.getState().recordChatLatency(latency)

      console.log(`✅ Ollama response completed in ${latency}ms`)
      return response.data?.response || 'No response received'

    } catch (error) {
      const latency = Date.now() - startTime
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      // Update error state
      set((state) => ({
        lastError: errorMessage,
        errorCount: state.errorCount + 1,
        connectionStatus: 'degraded',
        isLoading: false,
        lastLatency: latency
      }))

      // Track error in backend via typed API
      try {
        const errorResult = await window.api.trackChatError({
          model: currentModel,
          error: errorMessage,
          latency
        })

        if (!errorResult.success) {
          console.warn('Failed to track chat error:', errorResult.error)
        }
      } catch (trackingError) {
        console.warn('Error tracking failed:', trackingError)
      }

      // Record in monitoring store
      useGoogleMonitoringStore.getState().recordChatError()

      console.error(`❌ Ollama error after ${latency}ms:`, errorMessage)
      throw error
    }
  },

  // Health monitoring
  checkHealth: async () => {
    try {
      const healthResult = await window.api.checkOllamaStatus()
      
      if (healthResult.success && healthResult.data) {
        // Also get available models
        const modelsResult = await window.api.getOllamaModels()
        const modelNames = modelsResult.success && modelsResult.data ? 
          modelsResult.data.map(m => m.name) : []

        set({
          connectionStatus: healthResult.data.connected ? 'connected' : 'disconnected',
          availableModels: modelNames
        })
      } else {
        throw new Error(healthResult.error || 'Health check failed')
      }
    } catch (error) {
      console.error('Health check failed:', error)
      set({ 
        connectionStatus: 'disconnected',
        availableModels: []
      })
    }
  }
}))