import { extractCodeBlocks } from './codeExtraction'

type CanvasFile = { path: string; content: string; language: string }

export async function processCanvasMessage(
  content: string,
  messageId: string,
  conversationId: string,
  options?: { targetPath?: string; targetContent?: string }
): Promise<{ handled: boolean; narration: string; files: CanvasFile[] }> {
  const blocks = extractCodeBlocks(content).map(b => ({
    language: (b.language || inferLanguage(b.content) || 'txt').toLowerCase(),
    content: b.content
  }))
  const narration = content.replace(/```[\w+-]*\n([\s\S]*?)```/g, '').trim()

  if (!blocks.length) {
    return { handled: false, narration, files: [] }
  }

  // If a targetPath is provided, prefer content matching its extension
  const targetPath = options?.targetPath
  if (targetPath) {
    const targetExt = (targetPath.split('.').pop() || '').toLowerCase()
    const best = pickBestForExt(blocks, targetExt)
    if (!best) {
      // No suitable block for this target format; skip writing to preserve format
      return { handled: false, narration, files: [] }
    }
    let finalContent = best.content
    // If we have the existing target content, try region-aware merge
    if (options?.targetContent) {
      const merged = mergeIntoTarget(options.targetContent, finalContent, targetExt)
      if (merged !== null) {
        finalContent = merged
      } else {
        // If no safe merge strategy, avoid overwriting entire file
        return { handled: false, narration, files: [] }
      }
    }
    const lang = best.language || inferLanguage(finalContent) || 'txt'
    const files: CanvasFile[] = [{ path: targetPath, content: finalContent, language: lang }]
    return { handled: true, narration, files }
  }

  // Otherwise map blocks to hidden internal files
  const files: CanvasFile[] = blocks.map((b, idx) => {
    const lang = (b.language || 'txt').toLowerCase()
    const ext = langToExt(lang)
    const path = `.internal/msg-${conversationId}/${messageId}-${idx + 1}.${ext}`
    return { path, content: b.content, language: lang }
  })

  return { handled: true, narration, files }
}

function langToExt(lang: string): string {
  switch (lang) {
    case 'typescript':
    case 'ts':
      return 'ts'
    case 'javascript':
    case 'js':
      return 'js'
    case 'python':
    case 'py':
      return 'py'
    case 'json':
      return 'json'
    case 'markdown':
    case 'md':
      return 'md'
    case 'tsx':
      return 'tsx'
    case 'jsx':
      return 'jsx'
    default:
      return 'txt'
  }
}

