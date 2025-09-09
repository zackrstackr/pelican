import React from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useModelSettingsStore, DEFAULT_SETTINGS } from '@/stores/useModelSettingsStore'

export interface ModelSettingsPanelProps {
  model: string | null | undefined
  onRefreshModels: () => void
}

const ModelSettingsPanel = React.memo(function ModelSettingsPanel({ model, onRefreshModels }: ModelSettingsPanelProps) {
  const key = ((model || 'default') as string).toLowerCase()
  const applyPreset = useModelSettingsStore((s) => s.applyPreset)
  const resetFor = useModelSettingsStore((s) => s.resetFor)
  const save = useModelSettingsStore((s) => s.save)
  const [showAdvanced, setShowAdvanced] = React.useState(false)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-medium">
        <span>Model Settings</span>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" title="Fast preset" onClick={() => applyPreset(model || 'default', 'fast')}>Fast</Button>
          <Button size="sm" variant="ghost" title="Balanced preset" onClick={() => applyPreset(model || 'default', 'balanced')}>Balanced</Button>
          <Button size="sm" variant="ghost" title="Quality preset" onClick={() => applyPreset(model || 'default', 'quality')}>Quality</Button>
          <Button size="sm" variant="ghost" title="Refresh models" onClick={onRefreshModels}>Refresh</Button>
        </div>
      </div>

      <div className="grid gap-3 text-sm">
        {/* Basic Settings */}
        <SettingRow label="Temperature" value={<ModelSettingValue model={model} setting="temperature" format="0.00" />}>
          <ModelSettingSlider model={model} setting="temperature" min={0} max={2} step={0.05} />
        </SettingRow>

        <SettingRow label="Top P" value={<ModelSettingValue model={model} setting="topP" format="0.00" />}>
          <ModelSettingSlider model={model} setting="topP" min={0} max={1} step={0.01} />
        </SettingRow>

        <SettingRow label="Top K" value={<ModelSettingValue model={model} setting="topK" />}>
          <ModelSettingSlider model={model} setting="topK" min={0} max={100} step={1} />
        </SettingRow>

        <SettingRow label="Repeat Penalty" value={<ModelSettingValue model={model} setting="repeatPenalty" format="0.00" />}>
          <ModelSettingSlider model={model} setting="repeatPenalty" min={0} max={2} step={0.05} />
        </SettingRow>

        <SettingRow label="Max Tokens" value={<ModelSettingValue model={model} setting="maxTokens" />}>
          <ModelSettingSlider model={model} setting="maxTokens" min={16} max={8192} step={16} />
        </SettingRow>

        {/* Advanced Settings Toggle */}
        <div className="pt-2 border-t border-border/50">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full justify-between p-2 h-8 text-muted-foreground hover:text-foreground"
          >
            <span>Advanced Settings</span>
            {showAdvanced ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </Button>
        </div>

        {/* Advanced Settings */}
        {showAdvanced && (
          <>
            <SettingRow label="Context Size" value={<ModelSettingValue model={model} setting="numCtx" />}>
              <ModelSettingSlider model={model} setting="numCtx" min={512} max={32768} step={256} />
            </SettingRow>

            <SettingRow label="Repeat Last N" value={<ModelSettingValue model={model} setting="repeatLastN" />}>
              <ModelSettingSlider model={model} setting="repeatLastN" min={-1} max={2048} step={1} />
            </SettingRow>

            <SettingRow label="Presence Penalty" value={<ModelSettingValue model={model} setting="presencePenalty" format="0.00" />}>
              <ModelSettingSlider model={model} setting="presencePenalty" min={-2} max={2} step={0.05} />
            </SettingRow>

            <SettingRow label="Frequency Penalty" value={<ModelSettingValue model={model} setting="frequencyPenalty" format="0.00" />}>
              <ModelSettingSlider model={model} setting="frequencyPenalty" min={-2} max={2} step={0.05} />
            </SettingRow>

            <SettingRow label="TFS Z" value={<ModelSettingValue model={model} setting="tfsZ" format="0.00" />}>
              <ModelSettingSlider model={model} setting="tfsZ" min={0} max={1} step={0.01} />
            </SettingRow>

            <SettingRow label="Typical P" value={<ModelSettingValue model={model} setting="typicalP" format="0.00" />}>
              <ModelSettingSlider model={model} setting="typicalP" min={0} max={1} step={0.01} />
            </SettingRow>

            <SettingRow label="Mirostat" value={<ModelSettingValue model={model} setting="mirostat" />}>
              <ModelSettingSlider model={model} setting="mirostat" min={0} max={2} step={1} />
            </SettingRow>

            <SettingRow label="Mirostat Eta" value={<ModelSettingValue model={model} setting="mirostatEta" format="0.00" />}>
              <ModelSettingSlider model={model} setting="mirostatEta" min={0} max={1} step={0.01} />
            </SettingRow>

            <SettingRow label="Mirostat Tau" value={<ModelSettingValue model={model} setting="mirostatTau" format="0.00" />}>
              <ModelSettingSlider model={model} setting="mirostatTau" min={0} max={10} step={0.1} />
            </SettingRow>

            <LabelRow label="Penalize Newline">
              <ModelSettingBoolean model={model} setting="penalizeNewline" />
            </LabelRow>
          </>
        )}

        <LabelRow label="Seed">
          <ModelSettingNumber model={model} setting="seed" min={-2147483648} max={2147483647} step={1} />
        </LabelRow>

        <LabelRow label="Persona">
          <ModelSettingText model={model} setting="persona" placeholder="e.g. helpful, coder" />
        </LabelRow>

        <LabelRow label="Stop Sequences">
          <ModelSettingStops model={model} />
        </LabelRow>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={() => resetFor(model || 'default')}>Reset</Button>
        <Button size="sm" onClick={() => save()}>Apply</Button>
      </div>
    </div>
  )
})

