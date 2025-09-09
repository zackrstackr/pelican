// src/renderer/src/main.tsx - TRAE AI OPTIMIZED
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './globals.css'
import './styles/magic-ui.css'

console.log('🎨 Starting Trae AI Optimized...')

// Error boundary for development
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: any) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error) {
    console.error('🚨 React Error Boundary caught error:', error)
    return { hasError: true, error }
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('🚨 React Error Details:', error, errorInfo)
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          backgroundColor: '#1A1A1A',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px'
        }}>
          <div style={{
            backgroundColor: '#303030',
            borderRadius: '12px',
            padding: '24px',
            maxWidth: '400px',
            textAlign: 'center'
          }}>
            <h1 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '16px' }}>
              ⚠️ Application Error
            </h1>
            <p style={{ fontSize: '14px', color: '#E5E5E5', marginBottom: '16px' }}>
              {this.state.error?.message || 'An unexpected error occurred'}
            </p>
            <button
              onClick={() => window.location.reload()}
              style={{
                backgroundColor: 'white',
                color: 'black',
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '14px'
              }}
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

// Wait for DOM to be ready or mount immediately if already ready
function mountApp() {
  console.log('📱 DOM ready, mounting optimized React app...')
  
  const rootElement = document.getElementById('root')
  if (!rootElement) {
    console.error('❌ Root element not found!')
    return
  }

  const root = ReactDOM.createRoot(rootElement)
  
  root.render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  )
  
  console.log('✅ Optimized React app mounted successfully')
}

// Check if DOM is already ready, otherwise wait for DOMContentLoaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp)
} else {
  // DOM already ready, mount immediately
  mountApp()
}

// Global error handlers
window.addEventListener('error', (event) => {
  const msg = event.message || String(event.error || '')
  // Ignore benign ResizeObserver loop warnings from layout engines
  if (/ResizeObserver loop (limit exceeded|completed with undelivered notifications)/i.test(msg)) {
    event.preventDefault()
    return
  }
  if (event.error) {
    console.error('🚨 Global error:', event.error)
  } else if (event.message) {
    console.error('🚨 Global error:', event.message, 'at', event.filename + ':' + event.lineno)
  } else {
    console.warn('🚨 Global error event with no error details:', event)
  }
})

window.addEventListener('unhandledrejection', (event) => {
  // Only log if there's actually a reason to report
  if (event.reason) {
    console.error('🚨 Unhandled promise rejection:', event.reason)
  } else {
    console.warn('🚨 Unhandled promise rejection with no reason:', event)
  }
})
