import { create } from 'zustand'

export type ModelSettings = {
  // Core sampling parameters
  temperature: number
  topP: number
  topK: number
  repeatPenalty: number
  maxTokens: number
  persona: string
  seed?: number | null
  stop?: string[]
  
  // Advanced Ollama parameters
  numCtx: number           // Context window size
  repeatLastN: number      // Tokens to look back for repetition
  presencePenalty: number  // Penalty for new token presence  
  frequencyPenalty: number // Penalty for token frequency
  tfsZ: number             // Tail free sampling
  typicalP: number         // Typical sampling
  mirostat: number         // Mirostat algorithm (0=off, 1=v1, 2=v2)
  mirostatEta: number      // Mirostat learning rate
  mirostatTau: number      // Mirostat target entropy
  penalizeNewline: boolean // Penalize newlines
}

type SettingsMap = Record<string, ModelSettings>

interface ModelSettingsStore {
  settings: SettingsMap
  getFor: (modelName: string | null | undefined) => ModelSettings
  setFor: (modelName: string | null | undefined, patch: Partial<ModelSettings>) => void
  resetFor: (modelName: string | null | undefined) => void
  applyPreset: (modelName: string | null | undefined, preset: keyof typeof MODEL_PRESETS) => void
  load: () => void
  save: () => void
}

export const DEFAULT_SETTINGS: ModelSettings = {
  // Core sampling parameters
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  repeatPenalty: 1.1,
  maxTokens: 1024,
  persona: '',
  seed: null,
  stop: [],
  
  // Advanced Ollama parameters
  numCtx: 2048,           // Context window size (tokens)
  repeatLastN: 64,        // Look back 64 tokens for repetition
  presencePenalty: 0.0,   // No presence penalty by default
  frequencyPenalty: 0.0,  // No frequency penalty by default
  tfsZ: 1.0,              // Disabled by default (1.0 = off)
  typicalP: 1.0,          // Disabled by default (1.0 = off)
  mirostat: 0,            // Disabled by default
  mirostatEta: 0.1,       // Learning rate for Mirostat
  mirostatTau: 5.0,       // Target entropy for Mirostat
  penalizeNewline: false  // Don't penalize newlines by default
}

let saveTimeoutId: ReturnType<typeof setTimeout> | null = null

export const useModelSettingsStore = create<ModelSettingsStore>((set, get) => ({
  settings: {},

  getFor: (modelName) => {
    const state = get()
    const key = (modelName || 'default').toLowerCase()
    return state.settings[key] || DEFAULT_SETTINGS
  },

  setFor: (modelName, patch) => {
    const key = (modelName || 'default').toLowerCase()
    set((state) => {
      const prev = state.settings[key] || DEFAULT_SETTINGS
      const next: ModelSettings = {
        // Core sampling parameters
        temperature: clamp(isNumber(patch.temperature) ? patch.temperature! : prev.temperature, 0, 2),
        topP: clamp(isNumber(patch.topP) ? patch.topP! : prev.topP, 0, 1),
        topK: clampInt(isNumber(patch.topK) ? (patch.topK as number) : prev.topK, 0, 100),
        repeatPenalty: clamp(isNumber(patch.repeatPenalty) ? patch.repeatPenalty! : prev.repeatPenalty, 0, 2),
        maxTokens: clampInt(isNumber(patch.maxTokens) ? (patch.maxTokens as number) : prev.maxTokens, 16, 8192),
        persona: patch.persona !== undefined ? String(patch.persona) : prev.persona,
        seed: patch.seed === null ? null : (isNumber(patch.seed) ? Math.round(patch.seed as number) : prev.seed ?? null),
        // Always clone to avoid sharing references with DEFAULT_SETTINGS
        stop: Array.isArray(patch.stop)
          ? patch.stop.map(String)
          : (Array.isArray(prev.stop) ? [...prev.stop] : []),
        
        // Advanced Ollama parameters
        numCtx: clampInt(isNumber(patch.numCtx) ? (patch.numCtx as number) : prev.numCtx, 512, 32768),
        repeatLastN: clampInt(isNumber(patch.repeatLastN) ? (patch.repeatLastN as number) : prev.repeatLastN, -1, 2048),
        presencePenalty: clamp(isNumber(patch.presencePenalty) ? patch.presencePenalty! : prev.presencePenalty, -2, 2),
        frequencyPenalty: clamp(isNumber(patch.frequencyPenalty) ? patch.frequencyPenalty! : prev.frequencyPenalty, -2, 2),
        tfsZ: clamp(isNumber(patch.tfsZ) ? patch.tfsZ! : prev.tfsZ, 0, 1),
        typicalP: clamp(isNumber(patch.typicalP) ? patch.typicalP! : prev.typicalP, 0, 1),
        mirostat: clampInt(isNumber(patch.mirostat) ? (patch.mirostat as number) : prev.mirostat, 0, 2),
        mirostatEta: clamp(isNumber(patch.mirostatEta) ? patch.mirostatEta! : prev.mirostatEta, 0, 1),
        mirostatTau: clamp(isNumber(patch.mirostatTau) ? patch.mirostatTau! : prev.mirostatTau, 0, 10),
        penalizeNewline: patch.penalizeNewline !== undefined ? Boolean(patch.penalizeNewline) : prev.penalizeNewline
      }
      // Avoid updating state if nothing actually changed
      if (settingsEqual(prev, next)) return state
      return { settings: { ...state.settings, [key]: next } }
    })
    
    // Debounce save to prevent infinite loops
    if (saveTimeoutId) clearTimeout(saveTimeoutId)
    saveTimeoutId = setTimeout(() => {
      get().save()
    }, 150)
  },

  resetFor: (modelName) => {
    const key = (modelName || 'default').toLowerCase()
    // Deep-clone DEFAULT_SETTINGS to avoid shared references
    set((state) => ({
      settings: {
        ...state.settings,
        [key]: {
          ...DEFAULT_SETTINGS,
          stop: Array.isArray(DEFAULT_SETTINGS.stop) ? [...DEFAULT_SETTINGS.stop] : []
        }
      }
    }))
    
    // Debounce save
    if (saveTimeoutId) clearTimeout(saveTimeoutId)
    saveTimeoutId = setTimeout(() => {
      get().save()
    }, 150)
  },

  applyPreset: (modelName, preset) => {
    const key = (modelName || 'default').toLowerCase()
    const presetVals = MODEL_PRESETS[preset]
    set((state) => {
      const prev = state.settings[key] || DEFAULT_SETTINGS
      const next: ModelSettings = {
        ...prev,
        temperature: presetVals.temperature,
        topP: presetVals.topP,
        topK: presetVals.topK,
        repeatPenalty: presetVals.repeatPenalty,
        maxTokens: presetVals.maxTokens,
        numCtx: presetVals.numCtx,
        repeatLastN: presetVals.repeatLastN,
        presencePenalty: presetVals.presencePenalty,
        frequencyPenalty: presetVals.frequencyPenalty,
        tfsZ: presetVals.tfsZ,
        // Ensure stop is not a shared ref when copying from prev
        stop: Array.isArray(prev.stop) ? [...prev.stop] : []
      }
      return { settings: { ...state.settings, [key]: next } }
    })
    
    // Debounce save
    if (saveTimeoutId) clearTimeout(saveTimeoutId)
    saveTimeoutId = setTimeout(() => {
      get().save()
    }, 150)
  },

  load: () => {
    try {
      const raw = localStorage.getItem('puffin-model-settings')
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        set({ settings: parsed as SettingsMap })
      }
    } catch (e) {
      console.warn('Failed to load model settings:', e)
    }
  },

  save: () => {
    try {
      const { settings } = get()
      localStorage.setItem('puffin-model-settings', JSON.stringify(settings))
    } catch (e) {
      console.warn('Failed to save model settings:', e)
    }
  }
}))

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

