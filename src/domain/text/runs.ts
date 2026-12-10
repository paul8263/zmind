import type { TextRun } from '@/domain/model/types'

export interface RunFormat {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  fontSize?: number
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

export function normalizeColor(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (HEX_COLOR.test(trimmed)) {
    if (trimmed.length === 4) {
      const [r, g, b] = trimmed.slice(1)
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
    }
    return trimmed.toLowerCase()
  }

  const rgb = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,[^)]*)?\)$/i,
  )
  if (!rgb) return undefined

  const channels = rgb.slice(1, 4).map((channel) => {
    const value = Number(channel)
    return Math.max(0, Math.min(255, value))
  })
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

export function normalizeFontSize(value: number | null | undefined): number | undefined {
  if (!value || !Number.isFinite(value)) return undefined
  return Math.min(96, Math.max(8, Math.round(value)))
}

function sameFormat(left: TextRun, right: TextRun): boolean {
  return (
    left.bold === right.bold &&
    left.italic === right.italic &&
    left.underline === right.underline &&
    left.strike === right.strike &&
    left.color === right.color &&
    left.fontSize === right.fontSize
  )
}

export function mergeRuns(runs: readonly TextRun[]): TextRun[] {
  const merged: TextRun[] = []

  for (const run of runs) {
    if (!run.text) continue
    const color = normalizeColor(run.color)
    const fontSize = normalizeFontSize(run.fontSize)
    const next: TextRun = { text: run.text }
    if (run.bold) next.bold = true
    if (run.italic) next.italic = true
    if (run.underline) next.underline = true
    if (run.strike) next.strike = true
    if (color) next.color = color
    if (fontSize) next.fontSize = fontSize

    const last = merged[merged.length - 1]
    if (last && sameFormat(last, next)) last.text += next.text
    else merged.push(next)
  }

  return merged
}

export function hasRunFormatting(runs: readonly TextRun[]): boolean {
  return runs.some(
    (run) => run.bold || run.italic || run.underline || run.strike || run.color || run.fontSize,
  )
}

export function normalizeTitleRuns(
  title: string,
  runs: readonly TextRun[] | undefined,
): TextRun[] | undefined {
  if (!runs?.length) return undefined

  const merged = mergeRuns(runs)
  if (merged.map((run) => run.text).join('') !== title) return undefined
  if (!hasRunFormatting(merged)) return undefined
  return merged
}

export function runsText(runs: readonly TextRun[]): string {
  return runs.map((run) => run.text).join('')
}

export function clearRunFormatting(
  runs: readonly TextRun[] | undefined,
  keys: readonly (keyof RunFormat)[],
): TextRun[] | undefined {
  if (!runs?.length) return undefined

  const cleared = runs.map((run) => {
    const next: TextRun = { text: run.text }
    for (const key of ['bold', 'italic', 'underline', 'strike', 'color', 'fontSize'] as const) {
      if (keys.includes(key)) continue
      const value = run[key]
      if (value !== undefined) (next as unknown as Record<string, unknown>)[key] = value
    }
    return next
  })

  const merged = mergeRuns(cleared)
  return hasRunFormatting(merged) ? merged : undefined
}

export function runFormat(run: TextRun): RunFormat {
  return {
    bold: run.bold,
    italic: run.italic,
    underline: run.underline,
    strike: run.strike,
    color: run.color,
    fontSize: run.fontSize,
  }
}

export interface TitleSegment extends TextRun {
  match: boolean
}

export function titleSegments(
  title: string,
  runs: readonly TextRun[] | undefined,
  ranges: readonly { start: number; end: number }[] = [],
): TitleSegment[] {
  const source = runs?.length ? runs : [{ text: title }]
  const segments: TitleSegment[] = []
  let offset = 0

  const push = (run: TextRun, text: string, match: boolean) => {
    if (!text) return
    const previous = segments[segments.length - 1]
    if (
      previous &&
      previous.match === match &&
      previous.bold === run.bold &&
      previous.italic === run.italic &&
      previous.underline === run.underline &&
      previous.strike === run.strike &&
      previous.color === run.color &&
      previous.fontSize === run.fontSize
    ) {
      previous.text += text
      return
    }

    segments.push({ ...run, text, match })
  }

  for (const run of source) {
    let cursor = 0
    for (const range of ranges) {
      const start = Math.max(range.start, offset)
      const end = Math.min(range.end, offset + run.text.length)
      if (end <= start) continue

      const localStart = start - offset
      const localEnd = end - offset
      if (localStart > cursor) push(run, run.text.slice(cursor, localStart), false)
      push(run, run.text.slice(localStart, localEnd), true)
      cursor = localEnd
    }

    if (cursor < run.text.length) push(run, run.text.slice(cursor), false)
    offset += run.text.length
  }

  return segments
}
