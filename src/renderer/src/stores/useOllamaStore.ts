import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type AnyModel = { name: string; [key: string]: any }

interface OllamaStoreState {
  currentModel: string | null
  selectedModel: string | null
  defaultModel: string | null
  models: AnyModel[]
  isLoading: boolean
  error: string | null

  setCurrentModel: (name: string | null) => void
  setSelectedModel: (name: string | null) => void
  setDefaultModel: (name: string | null) => void
  setModels: (models: AnyModel[]) => void
}

export const useOllamaStore = create<OllamaStoreState>()(
  persist(
    (set) => ({
      currentModel: null,
      selectedModel: null,
      defaultModel: null,
      models: [],
      isLoading: false,
      error: null,

      setCurrentModel: (name) => set({ currentModel: name }),
      setSelectedModel: (name) => set({ selectedModel: name }),
      setDefaultModel: (name) => set({ defaultModel: name }),
      setModels: (items) => set({ models: items })
    }),
    {
      name: 'ollama-store-v1',
      partialize: (state) => ({
        currentModel: state.currentModel,
        selectedModel: state.selectedModel,
        defaultModel: state.defaultModel
      })
    }
  )
)
