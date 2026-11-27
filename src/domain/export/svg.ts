import { layoutDocument } from '@/domain/layout/logical'
import { borderMetrics } from '@/domain/layout/border'
import {
  INDICATOR_GAP,
  INDICATOR_SIZE,
  indicatorWidth,
  measureNodeSize,
} from '@/domain/layout/measure'
import { FONT_FAMILY, resolveNodeStyle } from '@/domain/layout/style'
import { MARKER_SIZE, MARKER_TEXT_GAP } from '@/domain/markers/layout'
import { renderMarkerSvg } from '@/domain/markers/render'
import type { MindMapSheet } from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'

export interface SvgExportOptions {
  padding?: number
  untitledTitle?: string
}

export interface RenderedSvg {
  svg: string
  width: number
  height: number
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function number(value: number): string {
  return String(Math.round(value * 100) / 100)
}

function renderIndicatorSvg(
  kind: 'notes' | 'link',
  x: number,
  y: number,
  color: string,
): string {
  const stroke = escapeXml(color)
  const transform = `translate(${number(x)} ${number(y)})`

  if (kind === 'notes') {
    return `<g data-indicator="notes" transform="${transform}" fill="none" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"><path d="M1 1h7l3 3v7H1z"/><path d="M8 1v3h3"/></g>`
  }

  return `<g data-indicator="link" transform="${transform}" fill="none" stroke="${stroke}" stroke-width="1.1" stroke-linecap="round"><path d="M4.5 7.5 7.5 4.5"/><path d="M5.5 2.5 7 1a2.1 2.1 0 0 1 3 3L8.5 5.5"/><path d="M6.5 9.5 5 11a2.1 2.1 0 0 1-3-3l1.5-1.5"/></g>`
}

export function renderDocumentSvg(
  doc: MindMapSheet,
  theme: MindMapTheme,
  options: SvgExportOptions = {},
): RenderedSvg {
  const padding = options.padding ?? 48
  const untitledTitle = options.untitledTitle ?? 'Untitled'
  const layout = layoutDocument(doc, theme)
  const width = Math.max(1, Math.ceil(layout.bounds.width + padding * 2))
  const height = Math.max(1, Math.ceil(layout.bounds.height + padding * 2))

  const connections = layout.connections
    .map((connection) => {
      const dash = connection.dasharray
        ? ` stroke-dasharray="${escapeXml(connection.dasharray)}"`
        : ''
      return `<path d="${escapeXml(connection.path)}" fill="none" stroke="${escapeXml(connection.color)}" stroke-width="${number(connection.width)}"${dash} stroke-linecap="round"/>`
    })
    .join('')

  const nodes = layout.nodes
    .map((node) => {
      const style = resolveNodeStyle(node.depth, node.branchColor, node.node.style, theme)
      const borders = borderMetrics(style.shape, style.borderWidth)
      const title = node.node.title || untitledTitle
      const lines = measureNodeSize(
        title,
        node.depth,
        node.node.style,
        node.node.markers,
        node.indicators,
      ).lines
      const lineHeight = Math.round(style.fontSize * style.lineHeight)
      const contentX = node.x + borders.full + style.paddingX
      const contentWidth = node.width - style.paddingX * 2 - borders.horizontal
      const markerLayout = node.markerLayout
      const markerWidth = markerLayout?.width ?? 0
      const markerGap = markerLayout ? MARKER_TEXT_GAP : 0
      const indicatorSpace = indicatorWidth(node.indicators)
      const textStartX = contentX + markerWidth + markerGap
      const textWidth = contentWidth - markerWidth - markerGap - indicatorSpace
      const textHeight = lines.length * lineHeight
      const contentHeight = Math.max(textHeight, markerLayout?.height ?? 0)
      const contentBoxHeight = node.height - borders.full * 2 - borders.bottom
      const contentTop = node.y + borders.full + (contentBoxHeight - contentHeight) / 2
      const textTop = contentTop + (contentHeight - textHeight) / 2
      const startY = textTop + lineHeight / 2
      const markerTop = textTop + Math.max(0, (lineHeight - MARKER_SIZE) / 2)
      const hasBorder =
        style.borderWidth > 0 &&
        (style.shape === 'rounded' || style.shape === 'rect' || style.shape === 'ellipse')
      const stroke = hasBorder
        ? ` stroke="${escapeXml(style.borderColor)}" stroke-width="${number(style.borderWidth)}"`
        : ''
      const fill = style.fill === 'transparent' ? 'none' : escapeXml(style.fill)
      let shape = ''

      if (style.shape === 'rounded' || style.shape === 'rect') {
        const radius =
          style.shape === 'rounded' && typeof style.borderRadius === 'number'
            ? style.borderRadius
            : 0
        shape = `<rect x="${number(node.x)}" y="${number(node.y)}" width="${number(node.width)}" height="${number(node.height)}" rx="${number(radius)}" fill="${fill}"${stroke}/>`
      } else if (style.shape === 'ellipse') {
        shape = `<ellipse cx="${number(node.x + node.width / 2)}" cy="${number(node.y + node.height / 2)}" rx="${number(node.width / 2)}" ry="${number(node.height / 2)}" fill="${fill}"${stroke}/>`
      } else if (style.shape === 'underline') {
        shape = `<line x1="${number(node.x)}" y1="${number(node.y + node.height)}" x2="${number(node.x + node.width)}" y2="${number(node.y + node.height)}" stroke="${escapeXml(style.borderColor)}" stroke-width="${number(Math.max(style.borderWidth, 2))}" stroke-linecap="round"/>`
      }

      const anchor =
        style.textAlign === 'left' ? 'start' : style.textAlign === 'right' ? 'end' : 'middle'
      const textX =
        style.textAlign === 'left'
          ? textStartX
          : style.textAlign === 'right'
            ? textStartX + textWidth
            : textStartX + textWidth / 2

      const text = lines
        .map((line, index) => {
          const value = line ? escapeXml(line) : '&#160;'
          return `<text x="${number(textX)}" y="${number(startY + index * lineHeight)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXml(FONT_FAMILY)}" font-size="${number(style.fontSize)}" font-weight="${style.fontWeight}" font-style="${style.fontStyle}" fill="${escapeXml(style.textColor)}" xml:space="preserve">${value}</text>`
        })
        .join('')

      const markers = markerLayout
        ? markerLayout.rows[0]
            .map((item) => renderMarkerSvg(item.marker, contentX + item.x, markerTop, MARKER_SIZE))
            .join('')
        : ''

      let indicatorX = contentX + contentWidth - indicatorSpace + INDICATOR_GAP
      const indicatorY = node.y + node.height / 2 - INDICATOR_SIZE / 2
      const indicators = node.indicators.notes
        ? renderIndicatorSvg('notes', indicatorX, indicatorY, style.textColor)
        : ''
      if (node.indicators.notes) indicatorX += INDICATOR_SIZE + INDICATOR_GAP
      const linkIndicator = node.indicators.link
        ? renderIndicatorSvg('link', indicatorX, indicatorY, style.textColor)
        : ''

      return `<g data-node-id="${escapeXml(node.id)}">${shape}${text}${markers}${indicators}${linkIndicator}</g>`
    })
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><rect width="100%" height="100%" fill="${escapeXml(theme.canvasBg)}"/><g transform="translate(${number(padding - layout.bounds.x)} ${number(padding - layout.bounds.y)})">${connections}${nodes}</g></svg>`

  return { svg, width, height }
}
