import { create } from 'zustand'
import { devtools } from 'zustand/middleware'

interface DiffSuggestion {
  id: string
  messageId: string
  originalCode: string
  suggestedCode: string
  language: string
  confidence: number
  targetPath?: string
}

interface AiDiffState {
  // Current diff overlay state
  isVisible: boolean
  currentSuggestion: DiffSuggestion | null
  isProcessing: boolean
  
  // Queue management for multiple suggestions
  pendingSuggestions: DiffSuggestion[]
  processedSuggestions: string[] // IDs of processed suggestions
  
  // User interaction state
  lastAction: 'accept' | 'reject' | 'apply' | null
  lastActionTimestamp: number
  
  // Actions
  showDiffOverlay: (suggestion: DiffSuggestion) => void
  hideDiffOverlay: () => void
  acceptSuggestion: (suggestionId: string) => Promise<boolean>
  rejectSuggestion: (suggestionId: string) => void
  applySuggestion: (suggestionId: string) => Promise<boolean>
  queueSuggestion: (suggestion: DiffSuggestion) => void
  clearProcessedSuggestions: () => void
  setProcessing: (processing: boolean) => void
}

export const useAiStore = create<AiDiffState>()(
  devtools(
    (set, get) => ({
      // Initial state
      isVisible: false,
      currentSuggestion: null,
      isProcessing: false,
      pendingSuggestions: [],
      processedSuggestions: [],
      lastAction: null,
      lastActionTimestamp: 0,
      
      // Show diff overlay with suggestion
      showDiffOverlay: (suggestion: DiffSuggestion) => {
        set({
          isVisible: true,
          currentSuggestion: suggestion,
          lastAction: null
        })
      },
      
      // Hide diff overlay
      hideDiffOverlay: () => {
        const state = get()
        const nextSuggestion = state.pendingSuggestions[0]
        
        if (nextSuggestion) {
          // Show next pending suggestion
          set({
            currentSuggestion: nextSuggestion,
            pendingSuggestions: state.pendingSuggestions.slice(1),
            isVisible: true
          })
        } else {
          // No more suggestions, hide overlay
          set({
            isVisible: false,
            currentSuggestion: null
          })
        }
      },
      
      // Accept suggestion - apply to canvas and mark as accepted
      acceptSuggestion: async (suggestionId: string): Promise<boolean> => {
        const state = get()
        const suggestion = state.currentSuggestion
        
        if (!suggestion || suggestion.id !== suggestionId) {
          return false
        }
        
        set({ isProcessing: true })
        
        try {
          // Use IPC to apply suggestion to canvas
          {
            const payload: { suggestionId: string; content: string; language: string; targetPath?: string } = {
              suggestionId,
              content: suggestion.suggestedCode,
              language: suggestion.language
            }
            if (suggestion.targetPath) payload.targetPath = suggestion.targetPath
            await window.api.canvas.applySuggestion(payload)
          }
          set({
            processedSuggestions: [...state.processedSuggestions, suggestionId],
            lastAction: 'accept',
            lastActionTimestamp: Date.now(),
            isProcessing: false
          })
          // Hide overlay and show next
          get().hideDiffOverlay()
          return true
        } catch (error) {
          console.error('Error accepting suggestion:', error)
          set({ isProcessing: false })
          return false
        }
      },
      
      // Reject suggestion - just mark as rejected and move to next
      rejectSuggestion: (suggestionId: string) => {
        const state = get()
        
        set({
          processedSuggestions: [...state.processedSuggestions, suggestionId],
          lastAction: 'reject',
          lastActionTimestamp: Date.now()
        })
        
        // Hide overlay and show next
        get().hideDiffOverlay()
      },
      
      // Apply suggestion - similar to accept but may not mark as fully processed
      applySuggestion: async (suggestionId: string): Promise<boolean> => {
        const state = get()
        const suggestion = state.currentSuggestion
        
        if (!suggestion || suggestion.id !== suggestionId) {
          return false
        }
        
        set({ isProcessing: true })
        
        try {
          // Use IPC to apply suggestion to canvas without full acceptance
          {
            const payload: { suggestionId: string; content: string; language: string; targetPath?: string; preview?: boolean } = {
              suggestionId,
              content: suggestion.suggestedCode,
              language: suggestion.language,
              preview: true
            }
            if (suggestion.targetPath) payload.targetPath = suggestion.targetPath
            await window.api.canvas.applySuggestion(payload)
          }
          set({
            lastAction: 'apply',
            lastActionTimestamp: Date.now(),
            isProcessing: false
          })
          return true
        } catch (error) {
          console.error('Error applying suggestion:', error)
          set({ isProcessing: false })
          return false
        }
      },
      
      // Queue suggestion for later display
      queueSuggestion: (suggestion: DiffSuggestion) => {
        const state = get()
        
        // Avoid duplicates
        if (state.processedSuggestions.includes(suggestion.id)) {
          return
        }
        
        const isDuplicate = state.pendingSuggestions.some(s => s.id === suggestion.id) ||
                          (state.currentSuggestion?.id === suggestion.id)
        
        if (!isDuplicate) {
          if (!state.isVisible) {
            // Show immediately if no current overlay
            get().showDiffOverlay(suggestion)
          } else {
            // Queue for later
            set({
              pendingSuggestions: [...state.pendingSuggestions, suggestion]
            })
          }
        }
      },
      
      // Clear processed suggestions (for cleanup)
      clearProcessedSuggestions: () => {
        set({
          processedSuggestions: [],
          pendingSuggestions: []
        })
      },
      
      // Set processing state
      setProcessing: (processing: boolean) => {
        set({ isProcessing: processing })
      }
    }),
    {
      name: 'ai-store',
    }
  )
)

export type { DiffSuggestion, AiDiffState }
