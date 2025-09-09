// src/renderer/src/stores/useCanvasModeStore.ts
import { create } from 'zustand'
import { persist, devtools } from 'zustand/middleware'

interface CanvasModeState {
  // Mode flags only - no logic as per Canvas Pipeline V2 spec
  autoTriggerEnabled: boolean   // Auto-trigger feature flag
  canvasMode: boolean          // Legacy compatibility flag  
  autoTriggerThreshold: number // Confidence threshold (0.1-1.0)
  
  // Actions - simple setters only, NO LOGIC
  setAutoTriggerEnabled: (enabled: boolean) => void
  setCanvasMode: (enabled: boolean) => void
  setAutoTriggerThreshold: (threshold: number) => void
}

export const useCanvasModeStore = create<CanvasModeState>()(
  devtools(
    persist(
      (set) => ({
        // Initial state - flags only
        autoTriggerEnabled: true,
        canvasMode: false,
        autoTriggerThreshold: 0.7, // 70% confidence threshold
        
        // Actions - simple setters only per Canvas Pipeline V2 specification
        setAutoTriggerEnabled: (enabled: boolean) => {
          set({ autoTriggerEnabled: enabled })
        },
        
        setCanvasMode: (enabled: boolean) => {
          set({ canvasMode: enabled })
        },
        
        setAutoTriggerThreshold: (threshold: number) => {
          // Clamp between 0.1 and 1.0 as specified
          const clampedThreshold = Math.max(0.1, Math.min(1.0, threshold))
          set({ autoTriggerThreshold: clampedThreshold })
        },
      }),
      {
        name: 'canvas-mode-store',
      }
    ),
    {
      name: 'canvas-mode-store',
    }
  )
)
