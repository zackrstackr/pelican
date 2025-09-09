import { create } from 'zustand'

interface MonitoringState {
  latencies: number[]
  lastLatency: number
  avgLatency: number
  errorCount: number
  totalRequests: number
  recordChatLatency: (ms: number) => void
  recordChatError: () => void
}

export const useGoogleMonitoringStore = create<MonitoringState>((set, get) => ({
  latencies: [],
  lastLatency: 0,
  avgLatency: 0,
  errorCount: 0,
  totalRequests: 0,

  recordChatLatency: (ms: number) => {
    const { latencies, totalRequests } = get()
    const newLatencies = latencies.concat(ms).slice(-200) // cap to last 200
    const newTotal = totalRequests + 1
    const avg = newLatencies.reduce((a, b) => a + b, 0) / newLatencies.length
    set({ latencies: newLatencies, lastLatency: ms, avgLatency: avg, totalRequests: newTotal })
  },

  recordChatError: () => {
    set((s) => ({ errorCount: s.errorCount + 1 }))
  }
}))

