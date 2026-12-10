import type { ImageRef, Marker, NodeStyle, TextRun, TopicNode } from '@/domain/model/types'
import { MARKER_TEXT_GAP, layoutMarkerRow, type MarkerLayout } from '@/domain/markers/layout'

import { borderMetrics } from './border'
import { getEffectiveFont, type NodeVisualStyle } from './style'

export const INDICATOR_SIZE = 12
export const INDICATOR_GAP = 4
export const IMAGE_MAX_WIDTH = 160
export const IMAGE_MAX_HEIGHT = 120
export const IMAGE_GAP = 6

export interface ImageLayout {
  width: number
  height: number
}

export interface NodeIndicators {
  notes: boolean
  link: boolean
}

export function nodeIndicators(node: Pick<TopicNode, 'notes' | 'hyperlink'>): NodeIndicators {
  return {
    notes: Boolean(node.notes?.trim()),
    link: Boolean(node.hyperlink?.trim()),
  }
}

export function indicatorWidth(indicators: NodeIndicators | null | undefined): number {
  if (!indicators) return 0

  const count = Number(indicators.notes) + Number(indicators.link)
  if (count === 0) return 0

  return count * INDICATOR_SIZE + (count - 1) * INDICATOR_GAP + INDICATOR_GAP
}

export function measureImage(image: ImageRef | undefined): ImageLayout | null {
  const width = image?.width ?? 0
  const height = image?.height ?? 0
  if (width <= 0 || height <= 0) return null

  const scale = Math.min(1, IMAGE_MAX_WIDTH / width, IMAGE_MAX_HEIGHT / height)
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  }
}

let context: CanvasRenderingContext2D | null | undefined
const MAX_TEXT_CACHE_ENTRIES = 50_000
const widthCache = new Map<string, number>()

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (context !== undefined) return context

  if (typeof document === 'undefined') {
    context = null
    return context
  }

  try {
    const canvas = document.createElement('canvas')
    context = canvas.getContext('2d')
  } catch {
    context = null
  }

  return context
}

function measureTextWidth(text: string, font: string): number {
  const key = `${font}\u0000${text}`
  const cached = widthCache.get(key)
  if (cached !== undefined) return cached

  const ctx = getMeasureContext()
  let width: number

  if (ctx) {
    ctx.font = font
    width = ctx.measureText(text).width
  } else {
    const fontSize = Number(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? 14)
    width = text.length * fontSize * 0.6
  }

  if (widthCache.size >= MAX_TEXT_CACHE_ENTRIES) widthCache.clear()
  widthCache.set(key, width)
  return width
}

function runFont(
  base: ReturnType<typeof getEffectiveFont>,
  run: RichTextSpan,
): { font: string; fontSize: number } {
  const fontSize = run.fontSize ?? base.fontSize
  const weight = run.bold ? 700 : base.fontWeight
  const italic = run.italic || base.fontStyle === 'italic' ? 'italic ' : ''
  return {
    fontSize,
    font: `${italic}${weight} ${fontSize}px ${base.fontFamily}`,
  }
}

function richLines(
  title: string,
  runs: readonly TextRun[] | undefined,
  depth: number,
  nodeStyle: NodeStyle | undefined,
  numberLabel: string | undefined,
  maxWidth: number,
): { lines: RichTextLine[]; width: number } {
  const base = getEffectiveFont(depth, nodeStyle)
  const source: TextRun[] = []
  if (numberLabel) source.push({ text: `${numberLabel} ` })
  source.push(...(runs?.length ? runs : [{ text: title }]))

  const lines: RichTextLine[] = []
  let spans: RichTextSpan[] = []
  let text = ''
  let lineWidth = 0
  let lineHeight = Math.round(base.fontSize * 1.45)
  let maxLineWidth = 0

  const pushLine = () => {
    lines.push({ spans, text, height: lineHeight })
    maxLineWidth = Math.max(maxLineWidth, lineWidth)
    spans = []
    text = ''
    lineWidth = 0
    lineHeight = Math.round(base.fontSize * 1.45)
  }

  for (const run of source) {
    const span: RichTextSpan = { ...run, text: '' }
    const { font, fontSize } = runFont(base, span)
    for (const char of Array.from(run.text)) {
      if (char === String.fromCharCode(10)) {
        pushLine()
        continue
      }

      const charWidth = measureTextWidth(char, font)
      if (text && lineWidth + charWidth > maxWidth) pushLine()

      const previous = spans[spans.length - 1]
      const sameStyle =
        previous &&
        previous.bold === span.bold &&
        previous.italic === span.italic &&
        previous.underline === span.underline &&
        previous.strike === span.strike &&
        previous.color === span.color &&
        previous.fontSize === span.fontSize
      if (sameStyle) previous.text += char
      else spans.push({ ...span, text: char })

      text += char
      lineWidth += charWidth
      lineHeight = Math.max(lineHeight, Math.round(fontSize * 1.45))
    }
  }

  if (text || spans.length > 0) pushLine()
  if (lines.length === 0) lines.push({ spans: [], text: '', height: lineHeight })
  return { lines, width: maxLineWidth }
}

