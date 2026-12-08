import type { ImageRef, Marker, NodeStyle, TopicNode } from '@/domain/model/types'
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

function wrapText(text: string, maxWidth: number, font: string): string[] {
  const lines: string[] = []

  for (const rawLine of text.split('\n')) {
    if (rawLine === '') {
      lines.push('')
      continue
    }

    let current = ''
    for (const char of Array.from(rawLine)) {
      const next = current + char
      if (current && measureTextWidth(next, font) > maxWidth) {
        lines.push(current)
        current = char
      } else {
        current = next
      }
    }

    if (current) lines.push(current)
  }

  return lines.length > 0 ? lines : ['']
}

export interface MeasuredNodeSize {
  width: number
  height: number
  lines: string[]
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
): MeasuredNodeSize {
  const { fontSize, fontWeight, font, visual } = getEffectiveFont(depth, nodeStyle)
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
  const displayTitle = numberLabel ? `${numberLabel} ${title}` : title
  const lines = wrapText(displayTitle, textMaxWidth, font)
  const textWidth = lines.reduce((max, line) => Math.max(max, measureTextWidth(line, font)), 0)
  const contentWidth = Math.max(markerWidth + textWidth + indicatorsWidth, imageLayout?.width ?? 0)
  const width = Math.min(
    visual.maxWidth,
    Math.max(visual.minWidth, contentWidth + visual.paddingX * 2 + borders.horizontal),
  )
  const lineHeight = Math.round(fontSize * 1.45)
  const textHeight = Math.max(lines.length * lineHeight, markerLayout?.height ?? 0)
  const contentHeight = textHeight + imageSpaceHeight
  const height = Math.max(
    contentHeight + visual.paddingY * 2 + borders.vertical,
    fontSize + visual.paddingY * 2 + borders.vertical,
  )

  return {
    width: Math.ceil(width),
    height: Math.ceil(height),
    lines,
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
  )
  byKey.set(key, measured)
  return measured
}