export default ModelSettingsPanel

function SettingRow({ label, value, children }: { label: string; value: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className="ml-2">{value}</span>
      </div>
      {children}
    </div>
  )
}

function LabelRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-2">{children}</span>
    </label>
  )
}

function ModelSettingNumber({ model, setting, min, max, step }: { model: string | null | undefined; setting: 'temperature' | 'topP' | 'maxTokens' | 'seed' | 'numCtx' | 'repeatLastN' | 'mirostat'; min: number; max: number; step: number }) {
  const key = ((model || 'default') as string).toLowerCase()
  const storeVal = useModelSettingsStore((s) => ((s.settings as any)[key]?.[setting] ?? (DEFAULT_SETTINGS as any)[setting]) as any)
  const setFor = useModelSettingsStore((s) => s.setFor)
  const [local, setLocal] = React.useState<string>(() => (storeVal ?? '').toString())
  React.useEffect(() => { setLocal((storeVal ?? '').toString()) }, [storeVal])
  const commit = React.useCallback(() => {
    const n = Number(local)
    if (Number.isFinite(n) && n !== storeVal) setFor(model, { [setting]: n } as any)
  }, [local, model, setFor, setting, storeVal])
  return (
    <input type="number" min={min} max={max} step={step} value={local} onChange={(e) => setLocal(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} className="w-24 bg-gray-900 border rounded px-2 py-1" />
  )
}

function ModelSettingText({ model, setting, placeholder }: { model: string | null | undefined; setting: 'persona'; placeholder?: string }) {
  const key = ((model || 'default') as string).toLowerCase()
  const storeVal = useModelSettingsStore((s) => ((s.settings as any)[key]?.[setting] ?? (DEFAULT_SETTINGS as any)[setting])) as string
  const setFor = useModelSettingsStore((s) => s.setFor)
  const [local, setLocal] = React.useState<string>(storeVal || '')
  React.useEffect(() => setLocal(storeVal || ''), [storeVal])
  const commit = React.useCallback(() => { if (local !== storeVal) setFor(model, { [setting]: local } as any) }, [local, model, setFor, setting, storeVal])
  return (
    <input type="text" value={local} placeholder={placeholder} onChange={(e) => setLocal(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} className="w-40 bg-gray-900 border rounded px-2 py-1" />
  )
}

function ModelSettingStops({ model }: { model: string | null | undefined }) {
  const key = ((model || 'default') as string).toLowerCase()
  const storeVal = useModelSettingsStore((s) => ((s.settings as any)[key]?.stop ?? DEFAULT_SETTINGS.stop)) as string[]
  const setFor = useModelSettingsStore((s) => s.setFor)
  const joinedFromStore = React.useMemo(
    () => (Array.isArray(storeVal) ? storeVal.join(', ') : ''),
    [storeVal]
  )
  const [local, setLocal] = React.useState<string>(() => joinedFromStore)
  // Sync input when store value changes externally (e.g., presets/reset)
  React.useEffect(() => {
    if (local !== joinedFromStore) setLocal(joinedFromStore)
  }, [joinedFromStore])
  const arraysEqual = (a: string[], b: string[]) => {
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }
  const commit = React.useCallback(() => {
    const parts = local.split(',').map(s => s.trim()).filter(Boolean)
    if (!arraysEqual(parts, Array.isArray(storeVal) ? storeVal : [])) {
      setFor(model, { stop: parts } as any)
    }
  }, [local, model, setFor, storeVal])
  return (
    <input
      type="text"
      value={local}
      placeholder="e.g. +User:, +Assistant:"
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
      className="w-full bg-gray-900 border rounded px-2 py-1"
    />
  )
}

function ModelSettingBoolean({ model, setting }: { model: string | null | undefined; setting: 'penalizeNewline' }) {
  const key = ((model || 'default') as string).toLowerCase()
  const storeVal = useModelSettingsStore((s) => ((s.settings as any)[key]?.[setting] ?? (DEFAULT_SETTINGS as any)[setting])) as boolean
  const setFor = useModelSettingsStore((s) => s.setFor)
  const handleChange = React.useCallback((checked: boolean) => {
    setFor(model, { [setting]: checked } as any)
  }, [model, setFor, setting])
  return (
    <input 
      type="checkbox" 
      checked={storeVal} 
      onChange={(e) => handleChange(e.target.checked)} 
      className="w-4 h-4 rounded border"
    />
  )
}

function ModelSettingSlider({ model, setting, min, max, step }: { model: string | null | undefined; setting: 'temperature' | 'topP' | 'maxTokens' | 'topK' | 'repeatPenalty' | 'numCtx' | 'repeatLastN' | 'presencePenalty' | 'frequencyPenalty' | 'tfsZ' | 'typicalP' | 'mirostat' | 'mirostatEta' | 'mirostatTau'; min: number; max: number; step: number }) {
  const key = ((model || 'default') as string).toLowerCase()
  const current = useModelSettingsStore((s) => ((s.settings as any)[key]?.[setting] ?? (DEFAULT_SETTINGS as any)[setting]))
  const setFor = useModelSettingsStore((s) => s.setFor)
  const safe = Number.isFinite(Number(current)) ? Number(current) : min
  const [local, setLocal] = React.useState<[number]>([safe])
  const lastCurrentRef = React.useRef(safe)
  
  React.useEffect(() => {
    const v = Number.isFinite(Number(current)) ? Number(current) : min
    // Prevent infinite loops with ref tracking and precision-aware comparison
    if (Math.abs(lastCurrentRef.current - v) > (step / 10)) {
      lastCurrentRef.current = v
      setLocal(prev => (Math.abs(prev[0] - v) > (step / 10) ? [v] as [number] : prev))
    }
  }, [current, min, step])
  
  return (
    <Slider min={min} max={max} step={step} value={local} onValueChange={(vals) => setLocal([Number(vals[0])])} onValueCommit={(vals) => {
      const n = Number(vals[0])
      if (Number.isFinite(n) && Math.abs(n - current) > (step / 10)) setFor(model, { [setting]: n } as any)
    }} className="w-full" />
  )
}

function ModelSettingValue({ model, setting, format }: { model: string | null | undefined; setting: 'temperature' | 'topP' | 'maxTokens' | 'topK' | 'repeatPenalty' | 'numCtx' | 'repeatLastN' | 'presencePenalty' | 'frequencyPenalty' | 'tfsZ' | 'typicalP' | 'mirostat' | 'mirostatEta' | 'mirostatTau'; format?: '0.00' }) {
  const key = ((model || 'default') as string).toLowerCase()
  const value = useModelSettingsStore((s) => ((s.settings as any)[key]?.[setting] ?? (DEFAULT_SETTINGS as any)[setting]))
  const text = typeof value === 'number' && format === '0.00' ? value.toFixed(2) : String(value)
  return <span className="text-xs text-muted-foreground">{text}</span>
}
