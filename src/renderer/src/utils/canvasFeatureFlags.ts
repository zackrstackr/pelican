/**
 * CANVAS FEATURE FLAGS - Configuration for experimental canvas features
 * 
 * Controls progressive enhancement of canvas functionality.
 * Features can be toggled for gradual rollout or A/B testing.
 */

interface FeatureConfig {
  enabled: boolean
  rolloutPercentage?: number
  prerequisites?: string[]
}

interface CanvasFeatures {
  UNIFIED_PANEL: FeatureConfig
  AI_DIFF_OVERLAY: FeatureConfig  
  LIVE_COLLABORATION: FeatureConfig
  ADVANCED_THEMING: FeatureConfig
  PERFORMANCE_MONITORING: FeatureConfig
}

export class CanvasFeatureFlags {
  private static features: CanvasFeatures = {
    UNIFIED_PANEL: { enabled: true },
    AI_DIFF_OVERLAY: { enabled: true },
    LIVE_COLLABORATION: { enabled: false, rolloutPercentage: 10 },
    ADVANCED_THEMING: { enabled: false },
    PERFORMANCE_MONITORING: { enabled: true }
  }

  static isEnabled(feature: keyof CanvasFeatures): boolean {
    const config = this.features[feature]
    if (!config) return false
    
    if (config.rolloutPercentage !== undefined) {
      // Simple hash-based rollout (replace with proper user-based rollout in production)
      const hash = Math.abs(Date.now() % 100)
      return config.enabled && hash < config.rolloutPercentage
    }
    
    return config.enabled
  }

  static async initialize(): Promise<void> {
    // Load feature flags from settings or remote config
    // For now, use defaults defined above
    return Promise.resolve()
  }

  static getEnabledFeatures(): string[] {
    return Object.entries(this.features)
      .filter(([key]) => this.isEnabled(key as keyof CanvasFeatures))
      .map(([feature]) => feature)
  }
}

export default CanvasFeatureFlags
