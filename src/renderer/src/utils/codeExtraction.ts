/**
 * Utilities to extract fenced code blocks and narration from markdown-ish text.
 * These are lightweight migration stubs intended to keep the app running.
 */

export type CodeBlock = {
  language: string | null
  content: string
  fence: string // the opening fence, e.g. ```ts
}

const fenceRegex = /```([\w+-]*)\n([\s\S]*?)```/g;

export function extractCodeBlocks(text: string): CodeBlock[] {
  const blocks: CodeBlock[] = []
  if (!text) return blocks
  let m: RegExpExecArray | null
  while ((m = fenceRegex.exec(text)) !== null) {
    const lang = (m[1] || '').trim() || null
    const content = (m[2] || '').replace(/\s+$/,'')
    blocks.push({ language: lang, content, fence: '```' + (lang ?? '') })
  }
  return blocks
}

export function hasCompleteFencedBlocks(text: string): boolean {
  if (!text) return false
  // A naive heuristic: an even count of ``` usually means fences closed
  const count = (text.match(/```/g) || []).length
  if (count >= 2 && count % 2 === 0) return true
  // Or any match of a complete block
  return fenceRegex.test(text)
}

export function detectCompletedFence(text: string): boolean {
  // Backward-compat alias: return whether fences are balanced/closed
  return hasCompleteFencedBlocks(text)
}

export function processMessageContent(text: string, _strip = true): { narration: string; codeBlocks: CodeBlock[] } {
  const codeBlocks = extractCodeBlocks(text)
  // Remove fenced blocks to produce narration content
  const narration = text.replace(fenceRegex, '').trim()
  return { narration, codeBlocks }
}

