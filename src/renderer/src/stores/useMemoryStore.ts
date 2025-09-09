import { create } from 'zustand'

interface MemoryStore {
  // Memory state
  memoryEnabled: boolean
  memoryHealth: number // 0-100 score
  memoryStatus: 'good' | 'warning' | 'critical' | 'disabled'
  
  // Actions
  setMemoryEnabled: (enabled: boolean) => void
  reset: () => Promise<void>
  getHealth: () => Promise<number>
  
  // Update health score
  updateHealth: () => Promise<void>
}

export const useMemoryStore = create<MemoryStore>((set, get) => ({
  // State
  memoryEnabled: true,
  memoryHealth: 85,
  memoryStatus: 'good',
  
  // Actions
  setMemoryEnabled: (enabled: boolean) => {
    set({ 
      memoryEnabled: enabled,
      memoryStatus: enabled ? get().memoryStatus : 'disabled'
    })
    
    // Save to localStorage
    localStorage.setItem('puffin-memory-enabled', JSON.stringify(enabled))
  },
  
  reset: async () => {
    try {
      const res = await window.api.resetMemory()
      if (!res?.success) throw new Error(res?.error || 'Reset failed')
      // Update local state
      set({ 
        memoryHealth: 100,
        memoryStatus: get().memoryEnabled ? 'good' : 'disabled'
      })
    } catch (error) {
      console.error('Failed to reset memory:', error)
    }
  },
  
  getHealth: async (): Promise<number> => {
    try {
      const res = await window.api.getMemoryStats()
      const stats: any = (res as any).data
      const health = stats?.health === 'good' ? 100 : stats?.health === 'warning' ? 70 : stats?.health === 'full' ? 50 : 0
      set({ memoryHealth: health })
      return health
    } catch (error) {
      console.error('Failed to get memory health:', error)
      return get().memoryHealth
    }
  },
  
  updateHealth: async () => {
    const health = await get().getHealth()
    const status = health > 80 ? 'good' : health > 60 ? 'warning' : 'critical'
    
    set({ 
      memoryHealth: health,
      memoryStatus: get().memoryEnabled ? status : 'disabled'
    })
  }
}))

// Initialize from localStorage on import
if (typeof window !== 'undefined') {
  const saved = localStorage.getItem('puffin-memory-enabled')
  if (saved) {
    try {
      const enabled = JSON.parse(saved)
      useMemoryStore.getState().setMemoryEnabled(enabled)
    } catch (error) {
      console.error('Failed to load memory settings:', error)
    }
  }
}
