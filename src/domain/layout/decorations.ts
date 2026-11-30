import { measureNodeSize } from './measure'
import type {
  BoundaryLayout,
  LayoutNode,
  LayoutResult,
  RelationshipLayout,
  SummaryLayout,
} from './logical'
import { routeRelationship, sampleRoutePoints, type RelationshipSide } from './relationship-route'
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

function edgeAnchors(from: LayoutNode, to: LayoutNode) {
  const fromCenter = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
  const dx = toCenter.x - fromCenter.x
  const dy = toCenter.y - fromCenter.y

  if (Math.abs(dx) >= Math.abs(dy)) {
    return {
      start: { x: dx >= 0 ? from.x + from.width : from.x, y: fromCenter.y },
      end: { x: dx >= 0 ? to.x : to.x + to.width, y: toCenter.y },
      normal: { x: 0, y: dx >= 0 ? 1 : -1 },
    }
  }

  return {
    start: { x: fromCenter.x, y: dy >= 0 ? from.y + from.height : from.y },
    end: { x: toCenter.x, y: dy >= 0 ? to.y : to.y + to.height },
    normal: { x: dy >= 0 ? -1 : 1, y: 0 },
  }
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
  summaries: SummaryLayout[],
): RelationshipLayout[] {
  const obstacles = [
    ...layout.nodes.map((node) => ({
      id: node.id,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
    })),
    ...summaries.map((summary) => ({
      id: summary.id,
      x: summary.x,
      y: summary.y,
      width: summary.width,
      height: summary.height,
    })),
  ]

  const connectionSamples = layout.connections.flatMap((connection) => connection.samples)
  const routedSamples: Array<{ x: number; y: number }> = []

  return sheet.relationships.flatMap((relationship) => {
    const from = layout.byId.get(relationship.fromId)
    const to = layout.byId.get(relationship.toId)
    if (!from || !to) return []

    const route = routeRelationship(
      { x: from.x, y: from.y, width: from.width, height: from.height },
      { x: to.x, y: to.y, width: to.width, height: to.height },
      obstacles.filter((obstacle) => obstacle.id !== from.id && obstacle.id !== to.id),
      {
        preferredSide: preferredSideFor(sheet, layout, from, to),
        avoidPoints: [...connectionSamples, ...routedSamples],
        sourceHasChildren: from.node.children.length > 0,
        targetHasChildren: to.node.children.length > 0,
      },
    )
    const color = relationship.style?.color ?? theme.branchPalette[0] ?? theme.rootFill

    if (route) {
      routedSamples.push(...sampleRoutePoints(route.points))
      return [
        {
          id: relationship.id,
          path: route.path,
          label: relationship.label,
          color,
          width: relationship.style?.width ?? 2,
          dasharray: relationship.style?.dashed ? '6 5' : undefined,
          arrow: relationship.style?.arrow ?? 'target',
          labelX: route.labelX,
          labelY: route.labelY,
          bounds: route.bounds,
        },
      ]
    }

    const { start, end, normal } = edgeAnchors(from, to)
    const dx = end.x - start.x
    const dy = end.y - start.y
    const distance = Math.max(1, Math.hypot(dx, dy))
    const bend = Math.min(72, distance * 0.25)
    const control1 = {
      x: start.x + dx * 0.35 + normal.x * bend,
      y: start.y + dy * 0.35 + normal.y * bend,
    }
    const control2 = {
      x: start.x + dx * 0.65 + normal.x * bend,
      y: start.y + dy * 0.65 + normal.y * bend,
    }
    const labelX = (start.x + end.x) / 2 + normal.x * bend * 0.5
    const labelY = (start.y + end.y) / 2 + normal.y * bend * 0.5
    const pad = Math.max(24, bend)

    return [
      {
        id: relationship.id,
        path: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
        label: relationship.label,
        color,
        width: relationship.style?.width ?? 2,
        dasharray: relationship.style?.dashed ? '6 5' : undefined,
        arrow: relationship.style?.arrow ?? 'target',
        labelX,
        labelY,
        bounds: {
          x: Math.min(start.x, end.x, control1.x, control2.x) - pad,
          y: Math.min(start.y, end.y, control1.y, control2.y) - pad,
          width: Math.abs(end.x - start.x) + pad * 2,
          height: Math.abs(end.y - start.y) + pad * 2,
        },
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
  const relationships = layoutRelationships(sheet, layout, theme, summaries)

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
