// src/main/security.ts - Production-ready security configuration
import { BrowserWindow, app } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'

/**
 * SECURITY CONFIGURATION
 * Apple-grade security settings for production
 */

export interface SecurityConfig {
  sandbox: boolean
  contextIsolation: boolean
  nodeIntegration: boolean
  webSecurity: boolean
  allowRunningInsecureContent: boolean
  experimentalFeatures: boolean
  enableBlinkFeatures?: string
  disableBlinkFeatures?: string
  preload: string
}

// Production security configuration
export const PRODUCTION_SECURITY_CONFIG: SecurityConfig = {
  sandbox: true,                      // Critical: Enable sandbox
  contextIsolation: true,             // Critical: Isolate contexts
  nodeIntegration: false,             // Critical: No Node in renderer
  webSecurity: true,                  // Enforce web security
  allowRunningInsecureContent: false, // Block mixed content
  experimentalFeatures: false,        // Disable experimental APIs
  disableBlinkFeatures: 'Auxclick',   // Disable potentially unsafe features
  preload: join(__dirname, '../preload/index.js')
}

// Development configuration (security maintained for testing)
export const DEVELOPMENT_SECURITY_CONFIG: SecurityConfig = {
  ...PRODUCTION_SECURITY_CONFIG,
  // Sandbox enabled - critical for security validation
  sandbox: true
}

// CSP (Content Security Policy) headers
export function generateCSPHeader(isDev: boolean = false): string {
  const devSources = isDev ? 'http://localhost:* ws://localhost:* http://127.0.0.1:*' : ''
  
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${devSources}`, // Monaco requires eval for workers
    `style-src 'self' 'unsafe-inline' ${devSources}`,
    `img-src 'self' data: blob: ${devSources}`,
    "font-src 'self' data:",
    "connect-src 'self' http://localhost:11434 ws://localhost:* http://127.0.0.1:*", // Ollama + dev
    "media-src 'self' blob:",
    "worker-src 'self' blob:", // Canvas Pipeline V2 - Required for Monaco workers
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ')
}

// Apply security headers to BrowserWindow
export function applySecurityHeaders(window: BrowserWindow, isDev: boolean = false): void {
  window.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [generateCSPHeader(isDev)],
        'X-Content-Type-Options': ['nosniff'],
        'X-Frame-Options': ['DENY'],
        'X-XSS-Protection': ['1; mode=block'],
        'Strict-Transport-Security': ['max-age=31536000; includeSubDomains'],
        'Referrer-Policy': ['strict-origin-when-cross-origin']
      }
    })
  })
}

// Validate security configuration on startup
export function validateSecurityConfig(): void {
  // Initialize config with fallback if app is not available yet
  let config: SecurityConfig;
  let isPackaged: boolean;
  
  try {
    isPackaged = app.isPackaged;
    config = isPackaged ? PRODUCTION_SECURITY_CONFIG : DEVELOPMENT_SECURITY_CONFIG;
  } catch (error) {
    // Fallback to development config if app is not initialized
    console.warn('Failed to access app.isPackaged, using development config as fallback');
    isPackaged = false;
    config = DEVELOPMENT_SECURITY_CONFIG;
  }
  
  if (!config.sandbox) {
    console.warn('⚠️  SECURITY WARNING: Sandbox is disabled!')
    if (isPackaged) {
      throw new Error('Sandbox must be enabled in production')
    } else {
      console.warn('   (This is temporary during security migration)')
    }
  }
  
  if (config.nodeIntegration) {
    console.error('🚨 SECURITY WARNING: Node integration is enabled!')
    throw new Error('Node integration must be disabled')
  }
  
  if (!config.contextIsolation) {
    console.error('🚨 SECURITY WARNING: Context isolation is disabled!')
    throw new Error('Context isolation must be enabled')
  }
  
  console.log('✅ Security configuration validated')
}

// Get security configuration based on environment
export function getSecurityConfig(): SecurityConfig {
  // Initialize config with fallback if app is not available yet
  let config: SecurityConfig;
  
  try {
    const isPackaged = app.isPackaged;
    config = isPackaged ? PRODUCTION_SECURITY_CONFIG : DEVELOPMENT_SECURITY_CONFIG;
  } catch (error) {
    // Fallback to development config if app is not initialized
    console.warn('Failed to access app.isPackaged in getSecurityConfig, using development config as fallback');
    config = DEVELOPMENT_SECURITY_CONFIG;
  }
  
  // Verify preload file exists
  const preloadExists = existsSync(config.preload)
  console.log('🔧 Preload path:', config.preload)
  console.log('🔧 Preload exists:', preloadExists)
  console.log('🔧 __dirname:', __dirname)
  
  if (!preloadExists) {
    console.error('❌ Preload file does not exist:', config.preload)
  }
  
  return config
}
