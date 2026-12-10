import type { JSONContent } from '@tiptap/core'

import type { TextRun } from '@/domain/model/types'
import { normalizeTitleRuns, runsText } from './runs'

function marksFor(run: TextRun): JSONContent['marks'] {
  const marks: NonNullable<JSONContent['marks']> = []
  if (run.bold) marks.push({ type: 'bold' })
  if (run.italic) marks.push({ type: 'italic' })
  if (run.underline) marks.push({ type: 'underline' })
  if (run.strike) marks.push({ type: 'strike' })

  const attrs: Record<string, unknown> = {}
  if (run.color) attrs.color = run.color
  if (run.fontSize) attrs.fontSize = `${run.fontSize}px`
  if (Object.keys(attrs).length > 0) marks.push({ type: 'textStyle', attrs })
  return marks
}

export function runsToEditorContent(
  title: string,
  runs: readonly TextRun[] | undefined,
): JSONContent {
  const source = runs?.length ? runs : [{ text: title }]
  const content: JSONContent[] = []

  for (const run of source) {
    const parts = run.text.split('\n')
    parts.forEach((part, index) => {
      if (index > 0) content.push({ type: 'hardBreak' })
      if (!part) return
      const marks = marksFor(run)
      content.push({
        type: 'text',
        text: part,
        ...(marks && marks.length > 0 ? { marks } : {}),
      })
    })
  }

  return { type: 'doc', content: [{ type: 'paragraph', content }] }
}

function runFromNode(node: JSONContent): TextRun | null {
  if (node.type === 'hardBreak') return { text: '\n' }
  if (node.type !== 'text' || typeof node.text !== 'string' || !node.text) return null

  const run: TextRun = { text: node.text }
  const textStyle = node.marks?.find((mark) => mark.type === 'textStyle')
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') run.bold = true
    else if (mark.type === 'italic') run.italic = true
    else if (mark.type === 'underline') run.underline = true
    else if (mark.type === 'strike') run.strike = true
  }

  if (typeof textStyle?.attrs?.color === 'string') run.color = textStyle.attrs.color
  const size = Number.parseFloat(String(textStyle?.attrs?.fontSize ?? ''))
  if (Number.isFinite(size) && size > 0) run.fontSize = size
  return run
}

export function editorContentToTitle(content: JSONContent): {
  title: string
  runs: TextRun[] | undefined
} {
  const runs: TextRun[] = []

  const blocks = content.content ?? []
  blocks.forEach((block, blockIndex) => {
    if (blockIndex > 0) runs.push({ text: '\n' })
    for (const node of block.content ?? []) {
      const run = runFromNode(node)
      if (run) runs.push(run)
    }
  })

  const title = runsText(runs)
  return { title, runs: normalizeTitleRuns(title, runs) }
}
