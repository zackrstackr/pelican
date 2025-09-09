// test/unit/chat-parameter-mapping.test.ts - Comprehensive parameter mapping tests
import { expect, describe, it, beforeEach } from '@jest/globals'

// Import the ChatHandler for testing
import { ChatHandler } from '../../src/main/handlers/chat-handler'

/**
 * Test Suite: Chat Parameter Mapping & Validation
 * 
 * Verifies that all 17 UI controls are correctly mapped from:
 * UI ModelSettings → IPC ChatRequestSchema → Ollama HTTP options
 */

describe('Chat Parameter Mapping', () => {
  let handler: ChatHandler
  
  beforeEach(() => {
    handler = new ChatHandler()
    // Mock the process.env for consistent testing
    process.env.NODE_ENV = 'development'
  })

  describe('Parameter Mapping Parity (17 Controls)', () => {
    const testCases = [
      // Core sampling parameters
      {
        name: 'temperature',
        uiValue: 0.8,
        expectedOllamaKey: 'temperature',
        expectedOllamaValue: 0.8,
        defaultValue: 0.7,
        validRange: [0, 2]
      },
      {
        name: 'topP',
        uiValue: 0.95,
        expectedOllamaKey: 'top_p',
        expectedOllamaValue: 0.95,
        defaultValue: undefined, // no default in current implementation
        validRange: [0, 1]
      },
      {
        name: 'topK',
        uiValue: 50,
        expectedOllamaKey: 'top_k',
        expectedOllamaValue: 50,
        defaultValue: undefined,
        validRange: [0, 100]
      },
      {
        name: 'repeatPenalty',
        uiValue: 1.15,
        expectedOllamaKey: 'repeat_penalty',
        expectedOllamaValue: 1.15,
        defaultValue: undefined,
        validRange: [0, 2]
      },
      {
        name: 'maxTokens',
        uiValue: 1500,
        expectedOllamaKey: 'num_predict',
        expectedOllamaValue: 1500,
        defaultValue: 1024,
        validRange: [16, 8192]
      },
      {
        name: 'seed',
        uiValue: 12345,
        expectedOllamaKey: 'seed',
        expectedOllamaValue: 12345,
        defaultValue: undefined,
        validRange: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]
      },
      
      // Advanced Ollama parameters
      {
        name: 'numCtx',
        uiValue: 4096,
        expectedOllamaKey: 'num_ctx',
        expectedOllamaValue: 4096,
        defaultValue: undefined,
        validRange: [512, 32768]
      },
      {
        name: 'repeatLastN',
        uiValue: 128,
        expectedOllamaKey: 'repeat_last_n',
        expectedOllamaValue: 128,
        defaultValue: undefined,
        validRange: [-1, 2048]
      },
      {
        name: 'presencePenalty',
        uiValue: 0.2,
        expectedOllamaKey: 'presence_penalty',
        expectedOllamaValue: 0.2,
        defaultValue: undefined,
        validRange: [-2, 2]
      },
      {
        name: 'frequencyPenalty',
        uiValue: 0.1,
        expectedOllamaKey: 'frequency_penalty',
        expectedOllamaValue: 0.1,
        defaultValue: undefined,
        validRange: [-2, 2]
      },
      {
        name: 'tfsZ',
        uiValue: 0.9,
        expectedOllamaKey: 'tfs_z',
        expectedOllamaValue: 0.9,
        defaultValue: undefined,
        validRange: [0, 1]
      },
      {
        name: 'typicalP',
        uiValue: 0.85,
        expectedOllamaKey: 'typical_p',
        expectedOllamaValue: 0.85,
        defaultValue: undefined,
        validRange: [0, 1]
      },
      {
        name: 'mirostat',
        uiValue: 1,
        expectedOllamaKey: 'mirostat',
        expectedOllamaValue: 1,
        defaultValue: undefined,
        validRange: [0, 2]
      },
      {
        name: 'mirostatEta',
        uiValue: 0.15,
        expectedOllamaKey: 'mirostat_eta',
        expectedOllamaValue: 0.15,
        defaultValue: undefined,
        validRange: [0, 1]
      },
      {
        name: 'mirostatTau',
        uiValue: 6.0,
        expectedOllamaKey: 'mirostat_tau',
        expectedOllamaValue: 6.0,
        defaultValue: undefined,
        validRange: [0, 10]
      },
      {
        name: 'penalizeNewline',
        uiValue: true,
        expectedOllamaKey: 'penalize_newline',
        expectedOllamaValue: true,
        defaultValue: undefined,
        validRange: [false, true] // boolean range
      }
    ]

    testCases.forEach(testCase => {
      it(`should correctly map ${testCase.name} from UI to Ollama`, () => {
        const mockRequest = {
          message: 'test',
          model: 'test-model',
          [testCase.name]: testCase.uiValue
        }

        // Access the private method for testing
        const normalizeMethod = (handler as any).normalizeOllamaParams
        const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

        expect(result.options[testCase.expectedOllamaKey]).toBe(testCase.expectedOllamaValue)
        expect(result.validationErrors).toHaveLength(0)
      })

      it(`should apply default for ${testCase.name} when value is missing`, () => {
        const mockRequest = {
          message: 'test',
          model: 'test-model'
          // Intentionally omit the parameter
        }

        const normalizeMethod = (handler as any).normalizeOllamaParams
        const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

        if (testCase.defaultValue !== undefined) {
          expect(result.options[testCase.expectedOllamaKey]).toBe(testCase.defaultValue)
        } else {
          expect(result.options[testCase.expectedOllamaKey]).toBeUndefined()
        }
      })
    })

    it('should handle stop sequences correctly', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        stop: ['###', 'END', 'STOP']
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.stop).toEqual(['###', 'END', 'STOP'])
      expect(result.validationErrors).toHaveLength(0)
    })
  })

  describe('Validation & Clamping', () => {
    const clampingTestCases = [
      {
        name: 'temperature below minimum',
        input: { temperature: -0.5 },
        expectedValue: 0,
        expectedWarning: 'temperature clamped from -0.5 to 0'
      },
      {
        name: 'temperature above maximum', 
        input: { temperature: 3.0 },
        expectedValue: 2,
        expectedWarning: 'temperature clamped from 3 to 2'
      },
      {
        name: 'topP below minimum',
        input: { topP: -0.1 },
        expectedValue: 0,
        expectedWarning: 'topP clamped from -0.1 to 0'
      },
      {
        name: 'topK above maximum',
        input: { topK: 150 },
        expectedValue: 100,
        expectedWarning: 'topK clamped from 150 to 100'
      },
      {
        name: 'maxTokens below minimum',
        input: { maxTokens: 5 },
        expectedValue: 16,
        expectedWarning: 'maxTokens clamped from 5 to 16'
      },
      {
        name: 'maxTokens above maximum',
        input: { maxTokens: 10000 },
        expectedValue: 8192,
        expectedWarning: 'maxTokens clamped from 10000 to 8192'
      },
      {
        name: 'numCtx below minimum',
        input: { numCtx: 100 },
        expectedValue: 512,
        expectedWarning: 'numCtx clamped from 100 to 512'
      },
      {
        name: 'numCtx above maximum',
        input: { numCtx: 50000 },
        expectedValue: 32768,
        expectedWarning: 'numCtx clamped from 50000 to 32768'
      }
    ]

    clampingTestCases.forEach(testCase => {
      it(`should clamp ${testCase.name}`, () => {
        const mockRequest = {
          message: 'test',
          model: 'test-model',
          ...testCase.input
        }

        const normalizeMethod = (handler as any).normalizeOllamaParams
        const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

        // Find the corresponding Ollama key
        const inputKey = Object.keys(testCase.input)[0]
        let ollamaKey = inputKey
        if (inputKey === 'topP') ollamaKey = 'top_p'
        else if (inputKey === 'topK') ollamaKey = 'top_k'
        else if (inputKey === 'maxTokens') ollamaKey = 'num_predict'
        else if (inputKey === 'numCtx') ollamaKey = 'num_ctx'

        expect(result.options[ollamaKey]).toBe(testCase.expectedValue)
        expect(result.validationWarnings).toContain(testCase.expectedWarning)
      })
    })

    it('should validate stop sequences', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        stop: Array.from({ length: 15 }, (_, i) => `stop${i}`) // 15 sequences (too many)
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.stop).toHaveLength(10) // Should be truncated to 10
      expect(result.validationWarnings).toContain('stop sequences truncated from 15 to 10')
    })

    it('should truncate overly long stop sequences', () => {
      const longSequence = 'x'.repeat(300) // 300 chars (too long)
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        stop: [longSequence]
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.stop[0]).toHaveLength(256) // Should be truncated to 256
      expect(result.validationWarnings.some(w => w.includes('stop sequence truncated'))).toBe(true)
    })

    it('should deduplicate stop sequences', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        stop: ['###', 'END', '###', 'END'] // Duplicates
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.stop).toEqual(['###', 'END']) // Should be deduplicated
    })
  })

  describe('Determinism Mode', () => {
    it('should detect determinism when seed is provided', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        seed: 42
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      // Check if debug params were stored (only in DEV)
      if (process.env.NODE_ENV === 'development') {
        const debugParams = (handler as any).debugParams.get('test-trace-id')
        expect(debugParams.determinism).toBe(true)
      }
    })

    it('should round seed to integer', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        seed: 42.7
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.options.seed).toBe(43) // Should be rounded
    })
  })

  describe('Debug Mode (DEV only)', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'development'
    })

    it('should store debug params in development mode', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        temperature: 0.8,
        topP: 0.9
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      const debugParams = (handler as any).debugParams.get('test-trace-id')
      expect(debugParams).toBeDefined()
      expect(debugParams.traceId).toBe('test-trace-id')
      expect(debugParams.model).toBe('test-model')
      expect(debugParams.keysApplied).toContain('temperature')
      expect(debugParams.keysApplied).toContain('top_p')
    })

    it('should not store debug params in production mode', () => {
      process.env.NODE_ENV = 'production'
      handler = new ChatHandler() // Recreate with production env

      const mockRequest = {
        message: 'test',
        model: 'test-model',
        temperature: 0.8
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      const debugParams = (handler as any).debugParams.get('test-trace-id')
      expect(debugParams).toBeUndefined()
    })
  })

  describe('Performance Limits', () => {
    it('should enforce maximum context size', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        numCtx: 100000 // Way too large
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.options.num_ctx).toBe(32768) // Should be clamped to max
      expect(result.validationWarnings).toContain('numCtx clamped from 100000 to 32768')
    })

    it('should enforce maximum prediction length', () => {
      const mockRequest = {
        message: 'test',
        model: 'test-model',
        maxTokens: 20000 // Too large
      }

      const normalizeMethod = (handler as any).normalizeOllamaParams
      const result = normalizeMethod.call(handler, mockRequest, 'test-trace-id')

      expect(result.options.num_predict).toBe(8192) // Should be clamped to max
      expect(result.validationWarnings).toContain('maxTokens clamped from 20000 to 8192')
    })
  })
})

