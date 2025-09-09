import React, { useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Share2 } from 'lucide-react'
import { useEnhancedMessageStore } from '@/stores/enhancedMessageStore'

function formatDateStamp() {
  const d = new Date()
  return d.toISOString().replace(/[:]/g, '-').slice(0, 19)
}

function toMarkdown(messages: Array<{ role: string; content: string; displayContent?: string | undefined }>) {
  return messages
    .map(m => `### ${m.role}\n\n${(m.displayContent ?? m.content ?? '').trim()}\n`)
    .join('\n')
    .trim()
}

function toJSON(messages: any[]) {
  return JSON.stringify({ exportedAt: new Date().toISOString(), messages }, null, 2)
}

export default function ShareExportMenu() {
  const { messages } = useEnhancedMessageStore()

  const doExport = useCallback(async (kind: 'md' | 'json' | 'copy-md' | 'copy-json') => {
    try {
      const data: Array<{ role: string; content: string; displayContent?: string | undefined }> = messages.map(m => {
        const base: { role: string; content: string; displayContent?: string | undefined } = {
          role: m.role,
          content: m.content
        }
        if (m.displayContent !== undefined) base.displayContent = m.displayContent
        return base
      })
      const md = toMarkdown(data)
      const json = toJSON(messages)
      if (kind === 'copy-md') {
        await navigator.clipboard.writeText(md)
        return
      }
      if (kind === 'copy-json') {
        await navigator.clipboard.writeText(json)
        return
      }
      if (kind === 'md') {
        const name = `conversation-${formatDateStamp()}.md`
        await (window as any).api.fsSaveFileDialog?.(name, md)
        return
      }
      if (kind === 'json') {
        const name = `conversation-${formatDateStamp()}.json`
        await (window as any).api.fsSaveFileDialog?.(name, json)
        return
      }
    } catch (e) {
      console.error('Share/Export failed:', e)
    }
  }, [messages])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="border-none shadow-none hover:bg-transparent" title="Share / Export conversation" aria-label="Share or Export">
          <Share2 className="w-5 h-5" strokeWidth={2} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[200px]">
        <DropdownMenuItem onClick={() => void doExport('md')}>Export as Markdown (.md)</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void doExport('json')}>Export as JSON (.json)</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void doExport('copy-md')}>Copy Markdown to clipboard</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void doExport('copy-json')}>Copy JSON to clipboard</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
