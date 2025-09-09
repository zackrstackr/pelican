// src/main/index.ts - SECURE MAIN PROCESS with Phase 3 production systems

console.log('[DEBUG] Starting main process')

// Import Electron first to ensure it's properly initialized
import { app as electronApp, BrowserWindow, shell } from 'electron'
console.log('[DEBUG] After electron import, electronApp is:', typeof electronApp)

// ULTRA-CRITICAL: Activate EPIPE shield AFTER Electron import
import { activateEPIPEShield } from './epipe-shield'
activateEPIPEShield()

// CRITICAL: Install EPIPE protection FIRST, before any other code
import { installMainLogger } from './log'
// Install immediately, before any console.log calls can happen
installMainLogger()

// NOW safe to import modules that use logging
import { join } from 'path'
// Import with error handling for compatibility issues
let is;
try {
  const utils = require('@electron-toolkit/utils');
  is = utils.is;
} catch (error) {
  console.warn('Failed to import @electron-toolkit/utils:', error);
  // Fallback implementations
  is = {
    dev: process.env.NODE_ENV !== 'production'
  };
}
import { 
  validateSecurityConfig, 
  getSecurityConfig, 
  applySecurityHeaders 
} from './security'
import { handlerRegistry } from './handlers'
import { registerCanvasWorkspaceHandlers } from './ipc/canvasHandlers'
import { systemManager } from './core/system-manager'
import { log } from './utils/safeLogger'
import { startFileWatcher, stopFileWatcher } from './canvasWorkspace'


// Additional EPIPE protection - catch any that slip through
process.on('uncaughtException', (err: any) => {
  console.log('[DEBUG] uncaughtException handler called')
  console.log('[DEBUG] Error details:', err)
  console.log('[DEBUG] Error stack:', err.stack)
  
  if (err && err.code === 'EPIPE') {
    // Silently ignore EPIPE errors - they're harmless in Electron
    console.log('[DEBUG] EPIPE error ignored')
    return
  }
  
  // For other errors, try to log safely and exit
  try {
    console.error('Uncaught exception:', err)
  } catch (logError) {
    console.log('[DEBUG] Error logging failed:', logError)
    // If console fails, write directly to stderr as last resort
    try {
      process.stderr.write(`\nUncaught exception: ${err}\n`)
    } catch (writeError) {
      console.log('[DEBUG] Error writing to stderr failed:', writeError)
    }
  }
  
  process.exit(1)
})

/**
 * SECURE MAIN PROCESS WITH PHASE 3 PRODUCTION SYSTEMS
 * - Sandbox enabled
 * - CSP headers  
 * - Validated security configuration
 * - Secure preload script
 * - Typed IPC handler registry with streaming support
 * - Production-grade telemetry and monitoring
 * - Connection pooling for services
 * - Advanced RAG and plugin systems
 * - Workflow automation engine
 */

// Validate security on startup
validateSecurityConfig()

let mainWindow: BrowserWindow | null = null

