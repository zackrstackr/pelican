// src/renderer/src/App.tsx - Archive2 Implementation
import React, { useEffect, Component, ReactNode } from 'react'
import { initializeStores } from '@/stores'
import AppLayout from '@/components/AppLayout'
import { ToastProvider } from '@/components/ui/toast'
import { useEnhancedOllamaStore } from '@/stores/enhancedOllamaStore'
import { useCanvasStore } from '@/stores/canvasStore'

// Import Canvas Pipeline V2 telemetry and assertions
import '@/utils/canvasTelemetry'
import '@/utils/canvasAssertions'
import '@/utils/canvasFeatureFlags'
import { CanvasFeatureFlags } from '@/utils/canvasFeatureFlags'

// Import Canvas Pipeline V2 configuration
import '@/config/monaco-config-v2'

// Import canvas debugger in development
if (import.meta.env.DEV) {
  import('./debug/canvasDebugger').then((module) => {
    console.log('🎨 Canvas Debugger loaded for development')
  })
}

// Debug probe in DEV as specified
if (import.meta.env.DEV) {
  (window as any).__puffinDebug = () => useCanvasStore.getState()
}

// Simple Error Boundary Component
interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
}

interface ErrorBoundaryProps {
  children: ReactNode
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  override componentDidCatch(error: Error, errorInfo: any) {
    console.error('App error:', error, errorInfo)
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center h-screen bg-[#1A1A1A]">
          <div className="text-center p-8 bg-[#303030] rounded-lg shadow-lg max-w-md">
            <h2 className="text-xl font-semibold text-white mb-4">
              Something went wrong
            </h2>
            <p className="text-gray-300 mb-4">
              {this.state.error?.message || 'An unexpected error occurred'}
            </p>
            <button 
              onClick={() => this.setState({ hasError: false })}
              className="px-4 py-2 bg-[#93b3f3] text-white rounded hover:bg-[#7da3f3] transition-colors mr-2"
            >
              Try again
            </button>
            <button 
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors"
            >
              Reload App
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

// Store Debugger Hook for diagnostics
function useStoreLogger() {
  useEffect(() => {
    console.log('DIAGNOSTIC: Subscribing to useCanvasStore changes.')
    const unsubscribe = useCanvasStore.subscribe(
      (state, prevState) => {
        console.log('DIAGNOSTIC: useCanvasStore state changed:', {
          prevState,
          newState: state
        })
      }
    )

    return () => {
      console.log('DIAGNOSTIC: Unsubscribing from useCanvasStore changes.')
      unsubscribe()
    }
  }, [])
}

function App() {
  // Initialize stores when app starts
  useEffect(() => {
    initializeStores().catch(console.error)
    useEnhancedOllamaStore.getState().checkHealth().catch(console.error)
    
    // Initialize Canvas v3 feature flag
    CanvasFeatureFlags.initialize().catch(console.warn)
  }, [])

  // Store diagnostics in development
  useStoreLogger()

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppLayout />
      </ToastProvider>
    </ErrorBoundary>
  )
}

export default App