function clampInt(n: number, min: number, max: number): number {
  return Math.round(clamp(n, min, max))
}

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function settingsEqual(a: ModelSettings, b: ModelSettings): boolean {
  // Core sampling parameters
  if (
    a.temperature !== b.temperature ||
    a.topP !== b.topP ||
    a.topK !== b.topK ||
    a.repeatPenalty !== b.repeatPenalty ||
    a.maxTokens !== b.maxTokens ||
    a.persona !== b.persona ||
    (a.seed ?? null) !== (b.seed ?? null)
  ) return false
  
  // Advanced Ollama parameters
  if (
    a.numCtx !== b.numCtx ||
    a.repeatLastN !== b.repeatLastN ||
    a.presencePenalty !== b.presencePenalty ||
    a.frequencyPenalty !== b.frequencyPenalty ||
    a.tfsZ !== b.tfsZ ||
    a.typicalP !== b.typicalP ||
    a.mirostat !== b.mirostat ||
    a.mirostatEta !== b.mirostatEta ||
    a.mirostatTau !== b.mirostatTau ||
    a.penalizeNewline !== b.penalizeNewline
  ) return false
  
  // Check stop sequences
  const as = Array.isArray(a.stop) ? a.stop : []
  const bs = Array.isArray(b.stop) ? b.stop : []
  if (as.length !== bs.length) return false
  for (let i = 0; i < as.length; i++) if (as[i] !== bs[i]) return false
  return true
}

export const MODEL_PRESETS: Record<'fast' | 'balanced' | 'quality', Pick<ModelSettings, 'temperature' | 'topP' | 'topK' | 'repeatPenalty' | 'maxTokens' | 'numCtx' | 'repeatLastN' | 'presencePenalty' | 'frequencyPenalty' | 'tfsZ'>> = {
  fast: {
    temperature: 0.2,
    topP: 0.8,
    topK: 20,
    repeatPenalty: 1.05,
    maxTokens: 512,
    numCtx: 1024,
    repeatLastN: 32,
    presencePenalty: 0.0,
    frequencyPenalty: 0.0,
    tfsZ: 1.0
  },
  balanced: {
    temperature: 0.6,
    topP: 0.9,
    topK: 40,
    repeatPenalty: 1.1,
    maxTokens: 1024,
    numCtx: 2048,
    repeatLastN: 64,
    presencePenalty: 0.0,
    frequencyPenalty: 0.0,
    tfsZ: 1.0
  },
  quality: {
    temperature: 0.9,
    topP: 0.95,
    topK: 60,
    repeatPenalty: 1.2,
    maxTokens: 2048,
    numCtx: 4096,
    repeatLastN: 128,
    presencePenalty: 0.1,
    frequencyPenalty: 0.1,
    tfsZ: 0.95
  }
}