function showErrorScreen(window: BrowserWindow | null, message: string): void {
  if (!window || window.isDestroyed()) return;
  
  const errorHTML = `
    <html>
      <head>
        <style>
          body {
            background: #1a1a1a;
            color: #fff;
            padding: 2rem;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          h1 { color: #ff453a; font-size: 1.5rem; }
          p { max-width: 600px; line-height: 1.5; }
          button {
            background: #0a84ff;
            border: none;
            color: white;
            padding: 8px 16px;
            border-radius: 6px;
            cursor: pointer;
            margin-top: 1rem;
          }
        </style>
      </head>
      <body>
        <h1>Application Error</h1>
        <p>${message}</p>
        <button onclick="location.reload()">Try Again</button>
      </body>
    </html>
  `.replace(/\n\s+/g, ''); // Minify HTML

  window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHTML)}`)
    .catch(err => console.error('Failed to load error screen:', err));
}

/**
 * Create the main application window with security hardening and Phase 3 systems
 */
async function createWindow(): Promise<BrowserWindow> {
  console.log('[DEBUG] createWindow() called')
  
  // PREVENT MULTIPLE WINDOWS: Return existing window if it exists
  if (mainWindow && !mainWindow.isDestroyed()) {
    console.log('[DEBUG] Window already exists, returning existing window')
    return mainWindow
  }
  
  const securityConfig = getSecurityConfig()
  const isDev = !electronApp.isPackaged

  log.info('Component', '✅ Security configuration validated')
  log.info('Component', '🚀 Starting Puffin AI Assistant with Phase 3 systems...')

  // Initialize Phase 3 production systems FIRST
  log.info('Component', '🔧 Initializing Phase 3 production systems...')
  console.log('[DEBUG] About to call systemManager.initialize()')
  try {
    await systemManager.initialize({
      telemetry: { enabled: true, flushInterval: 30000 },
      servicePools: {
        enableChroma: true,
        enableOllama: true
      },
      advancedRAG: {
        maxResults: 20,
        enableHybridSearch: true,
        enableReranking: true
      },
      plugins: { enabled: true, autoload: true },
      workflows: { enabled: true, maxConcurrentExecutions: 10 }
    })
    
    console.log('[DEBUG] systemManager.initialize() completed successfully')
    
    const systemHealth = await systemManager.getSystemHealth()
    log.info('🏥 System health:', '🏥 System health:', systemHealth.overall)
    
    if (systemHealth.overall === 'error') {
      log.warn('Component', '⚠️ Some systems failed to initialize, but continuing...')
    }
  } catch (error) {
    log.error('❌ Phase 3 system initialization failed:', '❌ Phase 3 system initialization failed:', error)
    // Continue without Phase 3 systems for now
  }

  log.info('Component', '📡 Registering complete IPC handlers...')

  // Register all typed IPC handlers AFTER Phase 3 systems
  try {
    // Ensure Electron is ready before registering handlers
    if (!electronApp.isReady()) {
      log.warn('Component', '⚠️ Electron not ready, waiting before handler registration')
      await new Promise((resolve) => {
        if (electronApp.isReady()) {
          resolve(true)
        } else {
          electronApp.once('ready', resolve)
        }
      })
    }
    
    await handlerRegistry.registerAllHandlers()
    // Fallback: ensure canvas handlers are registered even if handler registry import fails
    try { registerCanvasWorkspaceHandlers() } catch {}
    const stats = handlerRegistry.getStats()
    log.info('Component', '✅ Complete IPC handlers registered successfully')
    log.info('Component', `📊 Handler Stats: ${stats.totalHandlers} handlers across ${stats.domains.length} domains`)
    
    // Canvas workspace IPC handlers are registered via handler registry
    
    // Start Canvas filesystem watcher for live refresh
    await startFileWatcher()
    log.info('Component', '✅ Canvas filesystem watcher started')
  } catch (error) {
    log.error('❌ Failed to register IPC handlers:', '❌ Failed to register IPC handlers:', error)
    throw error
  }

  log.info('🔧 Preload path:', '🔧 Preload path:', securityConfig.preload)
  log.info('🔧 Preload exists:', '🔧 Preload exists:', require('fs').existsSync(securityConfig.preload))
  log.info('🔧 __dirname:', '🔧 __dirname:', __dirname)

  log.info('🔧 Creating window with security config:', '🔧 Creating window with security config:', {
    sandbox: securityConfig.sandbox,
    contextIsolation: securityConfig.contextIsolation,
    nodeIntegration: securityConfig.nodeIntegration,
    webSecurity: securityConfig.webSecurity,
    allowRunningInsecureContent: securityConfig.allowRunningInsecureContent,
    experimentalFeatures: securityConfig.experimentalFeatures,
    disableBlinkFeatures: securityConfig.disableBlinkFeatures,
    preload: securityConfig.preload
  })

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: securityConfig
  })

  log.info('🔧 Preload path:', '🔧 Preload path:', securityConfig.preload)

  // Apply security headers
  applySecurityHeaders(mainWindow)
  log.info('Component', '✅ Security headers applied')
  log.info('✅ Sandbox enabled:', '✅ Sandbox enabled:', securityConfig.sandbox)

  // Set window reference in handler registry for streaming support
  handlerRegistry.setMainWindow(mainWindow)
  log.info('Component', '✅ Window reference set in handler registry')

  // Load the app
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devUrl) {
    mainWindow.loadURL(devUrl)
      .catch(err => {
        log.error('Failed to load dev server:', err);
        showErrorScreen(mainWindow, 'Development server unavailable');
      });
    mainWindow.webContents.openDevTools();
  } else if (isDev) {
    // Fallback if env var not set
    mainWindow.loadURL('http://localhost:5174')
      .catch(err => {
        log.error('Failed to load dev server fallback:', err);
        showErrorScreen(mainWindow, 'Development server unavailable');
      });
    mainWindow.webContents.openDevTools();
  } else {
    const prodPath = join(__dirname, '../../dist/renderer/index.html');
    
    // Verify file exists before loading
    require('fs').access(prodPath, (err) => {
      if (err) {
        log.error('Production file missing:', prodPath);
        showErrorScreen(mainWindow, 'Application files missing');
        return;
      }
      mainWindow.loadFile(prodPath)
        .catch(loadErr => {
          log.error('Failed to load production file:', loadErr);
          showErrorScreen(mainWindow, 'Failed to load application');
        });
    });
  }

  // Handle window closed
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Phase 3: Setup system monitoring in renderer
  mainWindow.webContents.once('did-finish-load', async () => {
    try {
      const systemMetrics = await systemManager.getSystemMetrics()
      mainWindow?.webContents.send('system:metrics', systemMetrics)
    } catch (error) {
      log.warn('Failed to send initial system metrics:', 'Failed to send initial system metrics:', error)
    }
  })

  log.info('Component', '✅ Application initialized successfully with Phase 3 systems')
  return mainWindow
}

// This method will be called when Electron has finished initialization
console.log('[DEBUG] About to call app.whenReady()')
try {
  // Check if app is available before calling whenReady
  if (typeof electronApp === 'undefined') {
    console.error('[DEBUG] app is undefined, cannot call whenReady')
    throw new Error('Electron app is not available')
  }
  
  electronApp.whenReady().then(async () => {
  console.log('[DEBUG] app.whenReady() called')
  
  // Install Redux DevTools Extension for Zustand debugging
  if (is.dev) {
    try {
      const { install } = require('electron-redux-devtools')
      await install()
      console.log('✅ Redux DevTools extension installed for Zustand debugging')
    } catch (error) {
      console.warn('⚠️ Failed to install Redux DevTools extension:', error)
    }
  }
  
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')
  
  console.log('[DEBUG] electronApp.setAppUserModelId called')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  electronApp.on('browser-window-created', (_, window) => {
    // Removed optimizer reference
  })

  console.log('[DEBUG] About to call createWindow()')
  try {
    await createWindow()
    console.log('[DEBUG] createWindow() completed successfully')
  } catch (error) {
    console.log('[DEBUG] createWindow() failed with error:', error)
    log.error('❌ Failed to create window:', '❌ Failed to create window:', error)
    electronApp.quit()
  }
  
  electronApp.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})
  
  // Quit when all windows are closed, except on macOS
  electronApp.on('window-all-closed', () => {
    if (process.platform !== 'darwin') electronApp.quit()
  })
  
  // Additional macOS specific behavior
  electronApp.on('before-quit', async () => {
    try {
      console.info('[shutdown] app closing')
    } catch {}
    
    // Stop Canvas filesystem watcher
    try {
      stopFileWatcher()
      console.info('[shutdown] Canvas filesystem watcher stopped')
    } catch (error) {
      console.error('[shutdown] Failed to stop Canvas watcher:', error)
    }
    
    try {
      if (systemManager.isInitialized()) {
        log.info('Component', '🛑 Shutting down Phase 3 systems...')
        await systemManager.shutdown()
      }
    } catch (error) {
      log.error('❌ Error during Phase 3 system shutdown:', '❌ Error during Phase 3 system shutdown:', error)
    }
  })
} catch (error) {
  console.error('[DEBUG] Error in app.whenReady():', error)
  // Handle the error appropriately, maybe show an error dialog or exit
  process.exit(1)
}
