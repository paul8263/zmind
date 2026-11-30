import { measureNodeSize } from './measure'
import type {
  BoundaryLayout,
  LayoutNode,
  LayoutResult,
  RelationshipLayout,
  SummaryLayout,
} from './logical'
import { buildRelationshipGeometry } from './relationship-geometry'
import { type RelationshipSide } from './relationship-route'
import type { MindMapSheet } from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'

const BOUNDARY_PADDING = 16
const SUMMARY_GAP = 56

function collectSubtree(layout: LayoutResult, nodeIds: string[]): LayoutNode[] {
  const seen = new Set<string>()
  const nodes: LayoutNode[] = []

  const walk = (node: LayoutNode) => {
    if (seen.has(node.id)) return
    seen.add(node.id)
    nodes.push(node)
    for (const child of node.children) walk(child)
  }

  for (const id of nodeIds) {
    const node = layout.byId.get(id)
    if (node) walk(node)
  }

  return nodes
}

function unionBounds(nodes: LayoutNode[]): { x: number; y: number; width: number; height: number } {
  if (nodes.length === 0) return { x: 0, y: 0, width: 0, height: 0 }

  const minX = Math.min(...nodes.map((node) => node.x))
  const minY = Math.min(...nodes.map((node) => node.y))
  const maxX = Math.max(...nodes.map((node) => node.x + node.width))
  const maxY = Math.max(...nodes.map((node) => node.y + node.height))

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function layoutBoundaries(
  sheet: MindMapSheet,
  layout: LayoutResult,
  theme: MindMapTheme,
): BoundaryLayout[] {
  return sheet.boundaries.flatMap((boundary) => {
    const nodes = collectSubtree(layout, boundary.nodeIds)
    if (nodes.length === 0) return []

    const bounds = unionBounds(nodes)
    return [
      {
        id: boundary.id,
        x: bounds.x - BOUNDARY_PADDING,
        y: bounds.y - BOUNDARY_PADDING,
        width: bounds.width + BOUNDARY_PADDING * 2,
        height: bounds.height + BOUNDARY_PADDING * 2,
        label: boundary.label,
        color: boundary.color ?? theme.branchPalette[0] ?? theme.rootFill,
      },
    ]
  })
}

function layoutSummaries(
  sheet: MindMapSheet,
  layout: LayoutResult,
  theme: MindMapTheme,
): SummaryLayout[] {
  return sheet.summaries.flatMap((summary) => {
    const nodes = collectSubtree(layout, summary.nodeIds)
    if (nodes.length === 0) return []

    const bounds = unionBounds(nodes)
    const measured = measureNodeSize(summary.title, 1)
    const width = measured.width
    const height = measured.height
    const x = bounds.x + bounds.width + SUMMARY_GAP
    const y = bounds.y + (bounds.height - height) / 2
    const startX = bounds.x + bounds.width
    const startY = bounds.y + bounds.height / 2
    const endX = x
    const endY = y + height / 2
    const midX = (startX + endX) / 2

    return [
      {
        id: summary.id,
        x,
        y,
        width,
        height,
        title: summary.title,
        color: summary.color ?? theme.branchPalette[1] ?? theme.rootFill,
        path: `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`,
        bounds: {
          x: startX,
          y: Math.min(startY, endY) - 12,
          width: endX - startX,
          height: Math.abs(endY - startY) + 24,
        },
      },
    ]
  })
}

function preferredSideFor(
  sheet: MindMapSheet,
  layout: LayoutResult,
  from: LayoutNode,
  to: LayoutNode,
): RelationshipSide | undefined {
  switch (sheet.structure) {
    case 'logic-right':
    case 'bracket':
      return 'right'
    case 'logic-left':
      return 'left'
    case 'org-down':
      return 'bottom'
    case 'fishbone':
      return 'top'
    case 'timeline':
      return 'bottom'
    case 'logic-both':
    case 'mind-map': {
      const root = layout.byId.get(sheet.root.id)
      if (!root) return undefined

      const rootX = root.x + root.width / 2
      const fromX = from.x + from.width / 2
      const toX = to.x + to.width / 2
      if (fromX >= rootX && toX >= rootX) return 'right'
      if (fromX <= rootX && toX <= rootX) return 'left'

      const rootY = root.y + root.height / 2
      const fromY = from.y + from.height / 2
      const toY = to.y + to.height / 2
      return (fromY + toY) / 2 >= rootY ? 'bottom' : 'top'
    }
    default:
      return undefined
  }
}

function layoutRelationships(
  sheet: MindMapSheet,
  layout: LayoutResult,
  theme: MindMapTheme,
): RelationshipLayout[] {
  return sheet.relationships.flatMap((relationship) => {
    const from = layout.byId.get(relationship.fromId)
    const to = layout.byId.get(relationship.toId)
    if (!from || !to) return []

    const geometry = buildRelationshipGeometry({
      relationship,
      from: {
        x: from.x,
        y: from.y,
        width: from.width,
        height: from.height,
        hasChildren: from.node.children.length > 0,
      },
      to: {
        x: to.x,
        y: to.y,
        width: to.width,
        height: to.height,
        hasChildren: to.node.children.length > 0,
      },
      preferredSide: preferredSideFor(sheet, layout, from, to),
    })
    const color = relationship.style?.color ?? theme.branchPalette[0] ?? theme.rootFill

    return [
      {
        id: relationship.id,
        path: geometry.path,
        label: relationship.label,
        color,
        width: relationship.style?.width ?? 2,
        dasharray: relationship.style?.dashed ? '6 5' : undefined,
        arrow: relationship.style?.arrow ?? 'target',
        labelX: geometry.labelX,
        labelY: geometry.labelY,
        bounds: geometry.bounds,
        lineType: geometry.lineType,
        startSide: geometry.startSide,
        endSide: geometry.endSide,
        anchorFrom: geometry.anchorFrom,
        anchorTo: geometry.anchorTo,
        controlFrom: geometry.controlFrom,
        controlTo: geometry.controlTo,
        controlRods: geometry.controlRods,
        startTangent: geometry.startTangent,
        endTangent: geometry.endTangent,
      },
    ]
  })
}

export function decorateLayout(
  sheet: MindMapSheet,
  layout: LayoutResult,
  theme: MindMapTheme,
): LayoutResult {
  const boundaries = layoutBoundaries(sheet, layout, theme)
  const summaries = layoutSummaries(sheet, layout, theme)
  const relationships = layoutRelationships(sheet, layout, theme)

  const extraRects = [
    ...boundaries.map((boundary) => ({
      x: boundary.x,
      y: boundary.y,
      width: boundary.width,
      height: boundary.height,
    })),
    ...summaries.map((summary) => ({
      x: summary.x,
      y: summary.y,
      width: summary.width,
      height: summary.height,
    })),
    ...relationships.map((relationship) => relationship.bounds),
  ]

  if (extraRects.length === 0) {
    return { ...layout, boundaries, summaries, relationships }
  }

  const minX = Math.min(layout.bounds.x, ...extraRects.map((rect) => rect.x))
  const minY = Math.min(layout.bounds.y, ...extraRects.map((rect) => rect.y))
  const maxX = Math.max(
    layout.bounds.x + layout.bounds.width,
    ...extraRects.map((rect) => rect.x + rect.width),
  )
  const maxY = Math.max(
    layout.bounds.y + layout.bounds.height,
    ...extraRects.map((rect) => rect.y + rect.height),
  )

  return {
    ...layout,
    boundaries,
    summaries,
    relationships,
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
  }
}
