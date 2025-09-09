// Enhanced language detection for canvas system
export function detectLanguage(text: string): string | undefined {
  if (/```\s*(ts|typescript)/i.test(text)) return 'ts'
  if (/```\s*(js|javascript)/i.test(text)) return 'js'
  if (/```\s*(py|python)/i.test(text)) return 'py'
  if (/```\s*(json)/i.test(text)) return 'json'
  if (/```\s*(md|markdown)/i.test(text)) return 'md'
  return undefined
}

export function detectLanguageFromExtension(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'ts': case 'tsx': return 'typescript'
    case 'js': case 'jsx': return 'javascript'
    case 'py': return 'python'
    case 'json': return 'json'
    case 'md': case 'markdown': return 'markdown'
    case 'html': case 'htm': return 'html'
    case 'css': return 'css'
    case 'scss': case 'sass': return 'scss'
    case 'yaml': case 'yml': return 'yaml'
    case 'xml': return 'xml'
    case 'sql': return 'sql'
    case 'sh': case 'bash': return 'shell'
    case 'dockerfile': return 'dockerfile'
    case 'rs': return 'rust'
    case 'go': return 'go'
    case 'java': return 'java'
    case 'c': return 'c'
    case 'cpp': case 'cc': case 'cxx': return 'cpp'
    case 'cs': return 'csharp'
    case 'php': return 'php'
    case 'rb': return 'ruby'
    case 'swift': return 'swift'
    case 'kt': case 'kts': return 'kotlin'
    case 'scala': return 'scala'
    case 'r': return 'r'
    case 'matlab': case 'm': return 'matlab'
    case 'toml': return 'toml'
    case 'ini': return 'ini'
    case 'tex': return 'latex'
    default: return 'plaintext'
  }
}

export function getMonacoTheme(): string {
  return 'vs-dark'
}

export function getLanguageIcon(language: string): string {
  switch (language.toLowerCase()) {
    case 'typescript': return '📘'
    case 'javascript': return '📙'
    case 'python': return '🐍'
    case 'json': return '📋'
    case 'markdown': return '📝'
    case 'html': return '🌐'
    case 'css': case 'scss': return '🎨'
    case 'yaml': case 'yml': return '⚙️'
    case 'dockerfile': return '🐳'
    case 'rust': return '🦀'
    case 'go': return '🐹'
    case 'java': return '☕'
    case 'cpp': case 'c': return '⚡'
    case 'csharp': return '🔷'
    case 'php': return '🐘'
    case 'ruby': return '💎'
    case 'swift': return '🍃'
    case 'shell': return '💻'
    default: return '📄'
  }
}

