import { parseHyperlink } from '@/domain/links'

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'del'; children: InlineNode[] }
  | { type: 'code'; text: string }
  | {
      type: 'link'
      href: string
      kind: 'external' | 'node' | 'invalid'
      children: InlineNode[]
    }

export type NoteBlock =
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'heading'; level: 1 | 2 | 3; children: InlineNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'quote'; children: InlineNode[] }
  | { type: 'code'; text: string }

function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = []
  let buffer = ''
  let index = 0

  const flush = () => {
    if (!buffer) return
    nodes.push({ type: 'text', text: buffer })
    buffer = ''
  }

  while (index < text.length) {
    const rest = text.slice(index)

    if (rest.startsWith('`')) {
      const end = rest.indexOf('`', 1)
      if (end > 1) {
        flush()
        nodes.push({ type: 'code', text: rest.slice(1, end) })
        index += end + 1
        continue
      }
    }

    if (rest.startsWith('[')) {
      const match = rest.match(/^\[([^\]]*)\]\(([^)\s]+)\)/)
      if (match) {
        flush()
        const parsed = parseHyperlink(match[2])
        nodes.push({
          type: 'link',
          href: match[2],
          kind: parsed.kind === 'invalid' ? 'invalid' : parsed.kind,
          children: parseInline(match[1]),
        })
        index += match[0].length
        continue
      }
    }

    if (rest.startsWith('**') || rest.startsWith('__')) {
      const marker = rest.slice(0, 2)
      const end = rest.indexOf(marker, 2)
      if (end > 2) {
        flush()
        nodes.push({ type: 'strong', children: parseInline(rest.slice(2, end)) })
        index += end + 2
        continue
      }
    }

    if (rest.startsWith('~~')) {
      const end = rest.indexOf('~~', 2)
      if (end > 2) {
        flush()
        nodes.push({ type: 'del', children: parseInline(rest.slice(2, end)) })
        index += end + 2
        continue
      }
    }

    if (rest.startsWith('*') || rest.startsWith('_')) {
      const marker = rest[0]
      const end = rest.indexOf(marker, 1)
      if (end > 1) {
        flush()
        nodes.push({ type: 'em', children: parseInline(rest.slice(1, end)) })
        index += end + 1
        continue
      }
    }

    buffer += rest[0]
    index += 1
  }

  flush()
  return nodes
}

const LIST_PATTERN = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/
const HEADING_PATTERN = /^(#{1,3})\s+(.*)$/
const QUOTE_PATTERN = /^>\s?/

function isSpecialLine(line: string): boolean {
  return (
    /^```/.test(line) ||
    HEADING_PATTERN.test(line) ||
    LIST_PATTERN.test(line) ||
    QUOTE_PATTERN.test(line)
  )
}

export function parseNoteMarkdown(source: string): NoteBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: NoteBlock[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]

    if (!line.trim()) {
      index += 1
      continue
    }

    if (/^```/.test(line)) {
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^```/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push({ type: 'code', text: code.join('\n') })
      continue
    }

    const heading = line.match(HEADING_PATTERN)
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        children: parseInline(heading[2]),
      })
      index += 1
      continue
    }

    const list = line.match(LIST_PATTERN)
    if (list) {
      const ordered = Boolean(list[2])
      const items: InlineNode[][] = []

      while (index < lines.length) {
        const item = lines[index].match(LIST_PATTERN)
        if (!item || Boolean(item[2]) !== ordered) break
        items.push(parseInline(item[3]))
        index += 1
      }

      blocks.push({ type: 'list', ordered, items })
      continue
    }

    if (QUOTE_PATTERN.test(line)) {
      const quote: string[] = []
      while (index < lines.length && QUOTE_PATTERN.test(lines[index])) {
        quote.push(lines[index].replace(QUOTE_PATTERN, ''))
        index += 1
      }
      blocks.push({ type: 'quote', children: parseInline(quote.join('\n')) })
      continue
    }

    const paragraph: string[] = []
    while (index < lines.length && lines[index].trim() && !isSpecialLine(lines[index])) {
      paragraph.push(lines[index])
      index += 1
    }

    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) })
    }
  }

  return blocks
}