export interface RichTextSpan {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: string
  fontSize?: number
}

export interface RichTextLine {
  spans: RichTextSpan[]
  text: string
  height: number
}

export interface MeasuredNodeSize {
  width: number
  height: number
  lines: string[]
  richLines: RichTextLine[]
  visual: NodeVisualStyle
  markerLayout: MarkerLayout | null
  indicators: NodeIndicators
  imageLayout: ImageLayout | null
}

export function measureNodeSize(
  title: string,
  depth: number,
  nodeStyle?: NodeStyle,
  markers?: Marker[],
  indicators?: NodeIndicators,
  image?: ImageRef,
  numberLabel?: string,
  runs?: readonly TextRun[],
): MeasuredNodeSize {
  const { fontSize, fontWeight, visual } = getEffectiveFont(depth, nodeStyle)
  const effectiveVisual: NodeVisualStyle = { ...visual, fontSize, fontWeight }
  const borders = borderMetrics(
    nodeStyle?.shape ?? 'rounded',
    nodeStyle?.borderWidth ?? (depth <= 1 ? 0 : 1.5),
  )
  const contentMaxWidth = visual.maxWidth - visual.paddingX * 2 - borders.horizontal
  const markerLayout = layoutMarkerRow(markers ?? [])
  const markerWidth = markerLayout ? markerLayout.width + MARKER_TEXT_GAP : 0
  const resolvedIndicators: NodeIndicators = indicators ?? { notes: false, link: false }
  const indicatorsWidth = indicatorWidth(resolvedIndicators)
  const imageLayout = measureImage(image)
  const imageSpaceHeight = imageLayout ? imageLayout.height + IMAGE_GAP : 0
  const textMaxWidth = Math.max(40, contentMaxWidth - markerWidth - indicatorsWidth)
  const rich = richLines(title, runs, depth, nodeStyle, numberLabel, textMaxWidth)
  const lines = rich.lines.map((line) => line.text)
  const textWidth = rich.width
  const contentWidth = Math.max(markerWidth + textWidth + indicatorsWidth, imageLayout?.width ?? 0)
  const width = Math.min(
    visual.maxWidth,
    Math.max(visual.minWidth, contentWidth + visual.paddingX * 2 + borders.horizontal),
  )
  const textHeight = Math.max(
    rich.lines.reduce((sum, line) => sum + line.height, 0),
    markerLayout?.height ?? 0,
  )
  const contentHeight = textHeight + imageSpaceHeight
  const height = Math.max(
    contentHeight + visual.paddingY * 2 + borders.vertical,
    fontSize + visual.paddingY * 2 + borders.vertical,
  )

  return {
    width: Math.ceil(width),
    height: Math.ceil(height),
    lines,
    richLines: rich.lines,
    visual: effectiveVisual,
    markerLayout,
    indicators: resolvedIndicators,
    imageLayout,
  }
}

const nodeMeasureCache = new WeakMap<TopicNode, Map<string, MeasuredNodeSize>>()

/**
 * Caches measurements by node object identity. Documents are produced immutably,
 * so unchanged nodes keep their identity across edits and can reuse their size.
 */
export function measureNode(
  node: TopicNode,
  depth: number,
  numberLabel?: string,
): MeasuredNodeSize {
  let byKey = nodeMeasureCache.get(node)
  if (!byKey) {
    byKey = new Map()
    nodeMeasureCache.set(node, byKey)
  }

  const key = `${depth}\u0000${numberLabel ?? ''}`
  const cached = byKey.get(key)
  if (cached) return cached

  const measured = measureNodeSize(
    node.title,
    depth,
    node.style,
    node.markers,
    nodeIndicators(node),
    node.image,
    numberLabel,
    node.titleRuns,
  )
  byKey.set(key, measured)
  return measured
}
