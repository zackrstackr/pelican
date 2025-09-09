// tests/model-settings-presets.e2e.test.ts - E2E tests for model settings presets
import { test, expect } from '@playwright/test'
import { ElectronApplication, Page, _electron as electron } from 'playwright'
import path from 'path'

/**
 * E2E Test Suite: Model Settings Presets
 * 
 * Verifies that the three model presets (fast/balanced/quality) correctly apply
 * their parameter configurations and that the DEV debug echo returns expected payloads.
 */

let electronApp: ElectronApplication
let page: Page

test.beforeAll(async () => {
  // Launch Electron app in development mode for debug features
  electronApp = await electron.launch({
    args: [path.join(__dirname, '../out/main/index.js')],
    env: {
      ...process.env,
      NODE_ENV: 'development'
    }
  })
  
  // Get the first window
  page = await electronApp.firstWindow()
  
  // Wait for app to fully load
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(2000) // Give stores time to hydrate
})

test.afterAll(async () => {
  await electronApp.close()
})

test.describe('Model Settings Presets E2E', () => {
  test.beforeEach(async () => {
    // Navigate to chat interface and ensure it's loaded
    await page.goto('/')
    await page.waitForSelector('[data-testid="chat-interface"]', { timeout: 10000 })
    
    // Clear any existing messages
    const clearButton = page.locator('button[title="Clear Chat"]')
    if (await clearButton.isVisible()) {
      await clearButton.click()
    }
  })

  test('should apply fast preset parameters correctly', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Apply fast preset
    await page.click('button:has-text("Fast")')
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message to trigger parameter application
    await page.fill('textarea[placeholder*="Message"]', 'Test message for fast preset')
    
    // Listen for debug params event
    const debugParamsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for debug params
    const debugParams = await debugParamsPromise
    
    if (debugParams) {
      // Verify fast preset parameters
      expect(debugParams.options.temperature).toBe(0.2)
      expect(debugParams.options.top_p).toBe(0.8)
      expect(debugParams.options.top_k).toBe(20)
      expect(debugParams.options.repeat_penalty).toBe(1.05)
      expect(debugParams.options.num_predict).toBe(512)
      expect(debugParams.options.num_ctx).toBe(1024)
      expect(debugParams.options.repeat_last_n).toBe(32)
      expect(debugParams.options.presence_penalty).toBe(0.0)
      expect(debugParams.options.frequency_penalty).toBe(0.0)
      expect(debugParams.options.tfs_z).toBe(1.0)
      
      // Verify metadata
      expect(debugParams.keysApplied).toContain('temperature')
      expect(debugParams.keysApplied).toContain('top_p')
      expect(debugParams.keysApplied).toContain('top_k')
      expect(debugParams.validationWarnings).toHaveLength(0)
    }
  })

  test('should apply balanced preset parameters correctly', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Apply balanced preset
    await page.click('button:has-text("Balanced")')
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message
    await page.fill('textarea[placeholder*="Message"]', 'Test message for balanced preset')
    
    // Listen for debug params event
    const debugParamsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for debug params
    const debugParams = await debugParamsPromise
    
    if (debugParams) {
      // Verify balanced preset parameters
      expect(debugParams.options.temperature).toBe(0.6)
      expect(debugParams.options.top_p).toBe(0.9)
      expect(debugParams.options.top_k).toBe(40)
      expect(debugParams.options.repeat_penalty).toBe(1.1)
      expect(debugParams.options.num_predict).toBe(1024)
      expect(debugParams.options.num_ctx).toBe(2048)
      expect(debugParams.options.repeat_last_n).toBe(64)
      expect(debugParams.options.presence_penalty).toBe(0.0)
      expect(debugParams.options.frequency_penalty).toBe(0.0)
      expect(debugParams.options.tfs_z).toBe(1.0)
    }
  })

  test('should apply quality preset parameters correctly', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Apply quality preset
    await page.click('button:has-text("Quality")')
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message
    await page.fill('textarea[placeholder*="Message"]', 'Test message for quality preset')
    
    // Listen for debug params event
    const debugParamsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for debug params
    const debugParams = await debugParamsPromise
    
    if (debugParams) {
      // Verify quality preset parameters
      expect(debugParams.options.temperature).toBe(0.9)
      expect(debugParams.options.top_p).toBe(0.95)
      expect(debugParams.options.top_k).toBe(60)
      expect(debugParams.options.repeat_penalty).toBe(1.2)
      expect(debugParams.options.num_predict).toBe(2048)
      expect(debugParams.options.num_ctx).toBe(4096)
      expect(debugParams.options.repeat_last_n).toBe(128)
      expect(debugParams.options.presence_penalty).toBe(0.1)
      expect(debugParams.options.frequency_penalty).toBe(0.1)
      expect(debugParams.options.tfs_z).toBe(0.95)
    }
  })

  test('should handle deterministic mode correctly', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Set a specific seed for deterministic mode
    await page.fill('input[data-testid="seed-input"]', '42')
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message
    await page.fill('textarea[placeholder*="Message"]', 'Test deterministic generation')
    
    // Listen for debug params event
    const debugParamsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for debug params
    const debugParams = await debugParamsPromise
    
    if (debugParams) {
      // Verify deterministic mode
      expect(debugParams.options.seed).toBe(42)
      expect(debugParams.determinism).toBe(true)
      expect(debugParams.keysApplied).toContain('seed')
    }
  })

  test('should validate parameter limits and show warnings', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Set extreme values that should be clamped
    await page.fill('input[data-testid="temperature-input"]', '5.0') // Will be clamped to 2.0
    await page.fill('input[data-testid="max-tokens-input"]', '20000') // Will be clamped to 8192
    await page.fill('input[data-testid="context-size-input"]', '100000') // Will be clamped to 32768
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message
    await page.fill('textarea[placeholder*="Message"]', 'Test parameter validation')
    
    // Listen for both debug params and params rejected events
    const eventsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        let debugParams = null
        let rejectedParams = null
        let eventsReceived = 0
        
        const checkComplete = () => {
          eventsReceived++
          if (eventsReceived >= 2) {
            resolve({ debugParams, rejectedParams })
          }
        }
        
        if (window.api?.chat?.onDebugParams) {
          const cleanup1 = window.api.chat.onDebugParams((params) => {
            debugParams = params
            cleanup1()
            checkComplete()
          })
        }
        
        if (window.api?.chat?.onParamsRejected) {
          const cleanup2 = window.api.chat.onParamsRejected((params) => {
            rejectedParams = params
            cleanup2()
            checkComplete()
          })
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for events
    const { debugParams, rejectedParams } = await eventsPromise
    
    if (debugParams) {
      // Verify values were clamped
      expect(debugParams.options.temperature).toBe(2.0) // Clamped from 5.0
      expect(debugParams.options.num_predict).toBe(8192) // Clamped from 20000
      expect(debugParams.options.num_ctx).toBe(32768) // Clamped from 100000
      
      // Verify warnings were generated
      expect(debugParams.validationWarnings).toContain('temperature clamped from 5 to 2')
      expect(debugParams.validationWarnings).toContain('maxTokens clamped from 20000 to 8192')
      expect(debugParams.validationWarnings).toContain('numCtx clamped from 100000 to 32768')
    }
    
    if (rejectedParams) {
      // Verify rejection telemetry was sent
      expect(rejectedParams.reasons).toContain('temperature clamped from 5 to 2')
      expect(rejectedParams.reasons).toContain('maxTokens clamped from 20000 to 8192')
      expect(rejectedParams.reasons).toContain('numCtx clamped from 100000 to 32768')
    }
  })

  test('should handle stop sequences correctly', async () => {
    // Open model settings
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Add stop sequences
    await page.fill('textarea[data-testid="stop-sequences-input"]', '###\nEND\nSTOP\n```')
    
    // Close settings
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Send a test message
    await page.fill('textarea[placeholder*="Message"]', 'Test stop sequences')
    
    // Listen for debug params event
    const debugParamsPromise = page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    // Send message
    await page.click('button[data-testid="send-button"]')
    
    // Wait for debug params
    const debugParams = await debugParamsPromise
    
    if (debugParams) {
      // Verify stop sequences were processed correctly
      expect(debugParams.stop).toEqual(['###', 'END', 'STOP', '```'])
      expect(debugParams.hasStopSeqs).toBe(true)
    }
  })

  test('should produce identical payloads for streaming and single response modes', async () => {
    // Test that both streaming and single response modes produce identical parameter payloads
    
    // First, set up consistent parameters
    await page.click('[data-testid="model-settings-button"]')
    await page.waitForSelector('[data-testid="model-settings-dialog"]')
    
    // Apply balanced preset for consistency
    await page.click('button:has-text("Balanced")')
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="model-settings-dialog"]', { state: 'hidden' })
    
    // Test single response mode
    await page.click('[data-testid="settings-button"]')
    await page.waitForSelector('[data-testid="settings-dialog"]')
    await page.uncheck('input[data-testid="streaming-toggle"]') // Disable streaming
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="settings-dialog"]', { state: 'hidden' })
    
    // Send message in single response mode
    await page.fill('textarea[placeholder*="Message"]', 'Test single response params')
    
    const singleResponseParams = await page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    await page.click('button[data-testid="send-button"]')
    const singleParams = await singleResponseParams
    
    // Clear messages and enable streaming
    await page.click('button[title="Clear Chat"]')
    await page.click('[data-testid="settings-button"]')
    await page.waitForSelector('[data-testid="settings-dialog"]')
    await page.check('input[data-testid="streaming-toggle"]') // Enable streaming
    await page.click('button:has-text("Save")')
    await page.waitForSelector('[data-testid="settings-dialog"]', { state: 'hidden' })
    
    // Send message in streaming mode
    await page.fill('textarea[placeholder*="Message"]', 'Test streaming params')
    
    const streamingParams = await page.evaluate(() => {
      return new Promise((resolve) => {
        if (window.api?.chat?.onDebugParams) {
          const cleanup = window.api.chat.onDebugParams((params) => {
            cleanup()
            resolve(params)
          })
        } else {
          resolve(null)
        }
      })
    })
    
    await page.click('button[data-testid="send-button"]')
    const streamParams = await streamingParams
    
    // Compare parameter payloads (excluding trace-specific data)
    if (singleParams && streamParams) {
      expect(singleParams.options).toEqual(streamParams.options)
      expect(singleParams.stop).toEqual(streamParams.stop)
      expect(singleParams.keysApplied.sort()).toEqual(streamParams.keysApplied.sort())
      expect(singleParams.hasStopSeqs).toBe(streamParams.hasStopSeqs)
      expect(singleParams.determinism).toBe(streamParams.determinism)
    }
  })
})
