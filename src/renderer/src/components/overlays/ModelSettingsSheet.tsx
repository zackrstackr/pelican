import React from 'react'
import { Sliders } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import ModelSettingsPanel from '@/components/panels/ModelSettingsPanel'

export default function ModelSettingsSheet({ model, onRefreshModels }: { model: string | null | undefined; onRefreshModels: () => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="border-none shadow-none hover:bg-transparent" title="Model parameters" aria-label="Model parameters">
          <Sliders className="w-5 h-5" strokeWidth={2} />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[400px] sm:w-[540px]">
        {open && (
          <div className="mt-2">
            <ModelSettingsPanel model={model} onRefreshModels={onRefreshModels} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