describe('Parameter Mapping Snapshot Tests', () => {
  let handler: ChatHandler

  beforeEach(() => {
    handler = new ChatHandler()
    process.env.NODE_ENV = 'development'
  })

  it('should produce identical normalized payloads for streaming and single response', () => {
    const mockRequest = {
      message: 'test message',
      model: 'llama3.2:latest',
      temperature: 0.8,
      topP: 0.9,
      topK: 50,
      repeatPenalty: 1.1,
      maxTokens: 1024,
      seed: 42,
      stop: ['###', 'END'],
      numCtx: 2048,
      repeatLastN: 64,
      presencePenalty: 0.1,
      frequencyPenalty: 0.05,
      tfsZ: 0.95,
      typicalP: 0.9,
      mirostat: 1,
      mirostatEta: 0.1,
      mirostatTau: 5.0,
      penalizeNewline: false
    }

    const normalizeMethod = (handler as any).normalizeOllamaParams
    
    const result1 = normalizeMethod.call(handler, mockRequest, 'trace-1')
    const result2 = normalizeMethod.call(handler, mockRequest, 'trace-2')

    // Both should produce identical options (excluding trace-specific data)
    expect(result1.options).toEqual(result2.options)
    expect(result1.stop).toEqual(result2.stop)
    expect(result1.validationWarnings).toEqual(result2.validationWarnings)
    expect(result1.validationErrors).toEqual(result2.validationErrors)
  })

  it('should produce expected snapshot for comprehensive parameter set', () => {
    const mockRequest = {
      message: 'Generate a story',
      model: 'llama3.2:latest',
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      repeatPenalty: 1.1,
      maxTokens: 1024,
      numCtx: 2048,
      repeatLastN: 64
    }

    const normalizeMethod = (handler as any).normalizeOllamaParams
    const result = normalizeMethod.call(handler, mockRequest, 'snapshot-trace')

    // Snapshot of expected normalized payload
    const expectedOptions = {
      temperature: 0.7,
      num_predict: 1024,
      top_p: 0.9,
      top_k: 40,
      repeat_penalty: 1.1,
      num_ctx: 2048,
      repeat_last_n: 64
    }

    expect(result.options).toEqual(expectedOptions)
    expect(result.stop).toBeUndefined()
    expect(result.validationWarnings).toHaveLength(0)
    expect(result.validationErrors).toHaveLength(0)
  })
})
