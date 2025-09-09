// Monaco worker configuration for Vite/Electron
// Ensures Monaco uses proper web workers instead of falling back to main thread
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Environment } from 'monaco-editor'
declare global {
  interface Window {
    MonacoEnvironment?: Environment
  }
}

try {
  ;(self as any).MonacoEnvironment = {
    getWorker(_: string, label: string) {
      const make = (path: string) => new Worker(new URL(path, import.meta.url), { type: 'module' as any })
      switch (label) {
        case 'json': return make('monaco-editor/esm/vs/language/json/json.worker.js')
        case 'css':
        case 'scss':
        case 'less':
          return make('monaco-editor/esm/vs/language/css/css.worker.js')
        case 'html':
        case 'handlebars':
        case 'razor':
          return make('monaco-editor/esm/vs/language/html/html.worker.js')
        case 'typescript':
        case 'javascript':
          return make('monaco-editor/esm/vs/language/typescript/ts.worker.js')
        default:
          return make('monaco-editor/esm/vs/editor/editor.worker.js')
      }
    }
  }
} catch (e) {
  // In environments without Worker support this will be ignored; Monaco will fallback
}

export {}
