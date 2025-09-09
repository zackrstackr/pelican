import React from 'react'
import { Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet'
import ThemeToggle from '@/components/overlays/ThemeToggle'
import { useSettingsStore } from '@/stores/useSettingsStore'

export default function SettingsSheet() {
  const [open, setOpen] = React.useState(false)
  const streamingEnabled = useSettingsStore((s) => s.streamingEnabled)
  const setStreamingEnabled = useSettingsStore((s) => s.setStreamingEnabled)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="border-none shadow-none hover:bg-transparent" title="Settings" aria-label="Settings">
          <Settings className="w-5 h-5" strokeWidth={2} />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[400px] sm:w-[540px]">
        {open && (
          <>
            <SheetHeader>
              <SheetTitle>Settings</SheetTitle>
              <SheetDescription>Preferences and system options</SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-4 text-sm">
              <div className="p-3 rounded-lg border bg-gray-900/60">
                <div className="font-medium mb-2">Appearance</div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Theme</span>
                  <ThemeToggle />
                </div>
              </div>
              <div className="p-3 rounded-lg border bg-gray-900/60">Models — default model, performance</div>
              <div className="p-3 rounded-lg border bg-gray-900/60">
                <div className="font-medium mb-2">Chat</div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Streaming</span>
                  <Button
                    variant={streamingEnabled ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setStreamingEnabled(!streamingEnabled)}
                    aria-pressed={streamingEnabled}
                  >
                    {streamingEnabled ? 'On' : 'Off'}
                  </Button>
                </div>
              </div>
              <div className="p-3 rounded-lg border bg-gray-900/60">Canvas — editor, autosave, diffs</div>
              <div className="p-3 rounded-lg border bg-gray-900/60">Privacy — telemetry, data retention</div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