// Heuristic language inference for unfenced or unlabelled blocks
function inferLanguage(text: string): string | null {
  const t = (text || '').slice(0, 500).toLowerCase()
  if (/(<html|<!doctype html|<div|<span|<head|<body)/.test(t)) return 'html'
  if (/\b(function|const|let|var)\b/.test(t) && /[{;}]/.test(t)) return 'js'
  if (/\bdef\s+\w+\s*\(/.test(t) || /:\n\s+/.test(t)) return 'py'
  if (/^\s*\{[\s\S]*\}\s*$/.test(t)) return 'json'
  return null
}

function pickBestForExt(blocks: Array<{ language: string; content: string }>, ext: string) {
  if (!ext) return null
  const candidates = blocks.filter(b => langToExt(b.language) === ext)
  if (candidates.length) return candidates[candidates.length - 1]
  // Special cases
  if (ext === 'tsx') {
    const tsxLike = blocks.find(b => ['tsx', 'typescriptreact'].includes(b.language))
    if (tsxLike) return tsxLike
  }
  if (ext === 'jsx') {
    const jsxLike = blocks.find(b => ['jsx', 'javascriptreact'].includes(b.language))
    if (jsxLike) return jsxLike
  }
  return null
}

// Merge helpers: replace content between explicit markers per format, else fallback null
function mergeIntoTarget(target: string, patch: string, ext: string): string | null {
  switch (ext) {
    case 'html':
    case 'htm':
      return mergeHtml(target, patch)
    case 'tsx':
    case 'jsx':
    case 'ts':
    case 'js':
      return mergeCodeWithMarkers(target, patch)
    case 'md':
      return mergeMarkdown(target, patch)
    default:
      return null
  }
}

function mergeHtml(target: string, patch: string): string | null {
  // Replace between <!-- canvas:start[:id] --> and <!-- canvas:end[:id] --> markers. If multiple, use :main
  const merged = replaceBetweenMarkers(
    target,
    /<!--\s*canvas:start(?::([\w-]+))?\s*-->/i,
    /<!--\s*canvas:end(?::([\w-]+))?\s*-->/i,
    patch,
    'main'
  )
  if (merged !== null) return merged
  return null
}

function mergeMarkdown(target: string, patch: string): string | null {
  // Same marker style as HTML using comments
  const merged = replaceBetweenMarkers(
    target,
    /<!--\s*canvas:start(?::([\w-]+))?\s*-->/i,
    /<!--\s*canvas:end(?::([\w-]+))?\s*-->/i,
    patch,
    'main'
  )
  if (merged !== null) return merged
  return null
}

function mergeCodeWithMarkers(target: string, patch: string): string | null {
  // JS/TS/JSX/TSX: line comment or block comment markers
  const mergedLine = replaceBetweenMarkers(
    target,
    /\/\/\s*canvas:start(?:\(([\w-]+)\))?\s*$/m,
    /\/\/\s*canvas:end(?:\(([\w-]+)\))?\s*$/m,
    patch,
    'main'
  )
  if (mergedLine !== null) return mergedLine
  const mergedBlock = replaceBetweenMarkers(
    target,
    /\/\*\s*canvas:start(?:\(([\w-]+)\))?\s*\*\//m,
    /\/\*\s*canvas:end(?:\(([\w-]+)\))?\s*\*\//m,
    patch,
    'main'
  )
  if (mergedBlock !== null) return mergedBlock
  return null
}

// Generic region replacement between start/end regexes. If markers have ids, prefer matching id; else use first pair.
function replaceBetweenMarkers(
  input: string,
  startRe: RegExp,
  endRe: RegExp,
  replacement: string,
  preferredId?: string
): string | null {
  const starts: Array<{ idx: number; id?: string; len: number }> = []
  const ends: Array<{ idx: number; id?: string; len: number }> = []

  let m: RegExpExecArray | null
  const gStart = new RegExp(startRe.source, startRe.flags.includes('g') ? startRe.flags : startRe.flags + 'g')
  const gEnd = new RegExp(endRe.source, endRe.flags.includes('g') ? endRe.flags : endRe.flags + 'g')

  while ((m = gStart.exec(input)) !== null) {
    starts.push({ idx: m.index, id: m[1], len: m[0].length })
  }
  while ((m = gEnd.exec(input)) !== null) {
    ends.push({ idx: m.index, id: m[1], len: m[0].length })
  }

  // Match pairs by nearest end after start, optionally filtered by id
  const candidates: Array<{ s: number; e: number; sLen: number; eLen: number }> = []
  for (const s of starts) {
    const e = ends.find(en => en.idx > s.idx && (!s.id || !en.id || en.id === s.id))
    if (e) candidates.push({ s: s.idx, e: e.idx, sLen: s.len, eLen: e.len })
  }
  if (!candidates.length) return null
  // Prefer a region where id matches preferredId if present in markers
  let chosen = candidates[0]
  if (preferredId) {
    const s = starts.find(st => st.id === preferredId)
    const e = s && ends.find(en => en.idx > s.idx && (!en.id || en.id === preferredId))
    if (s && e) {
      chosen = { s: s.idx, e: e.idx, sLen: s.len, eLen: e.len }
    }
  }
  const before = input.slice(0, chosen.s + chosen.sLen)
  const after = input.slice(chosen.e)
  return before + '\n' + replacement + '\n' + after
}

export default { processCanvasMessage }
