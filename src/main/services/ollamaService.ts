// src/main/services/ollamaService.ts - Real Ollama integration
import axios from 'axios'
import { log } from '../utils/safeLogger'

interface OllamaModel {
  name: string
  modified_at: string
  size: number
  digest: string
  details: {
    format: string
    family: string
    parameter_size: string
    quantization_level: string
  }
}

interface GenerateRequest {
  model: string
  prompt: string
  system?: string
  template?: string
  context?: number[]
  stream?: boolean
  raw?: boolean
  format?: string
  stop?: string[]
  options?: {
    // Core sampling parameters
    temperature?: number
    top_k?: number
    top_p?: number
    num_predict?: number
    num_ctx?: number
    repeat_penalty?: number
    seed?: number
    
    // Advanced Ollama parameters
    repeat_last_n?: number
    presence_penalty?: number
    frequency_penalty?: number
    tfs_z?: number
    typical_p?: number
    mirostat?: number
    mirostat_eta?: number
    mirostat_tau?: number
    penalize_newline?: boolean
  }
}

interface GenerateResponse {
  model: string
  created_at: string
  response: string
  done: boolean
  context?: number[]
  total_duration?: number
  load_duration?: number
  prompt_eval_count?: number
  prompt_eval_duration?: number
  eval_count?: number
  eval_duration?: number
}

class OllamaService {
  private baseUrl: string = 'http://127.0.0.1:11434'
  private isConnected: boolean = false

  // Get available models
  async listModels(): Promise<OllamaModel[]> {
    return this.getModels()
  }

  // Get available models (legacy name)
  async getModels(): Promise<OllamaModel[]> {
    try {
      log.info('Component', '[Ollama] Fetching available models...')
      
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 10000
      })

      if (response.status === 200 && response.data?.models) {
        this.isConnected = true
        const models = response.data.models
        log.info('Component', `[Ollama] ✅ Found ${models.length} models`)
        return models
      }

