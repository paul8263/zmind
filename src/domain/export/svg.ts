import { layoutDocument } from '@/domain/layout/logical'
import type { LayoutResult, Rect } from '@/domain/layout/logical'
import { borderMetrics } from '@/domain/layout/border'
import {
  IMAGE_GAP,
  INDICATOR_GAP,
  INDICATOR_SIZE,
  indicatorWidth,
  measureNode,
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
  resolveImage?: (src: string) => string
  background?: 'theme' | 'transparent'
  layout?: LayoutResult
  scope?: {
    nodeIds: ReadonlySet<string>
    bounds: Rect
  }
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

function markerAngle(tangent: { x: number; y: number }, reverse: boolean): number {
  const x = reverse ? -tangent.x : tangent.x
  const y = reverse ? -tangent.y : tangent.y
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI) * 100) / 100
}

function renderIndicatorSvg(kind: 'notes' | 'link', x: number, y: number, color: string): string {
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
  const layout = options.layout ?? layoutDocument(doc, theme)
  const scopeIds = options.scope?.nodeIds ?? null
  const bounds = options.scope?.bounds ?? layout.bounds
  const layoutNodes = scopeIds ? layout.nodes.filter((node) => scopeIds.has(node.id)) : layout.nodes
  const layoutConnections = scopeIds
    ? layout.connections.filter(
        (connection) => scopeIds.has(connection.parentId) && scopeIds.has(connection.childId),
      )
    : layout.connections
  const layoutRelationships = scopeIds
    ? layout.relationships.filter((relationship) => {
        const source = doc.relationships.find((item) => item.id === relationship.id)
        return Boolean(source && scopeIds.has(source.fromId) && scopeIds.has(source.toId))
      })
    : layout.relationships
  const layoutBoundaries = scopeIds
    ? layout.boundaries.filter((boundary) => {
        const source = doc.boundaries.find((item) => item.id === boundary.id)
        return Boolean(source && source.nodeIds.every((id) => scopeIds.has(id)))
      })
    : layout.boundaries
  const layoutSummaries = scopeIds
    ? layout.summaries.filter((summary) => {
        const source = doc.summaries.find((item) => item.id === summary.id)
        return Boolean(source && source.nodeIds.every((id) => scopeIds.has(id)))
      })
    : layout.summaries
  const layoutGuides = scopeIds
    ? layout.guides.filter((guide) => {
        const minX = Math.min(guide.x1, guide.x2)
        const maxX = Math.max(guide.x1, guide.x2)
        const minY = Math.min(guide.y1, guide.y2)
        const maxY = Math.max(guide.y1, guide.y2)
        return (
          minX <= bounds.x + bounds.width &&
          maxX >= bounds.x &&
          minY <= bounds.y + bounds.height &&
          maxY >= bounds.y
        )
      })
    : layout.guides
  const width = Math.max(1, Math.ceil(bounds.width + padding * 2))
  const height = Math.max(1, Math.ceil(bounds.height + padding * 2))

  const connections = layoutConnections
    .map((connection) => {
      const dash = connection.dasharray
        ? ` stroke-dasharray="${escapeXml(connection.dasharray)}"`
        : ''
      return `<path d="${escapeXml(connection.path)}" fill="none" stroke="${escapeXml(connection.color)}" stroke-width="${number(connection.width)}"${dash} stroke-linecap="round"/>`
    })
    .join('')

  const nodes = layoutNodes
    .map((node) => {
      const style = resolveNodeStyle(node.depth, node.branchColor, node.node.style, theme)
      const borders = borderMetrics(style.shape, style.borderWidth)
      const title = node.node.title || untitledTitle
      const measured =
        title === node.node.title
          ? measureNode(node.node, node.depth, node.numberLabel)
          : measureNodeSize(
              title,
              node.depth,
              node.node.style,
              node.node.markers,
              node.indicators,
              node.node.image,
              node.numberLabel,
            )
      const richLines = measured.richLines
      const lineHeight = Math.round(style.fontSize * style.lineHeight)
      const contentX = node.x + borders.full + style.paddingX
      const contentWidth = node.width - style.paddingX * 2 - borders.horizontal
      const markerLayout = node.markerLayout
      const markerWidth = markerLayout?.width ?? 0
      const markerGap = markerLayout ? MARKER_TEXT_GAP : 0
      const indicatorSpace = indicatorWidth(node.indicators)
      const textStartX = contentX + markerWidth + markerGap
      const textWidth = contentWidth - markerWidth - markerGap - indicatorSpace
      const imageSpaceHeight = node.imageLayout ? node.imageLayout.height + IMAGE_GAP : 0
      const textHeight = richLines.reduce((sum, line) => sum + line.height, 0)
      const textBlockHeight = Math.max(textHeight, markerLayout?.height ?? 0)
      const contentHeight = textBlockHeight + imageSpaceHeight
      const contentBoxHeight = node.height - borders.full * 2 - borders.bottom
      const contentTop = node.y + borders.full + (contentBoxHeight - contentHeight) / 2
      const imageTop = contentTop
      const textTop = contentTop + imageSpaceHeight + (textBlockHeight - textHeight) / 2
      const firstLineHeight = richLines[0]?.height ?? lineHeight
      const startY = textTop + firstLineHeight / 2
      const markerTop = textTop + Math.max(0, (firstLineHeight - MARKER_SIZE) / 2)
      const imageSrc = node.node.image?.src
        ? (options.resolveImage?.(node.node.image.src) ?? node.node.image.src)
        : ''
      const image =
        node.imageLayout && imageSrc
          ? `<image data-node-image="true" x="${number(contentX + (contentWidth - node.imageLayout.width) / 2)}" y="${number(imageTop)}" width="${number(node.imageLayout.width)}" height="${number(node.imageLayout.height)}" href="${escapeXml(imageSrc)}" preserveAspectRatio="xMidYMid meet"/>`
          : ''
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

      const baseDecoration =
        [style.underline ? 'underline' : '', style.strike ? 'line-through' : '']
          .filter(Boolean)
          .join(' ') || 'none'
      let lineOffset = 0
      const text = richLines
        .map((line) => {
          const y = startY + lineOffset
          lineOffset += line.height
          const spans =
            line.spans.length > 0
              ? line.spans
                  .map((span) => {
                    const decoration =
                      [
                        span.underline || style.underline ? 'underline' : '',
                        span.strike || style.strike ? 'line-through' : '',
                      ]
                        .filter(Boolean)
                        .join(' ') || baseDecoration
                    return `<tspan font-weight="${span.bold ? 700 : style.fontWeight}" font-style="${span.italic ? 'italic' : style.fontStyle}" font-size="${number(span.fontSize ?? style.fontSize)}" fill="${escapeXml(span.color ?? style.textColor)}" text-decoration="${escapeXml(decoration)}">${escapeXml(span.text)}</tspan>`
                  })
                  .join('')
              : '&#160;'
          return `<text x="${number(textX)}" y="${number(y)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXml(FONT_FAMILY)}" font-size="${number(style.fontSize)}" font-weight="${style.fontWeight}" font-style="${style.fontStyle}" fill="${escapeXml(style.textColor)}" text-decoration="${escapeXml(baseDecoration)}" xml:space="preserve">${spans}</text>`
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

      return `<g data-node-id="${escapeXml(node.id)}">${shape}${image}${text}${markers}${indicators}${linkIndicator}</g>`
    })
    .join('')

  const boundaries = layoutBoundaries
    .map(
      (boundary) =>
        `<g data-boundary-id="${escapeXml(boundary.id)}"><rect x="${number(boundary.x)}" y="${number(boundary.y)}" width="${number(boundary.width)}" height="${number(boundary.height)}" rx="10" fill="${escapeXml(boundary.color)}" fill-opacity="0.06" stroke="${escapeXml(boundary.color)}" stroke-width="1.5" stroke-dasharray="6 4"/>${
          boundary.label
            ? `<text x="${number(boundary.x + 10)}" y="${number(boundary.y + 16)}" fill="${escapeXml(boundary.color)}" font-family="${escapeXml(FONT_FAMILY)}" font-size="11" font-weight="600">${escapeXml(boundary.label)}</text>`
            : ''
        }</g>`,
    )
    .join('')

  const guides = layoutGuides
    .map((guide) => {
      const dash = guide.dasharray ? ` stroke-dasharray="${escapeXml(guide.dasharray)}"` : ''
      return `<line x1="${number(guide.x1)}" y1="${number(guide.y1)}" x2="${number(guide.x2)}" y2="${number(guide.y2)}" stroke="${escapeXml(guide.color)}" stroke-width="${number(guide.width)}"${dash} stroke-linecap="round"/>`
    })
    .join('')

  const relationshipMarkers = layoutRelationships
    .map((relationship) => {
      const id = escapeXml(relationship.id)
      const color = escapeXml(relationship.color)
      return `<marker id="zmind-arrow-end-${id}" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="${markerAngle(relationship.endTangent, false)}" markerUnits="userSpaceOnUse" overflow="visible"><path d="M 0 0 L 7 3.5 L 0 7 z" fill="${color}"/></marker><marker id="zmind-arrow-start-${id}" markerWidth="9" markerHeight="9" refX="7" refY="3.5" orient="${markerAngle(relationship.startTangent, true)}" markerUnits="userSpaceOnUse" overflow="visible"><path d="M 0 0 L 7 3.5 L 0 7 z" fill="${color}"/></marker>`
    })
    .join('')

  const relationships = layoutRelationships
    .map((relationship) => {
      const end = `zmind-arrow-end-${escapeXml(relationship.id)}`
      const start = `zmind-arrow-start-${escapeXml(relationship.id)}`
      const endMarker =
        relationship.arrow === 'target' || relationship.arrow === 'both'
          ? ` marker-end="url(#${end})"`
          : ''
      const startMarker = relationship.arrow === 'both' ? ` marker-start="url(#${start})"` : ''
      const dash = relationship.dasharray
        ? ` stroke-dasharray="${escapeXml(relationship.dasharray)}"`
        : ''
      const label = relationship.label
        ? `<text x="${number(relationship.labelX)}" y="${number(relationship.labelY)}" fill="${escapeXml(relationship.color)}" font-family="${escapeXml(FONT_FAMILY)}" font-size="11" text-anchor="middle" dominant-baseline="central" paint-order="stroke" stroke="${escapeXml(theme.canvasBg)}" stroke-width="4">${escapeXml(relationship.label)}</text>`
        : ''
      return `<g data-relationship-id="${escapeXml(relationship.id)}"><path d="${escapeXml(relationship.path)}" fill="none" stroke="${escapeXml(relationship.color)}" stroke-width="${number(relationship.width)}"${dash}${endMarker}${startMarker} stroke-linecap="round" stroke-linejoin="round"/>${label}</g>`
    })
    .join('')

  const summaries = layoutSummaries
    .map((summary) => {
      const text = escapeXml(summary.title)
      return `<g data-summary-id="${escapeXml(summary.id)}"><path d="${escapeXml(summary.path)}" fill="none" stroke="${escapeXml(summary.color)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="${number(summary.x)}" y="${number(summary.y)}" width="${number(summary.width)}" height="${number(summary.height)}" rx="8" fill="${escapeXml(theme.nodeFill)}" stroke="${escapeXml(summary.color)}" stroke-width="2"/><text x="${number(summary.x + summary.width / 2)}" y="${number(summary.y + summary.height / 2)}" fill="${escapeXml(theme.nodeText)}" font-family="${escapeXml(FONT_FAMILY)}" font-size="13" text-anchor="middle" dominant-baseline="central">${text}</text></g>`
    })
    .join('')

  const background =
    options.background === 'transparent'
      ? ''
      : `<rect width="100%" height="100%" fill="${escapeXml(theme.canvasBg)}"/>`

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><defs>${relationshipMarkers}</defs>${background}<g transform="translate(${number(padding - bounds.x)} ${number(padding - bounds.y)})">${boundaries}${guides}${connections}${summaries}${nodes}${relationships}</g></svg>`

  return { svg, width, height }
}
