// src/main/handlers/tools-handler.ts - Tools & workflows domain with real implementations
import { BaseHandler } from './base-handler'
import { z } from 'zod'
import axios from 'axios'

export class ToolsHandler extends BaseHandler {
  private ollamaBaseUrl = 'http://127.0.0.1:11434'

  constructor() {
    super('tools')
  }

  register(): void {
    // Code Generation - Real implementations
    this.registerHandler(
      'get-available-models',
      null,
      z.array(z.string()),
      async () => {
        console.log('[Tools] Getting available models for code generation')
        
        try {
          const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`)
          const models = response.data.models || []
          
          // Filter models suitable for code generation
          const codeModels = models
            .map((model: any) => model.name)
            .filter((name: string) => 
              name.includes('code') || 
              name.includes('coder') || 
              name.includes('llama') ||
              name.includes('deepseek') ||
              name.includes('qwen')
            )
          
          console.log(`[Tools] Found ${codeModels.length} code-capable models`)
          return codeModels
        } catch (error: any) {
          console.error('[Tools] Failed to get models:', error.message)
          return ['llama3.2:latest'] // Fallback
        }
      }
    )

    this.registerHandler(
      'select-best-code-model',
      null,
      z.string(),
      async () => {
        console.log('[Tools] Selecting best code model')
        
        try {
          const models = await this.getAvailableModels()
          
          // Prioritize code-specific models
          const priorities = [
            'deepseek-coder',
            'code-llama',
            'codestral',
            'qwen-coder',
            'llama3.2:latest'
          ]
          
          for (const priority of priorities) {
            const match = models.find(model => model.includes(priority))
            if (match) {
              console.log(`[Tools] Selected code model: ${match}`)
              return match
            }
          }
          
          // Fallback to first available model
          const fallback = models[0] || 'llama3.2:latest'
          console.log(`[Tools] Using fallback model: ${fallback}`)
          return fallback
        } catch (error: any) {
          console.error('[Tools] Failed to select model:', error.message)
          return 'llama3.2:latest'
        }
      }
    )

    this.registerHandler(
      'generate-code',
      z.tuple([z.string(), z.string()]),
      z.string(),
      async ([prompt, language]) => {
        console.log(`[Tools] Generating ${language} code for prompt: ${prompt.substring(0, 100)}...`)
        
        try {
          const bestModel = await this.selectBestCodeModel()
          
          const systemPrompt = `You are an expert ${language} programmer. Generate clean, well-commented, production-ready code. Only return the code without explanations unless asked.`
          
          const codePrompt = `Generate ${language} code for: ${prompt}

Requirements:
- Write clean, readable code
- Include appropriate comments
- Follow ${language} best practices
- Make it production-ready

Code:`

          const response = await axios.post(`${this.ollamaBaseUrl}/api/generate`, {
            model: bestModel,
            prompt: codePrompt,
            system: systemPrompt,
            stream: false,
            options: {
              temperature: 0.1, // Low temperature for more deterministic code
              num_predict: 4000
            }
          }, {
            timeout: 60000
          })

          if (response.status === 200 && response.data?.response) {
            const generatedCode = response.data.response.trim()
            console.log(`[Tools] ✅ Generated ${generatedCode.length} characters of ${language} code`)
            return generatedCode
          } else {
            throw new Error('Invalid response from Ollama')
          }

        } catch (error: any) {
          console.error('[Tools] Code generation failed:', error.message)
          
          if (error.code === 'ECONNREFUSED') {
            throw new Error('Ollama service is not running. Please start Ollama first.')
          }
          
          throw new Error(`Code generation failed: ${error.message}`)
        }
      }
    )

    // All other tools methods as placeholders (tuning, workflows, etc.)
    const placeholderMethods = [
      // Tuning
      'get-available-models-for-tuning', 'get-all-tuning-datasets', 'get-all-tuning-jobs',
      'create-tuning-dataset', 'update-tuning-dataset', 'export-tuning-dataset',
      'export-dataset', 'delete-dataset', 'start-tuning-job', 'cancel-tuning-job',
      'delete-tuning-job',
      
      // Workflows
      'workflow-get-all', 'workflow-get-stats', 'workflow-get-templates',
      'workflow-get-executions', 'workflow-create', 'workflow-create-from-template',
      'workflow-trigger', 'workflow-delete', 'workflow-update',
      
      // Browser
      'browser-create-session',
      
      // Reddit
      'reddit-get-status', 'reddit-agent-get-config', 'reddit-agent-get-stats',
      'reddit-authenticate', 'reddit-agent-start', 'reddit-agent-stop',
      'reddit-agent-update-config', 'reddit-disconnect',
      
      // Model UI
      'get-model-avatar', 'upload-model-avatar', 'remove-model-avatar',
      
      // UMSL
      'umsl-store-memory', 'umsl-retrieve-context', 'umsl-advanced-search',
      'umsl-create-thread', 'umsl-add-to-thread', 'umsl-get-thread',
      'umsl-register-model', 'umsl-load-model', 'umsl-unload-model',
      'umsl-execute-model', 'umsl-prefetch-models', 'umsl-update-resource-quota',
      'umsl-get-model-stats', 'umsl-get-resource-usage', 'umsl-get-memory-stats'
    ]

    placeholderMethods.forEach(method => {
      this.registerSimpleHandler(method, async (...args) => {
        console.log(`[Tools] Placeholder for ${method}:`, args)
        return { placeholder: true, method, args }
      })
    })
  }

  // Helper methods for code generation
  private async getAvailableModels(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.ollamaBaseUrl}/api/tags`)
      return response.data.models?.map((model: any) => model.name) || []
    } catch {
      return ['llama3.2:latest']
    }
  }

  private async selectBestCodeModel(): Promise<string> {
    const models = await this.getAvailableModels()
    
    const priorities = [
      'deepseek-coder',
      'code-llama', 
      'codestral',
      'qwen-coder',
      'llama3.2:latest'
    ]
    
    for (const priority of priorities) {
      const match = models.find(model => model.includes(priority))
      if (match) return match
    }
    
    return models[0] || 'llama3.2:latest'
  }
}