      throw new Error('Invalid response from Ollama API')
    } catch (error: any) {
      this.isConnected = false
      log.error('[Ollama] Failed to get models:', '[Ollama] Failed to get models:', error.message)
      
      if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
        throw new Error('Ollama service is not running. Please start Ollama first.')
      }
      
      throw new Error(`Failed to get models: ${error.message}`)
    }
  }

  // Generate response
  async generateResponse(request: GenerateRequest): Promise<GenerateResponse> {
    try {
      log.info('Component', `[Ollama] Generating response with model: ${request.model}`)
      
      const response = await axios.post(`${this.baseUrl}/api/generate`, {
        ...request,
        stream: false // Force non-streaming for this method
      }, {
        timeout: 60000
      })

      if (response.status === 200 && response.data) {
        this.isConnected = true
        const result = response.data
        log.info('Component', `[Ollama] ✅ Generated response (${result.response?.length || 0} chars)`)
        return result
      }

      throw new Error('Invalid response from Ollama API')
    } catch (error: any) {
      this.isConnected = false
      log.error('[Ollama] Failed to generate response:', '[Ollama] Failed to generate response:', error.message)
      
      if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
        throw new Error('Ollama service is not running. Please start Ollama first.')
      }
      
      if (error.response?.status === 404) {
        throw new Error(`Model "${request.model}" not found. Please pull the model first.`)
      }
      
      if (error.response?.status === 400) {
        throw new Error(`Invalid request: ${error.response.data?.error || 'Bad request'}`)
      }
      
      throw new Error(`Failed to generate response: ${error.message}`)
    }
  }

  // Pull model
  async pullModel(modelName: string): Promise<void> {
    try {
      log.info('Component', `[Ollama] Pulling model: ${modelName}`)
      
      const response = await axios.post(`${this.baseUrl}/api/pull`, {
        name: modelName
      }, {
        timeout: 300000 // 5 minute timeout for model pulls
      })

      if (response.status === 200) {
        log.info('Component', `[Ollama] ✅ Model ${modelName} pulled successfully`)
        return
      }

      throw new Error('Failed to pull model')
    } catch (error: any) {
      log.error('[Ollama] Failed to pull model ${modelName}:', '[Ollama] Failed to pull model ${modelName}:', error.message)
      
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Ollama service is not running. Please start Ollama first.')
      }
      
      if (error.code === 'ECONNABORTED') {
        throw new Error('Model pull timed out. The model may be too large.')
      }
      
      throw new Error(`Failed to pull model: ${error.message}`)
    }
  }

  // Delete model
  async deleteModel(modelName: string): Promise<void> {
    try {
      log.info('Component', `[Ollama] Deleting model: ${modelName}`)
      
      const response = await axios.delete(`${this.baseUrl}/api/delete`, {
        data: { name: modelName },
        timeout: 30000
      })

      if (response.status === 200) {
        log.info('Component', `[Ollama] ✅ Model ${modelName} deleted successfully`)
        return
      }

      throw new Error('Failed to delete model')
    } catch (error: any) {
      log.error('[Ollama] Failed to delete model ${modelName}:', '[Ollama] Failed to delete model ${modelName}:', error.message)
      
      if (error.code === 'ECONNREFUSED') {
        throw new Error('Ollama service is not running. Please start Ollama first.')
      }
      
      throw new Error(`Failed to delete model: ${error.message}`)
    }
  }

  // Check status
  async checkStatus(): Promise<{ connected: boolean; version?: string; models?: number }> {
    try {
      log.info('Component', '[Ollama] Checking service status...')
      
      // Try to get models to verify connection
      const models = await this.getModels()
      
      this.isConnected = true
      return {
        connected: true,
        version: 'Ollama Server',
        models: models.length
      }
    } catch (error: any) {
      this.isConnected = false
      log.error('[Ollama] Status check failed:', '[Ollama] Status check failed:', error.message)
      return {
        connected: false
      }
    }
  }

  // Start service (placeholder - Ollama should be started externally)
  async startService(): Promise<void> {
    log.info('Component', '[Ollama] Start service requested')
    
    // Check if already running
    const status = await this.checkStatus()
    
    if (status.connected) {
      log.info('Component', '[Ollama] Service is already running')
      return
    }
    
    throw new Error('Ollama must be started manually. Please run "ollama serve" in terminal.')
  }

  // Get metrics
  getMetrics(): any {
    return {
      connected: this.isConnected,
      baseUrl: this.baseUrl,
      lastCheck: Date.now()
    }
  }

  // Stream generate (returns async generator) with AbortSignal + timeout
  async* streamGenerate(options: GenerateRequest & { signal?: AbortSignal; timeoutMs?: number }): AsyncGenerator<string, void, unknown> {
    try {
      log.info('Component', `[Ollama] Starting stream generation with model: ${options.model}`)
      
      const response = await axios.post(`${this.baseUrl}/api/generate`, {
        ...options,
        stream: true
      }, {
        responseType: 'stream',
        timeout: options.timeoutMs ?? 120000,
        signal: options.signal as any
      })

      // Process stream
      for await (const chunk of response.data) {
        const lines = chunk.toString().split('\n').filter(Boolean)
        
        for (const line of lines) {
          try {
            const parsed: GenerateResponse = JSON.parse(line)
            
            if (parsed.response) {
              yield parsed.response
            }
            
            if (parsed.done) {
              log.info('Component', '[Ollama] ✅ Stream generation completed')
              return
            }
          } catch (parseError) {
            log.warn('[Ollama] Failed to parse stream chunk:', '[Ollama] Failed to parse stream chunk:', parseError)
          }
        }
      }
    } catch (error: any) {
      log.error('[Ollama] Stream generation failed:', '[Ollama] Stream generation failed:', error.message)
      throw new Error(`Stream generation failed: ${error.message}`)
    }
  }

  // Health check
  async healthCheck(): Promise<{ healthy: boolean; latency?: number; error?: string }> {
    const startTime = Date.now()
    
    try {
      await axios.get(`${this.baseUrl}/api/tags`, { timeout: 5000 })
      
      const latency = Date.now() - startTime
      this.isConnected = true
      
      log.info('Component', `[Ollama] ✅ Health check passed (${latency}ms)`)
      return { healthy: true, latency }
    } catch (error: any) {
      this.isConnected = false
      const latency = Date.now() - startTime
      
      log.error('[Ollama] ❌ Health check failed (${latency}ms):', '[Ollama] ❌ Health check failed (${latency}ms):', error.message)
      return { 
        healthy: false, 
        latency,
        error: error.message 
      }
    }
  }

  // Get connection status
  isServiceConnected(): boolean {
    return this.isConnected
  }

  // Set base URL (for custom installations)
  setBaseUrl(url: string): void {
    this.baseUrl = url.endsWith('/') ? url.slice(0, -1) : url
    log.info('Component', `[Ollama] Base URL set to: ${this.baseUrl}`)
  }
}

export const ollamaService = new OllamaService()
