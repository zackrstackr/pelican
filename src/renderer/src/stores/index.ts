/**
 * ZUSTAND STORE REGISTRY - Central state management for Puffin AI Assistant
 * 
 * STORE ARCHITECTURE:
 * - canvasStore: Visual programming workspace, file operations, Monaco editor state  
 * - enhancedOllamaStore: AI model management, conversation handling, streaming
 * - enhancedMessageStore: Chat history, message formatting, UI state
 * - aiStore: AI diff overlay, suggestion workflow, apply/reject state
 * - settingsStore: User preferences, themes, model configurations
 * - memoryStore: RAG memory management, ChromaDB integration  
 * - canvasModeStore: Canvas UI modes (split view, fullscreen, etc.)
 * 
 * DEPENDENCIES:
 * - Main process: IPC handlers for persistence and AI services
 * - ChromaDB: Vector embeddings for RAG (memory store)
 * - Ollama: Local AI models (ollama store)
 * - Monaco Editor: Code editing integration (canvas store)
 */

// Re-export stores that exist in this repo
export { useCanvasStore } from './canvasStore'
export { useEnhancedMessageStore } from './enhancedMessageStore' 
export { useAiStore } from './aiStore'
export { useSettingsStore } from './useSettingsStore'
export { useMemoryStore } from './useMemoryStore'
export { useCanvasModeStore } from './useCanvasModeStore'
export { useEnhancedOllamaStore } from './enhancedOllamaStore'

// Import for initialization
import { useSettingsStore } from './useSettingsStore'

/**
 * Initialize all stores (backward compatibility)
 * Zustand stores are automatically initialized when imported,
 * but this function exists for explicit initialization if needed
 */
export const initializeStores = async (): Promise<void> => {
  try {
    // Load settings
    const settingsStore = useSettingsStore.getState()
    if (settingsStore.loadSettings) {
      // Make it async-safe even if loadSettings is sync
      await Promise.resolve(settingsStore.loadSettings())
    }
    
    console.log('✅ Stores initialized successfully')
  } catch (error) {
    console.error('❌ Failed to initialize stores:', error)
    throw error
  }
}

/**
 * STORE DOCUMENTATION FOR AI ASSISTANT NAVIGATION:
 * 
 * Key state flows:
 * 1. User types → enhancedMessageStore → IPC → ollama → response → canvas/UI update
 * 2. Canvas edit → canvasStore → file watcher → live reload
 * 3. Memory search → memoryStore → ChromaDB → RAG context → AI response
 * 4. Settings change → settingsStore → persistence → UI/service updates
 */