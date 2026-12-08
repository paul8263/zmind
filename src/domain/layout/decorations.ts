import type {
  BoundaryLayout,
  LayoutNode,
  LayoutResult,
  RelationshipLayout,
  SummaryLayout,
} from './logical'
import { buildRelationshipGeometry } from './relationship-geometry'
import { type RelationshipSide } from './relationship-route'
import { layoutSummary } from './summary-layout'
import type { MindMapSheet, Relationship } from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'

const BOUNDARY_PADDING = 16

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

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }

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
  const root = layout.byId.get(sheet.root.id)

  return sheet.summaries.flatMap((summary) => {
    const nodes = collectSubtree(layout, summary.nodeIds)
    if (nodes.length === 0) return []

    return [layoutSummary(summary, nodes, sheet.structure, theme, root)]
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

export function layoutRelationship(
  sheet: MindMapSheet,
  layout: LayoutResult,
  relationship: Relationship,
  theme: MindMapTheme,
): RelationshipLayout | null {
  const from = layout.byId.get(relationship.fromId)
  const to = layout.byId.get(relationship.toId)
  if (!from || !to) return null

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

  return {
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
  }
}

function layoutRelationships(
  sheet: MindMapSheet,
  layout: LayoutResult,
  theme: MindMapTheme,
): RelationshipLayout[] {
  return sheet.relationships.flatMap((relationship) => {
    const result = layoutRelationship(sheet, layout, relationship, theme)
    return result ? [result] : []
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

  if (boundaries.length === 0 && summaries.length === 0 && relationships.length === 0) {
    return { ...layout, boundaries, summaries, relationships }
  }

  let minX = layout.bounds.x
  let minY = layout.bounds.y
  let maxX = layout.bounds.x + layout.bounds.width
  let maxY = layout.bounds.y + layout.bounds.height

  const include = (x: number, y: number, width: number, height: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + width)
    maxY = Math.max(maxY, y + height)
  }

  for (const boundary of boundaries) {
    include(boundary.x, boundary.y, boundary.width, boundary.height)
  }
  for (const summary of summaries) {
    include(summary.x, summary.y, summary.width, summary.height)
  }
  for (const relationship of relationships) {
    include(
      relationship.bounds.x,
      relationship.bounds.y,
      relationship.bounds.width,
      relationship.bounds.height,
    )
  }

  return {
    ...layout,
    boundaries,
    summaries,
    relationships,
    bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
  }
}
