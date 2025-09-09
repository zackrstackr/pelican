import { create } from 'zustand'

interface SettingsStore {
  // Internet connectivity
  internetEnabled: boolean
  // Streaming mode
  streamingEnabled: boolean
  
  // General app settings
  debugMode: boolean
  autoSave: boolean
  
  // Actions
  setInternetEnabled: (enabled: boolean) => void
  setStreamingEnabled: (enabled: boolean) => void
  setDebugMode: (enabled: boolean) => void
  setAutoSave: (enabled: boolean) => void
  
  // Load/save from localStorage
  loadSettings: () => void
  saveSettings: () => void
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  // State
  internetEnabled: true,
  streamingEnabled: false,
  debugMode: false,
  autoSave: true,
  
  // Actions
  setInternetEnabled: (enabled: boolean) => {
    set({ internetEnabled: enabled })
    get().saveSettings()
  },
  
  setStreamingEnabled: (enabled: boolean) => {
    set({ streamingEnabled: enabled })
    get().saveSettings()
  },
  
  setDebugMode: (enabled: boolean) => {
    set({ debugMode: enabled })
    get().saveSettings()
  },
  
  setAutoSave: (enabled: boolean) => {
    set({ autoSave: enabled })
    get().saveSettings()
  },
  
  loadSettings: () => {
    try {
      const saved = localStorage.getItem('puffin-settings')
      if (saved) {
        const settings = JSON.parse(saved)
        set({
          internetEnabled: settings.internetEnabled ?? true,
          streamingEnabled: settings.streamingEnabled ?? false,
          debugMode: settings.debugMode ?? false,
          autoSave: settings.autoSave ?? true
        })
      }
    } catch (error) {
      console.error('Failed to load settings:', error)
    }
  },
  
  saveSettings: () => {
    try {
      const state = get()
      localStorage.setItem('puffin-settings', JSON.stringify({
        internetEnabled: state.internetEnabled,
        streamingEnabled: state.streamingEnabled,
        debugMode: state.debugMode,
        autoSave: state.autoSave
      }))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
  }
}))
