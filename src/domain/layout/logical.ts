import type { MindMapSheet, RelationshipLineType, Structure, TopicNode } from '@/domain/model/types'
import { buildNumbering } from '@/domain/model/numbering'
import type { MarkerLayout } from '@/domain/markers/layout'
import { CLASSIC_THEME, type MindMapTheme } from '@/domain/theme'

import { measureNodeSize, nodeIndicators, type ImageLayout, type NodeIndicators } from './measure'
import type { NodeVisualStyle } from './style'
import type { RelationshipSide, RoutePoint } from './relationship-route'
import { buildSummaryLayoutPlan, type SummaryLayoutPlan } from './summary-layout'
import { decorateLayout } from './decorations'

export const H_GAP = 64
export const V_GAP = 18
export const ORG_V_GAP = 56
export const ORG_H_GAP = 32

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutNode {
  id: string
  node: TopicNode
  x: number
  y: number
  width: number
  height: number
  depth: number
  parentId: string | null
  children: LayoutNode[]
  branchColor: string
  visual: NodeVisualStyle
  markerLayout: MarkerLayout | null
  indicators: NodeIndicators
  imageLayout: ImageLayout | null
  numberLabel?: string
}

export interface Connection {
  id: string
  parentId: string
  childId: string
  path: string
  samples: Array<{ x: number; y: number }>
  color: string
  width: number
  dasharray?: string
  kind?: 'curve' | 'straight' | 'bracket'
  bounds: Rect
}

export interface GuideLine {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  width: number
  dasharray?: string
}

export interface BoundaryLayout {
  id: string
  x: number
  y: number
  width: number
  height: number
  label?: string
  color: string
}

export interface SummaryLayout {
  id: string
  x: number
  y: number
  width: number
  height: number
  title: string
  color: string
  path: string
  side: 'left' | 'right' | 'top' | 'bottom'
  bounds: Rect
}

export interface RelationshipLayout {
  id: string
  path: string
  label?: string
  color: string
  width: number
  dasharray?: string
  arrow: 'target' | 'both' | 'none'
  labelX: number
  labelY: number
  bounds: Rect
  lineType: RelationshipLineType
  startSide: RelationshipSide
  endSide: RelationshipSide
  anchorFrom: RoutePoint
  anchorTo: RoutePoint
  controlFrom: RoutePoint | null
  controlTo: RoutePoint | null
  controlRods: Array<[RoutePoint, RoutePoint]>
  startTangent: RoutePoint
  endTangent: RoutePoint
}

export interface LayoutResult {
  nodes: LayoutNode[]
  connections: Connection[]
  guides: GuideLine[]
  boundaries: BoundaryLayout[]
  summaries: SummaryLayout[]
  relationships: RelationshipLayout[]
  byId: Map<string, LayoutNode>
  bounds: Rect
}

export type Orientation = 'horizontal' | 'vertical'
export type HorizontalDirection = 'right' | 'left'

export interface MeasuredNode {
  node: TopicNode
  width: number
  height: number
  subtreeWidth: number
  subtreeHeight: number
  visual: NodeVisualStyle
  children: MeasuredNode[]
  markerLayout: MarkerLayout | null
  indicators: NodeIndicators
  imageLayout: ImageLayout | null
  numberLabel?: string
}

export function childrenBlockHeight(children: MeasuredNode[]): number {
  return (
    children.reduce((sum, child) => sum + child.subtreeHeight, 0) +
    Math.max(0, children.length - 1) * V_GAP
  )
}

export function childrenBlockWidth(children: MeasuredNode[]): number {
  return (
    children.reduce((sum, child) => sum + child.subtreeWidth, 0) +
    Math.max(0, children.length - 1) * ORG_H_GAP
  )
}

export function measureSubtree(
  node: TopicNode,
  depth: number,
  orientation: Orientation,
  childOrder?: SummaryLayoutPlan['childOrder'],
  numbering?: ReadonlyMap<string, string>,
): MeasuredNode {
  const indicators = nodeIndicators(node)
  const numberLabel = numbering?.get(node.id)
  const size = measureNodeSize(
    node.title,
    depth,
    node.style,
    node.markers,
    indicators,
    node.image,
    numberLabel,
  )
  const orderedChildren = childOrder?.get(node.id) ?? node.children
  const children = node.collapsed
    ? []
    : orderedChildren.map((child) =>
        measureSubtree(child, depth + 1, orientation, childOrder, numbering),
      )

  if (orientation === 'vertical') {
    const blockWidth = childrenBlockWidth(children)
    const maxChildHeight = children.length
      ? Math.max(...children.map((child) => child.subtreeHeight))
      : 0

    return {
      node,
      width: size.width,
      height: size.height,
      visual: size.visual,
      markerLayout: size.markerLayout,
      indicators: size.indicators,
      imageLayout: size.imageLayout,
      numberLabel,
      subtreeWidth: Math.max(size.width, blockWidth),
      subtreeHeight: size.height + (children.length ? ORG_V_GAP + maxChildHeight : 0),
      children,
    }
  }

  const blockHeight = childrenBlockHeight(children)
  const maxChildWidth = children.length
    ? Math.max(...children.map((child) => child.subtreeWidth))
    : 0

  return {
    node,
    width: size.width,
    height: size.height,
    visual: size.visual,
    markerLayout: size.markerLayout,
    indicators: size.indicators,
    imageLayout: size.imageLayout,
    numberLabel,
    subtreeWidth: size.width + (children.length ? H_GAP + maxChildWidth : 0),
    subtreeHeight: Math.max(size.height, blockHeight),
    children,
  }
}

export function createLayoutNode(
  measured: MeasuredNode,
  x: number,
  y: number,
  depth: number,
  parentId: string | null,
  branchColor: string,
): LayoutNode {
  return {
    id: measured.node.id,
    node: measured.node,
    x,
    y,
    width: measured.width,
    height: measured.height,
    depth,
    parentId,
    children: [],
    branchColor,
    visual: measured.visual,
    markerLayout: measured.markerLayout,
    indicators: measured.indicators,
    imageLayout: measured.imageLayout,
    numberLabel: measured.numberLabel,
  }
}

export function childColor(
  depth: number,
  index: number,
  branchColor: string,
  theme: MindMapTheme,
): string {
  return depth === 0 ? theme.branchPalette[index % theme.branchPalette.length] : branchColor
}

export function placeHorizontal(
  measured: MeasuredNode,
  left: number,
  top: number,
  depth: number,
  parentId: string | null,
  branchColor: string,
  direction: HorizontalDirection,
  theme: MindMapTheme,
  nodes: LayoutNode[],
): LayoutNode {
  const x = direction === 'right' ? left : left + measured.subtreeWidth - measured.width
  const y = top + (measured.subtreeHeight - measured.height) / 2
  const layoutNode = createLayoutNode(measured, x, y, depth, parentId, branchColor)
  nodes.push(layoutNode)

  const blockHeight = childrenBlockHeight(measured.children)
  let childTop = top + (measured.subtreeHeight - blockHeight) / 2
  const childLeft = direction === 'right' ? x + measured.width + H_GAP : x - H_GAP

  for (let index = 0; index < measured.children.length; index += 1) {
    const child = measured.children[index]
    const color = childColor(depth, index, branchColor, theme)
    const childAnchor = direction === 'right' ? childLeft : childLeft - child.subtreeWidth

    layoutNode.children.push(
      placeHorizontal(
        child,
        childAnchor,
        childTop,
        depth + 1,
        measured.node.id,
        color,
        direction,
        theme,
        nodes,
      ),
    )
    childTop += child.subtreeHeight + V_GAP
  }

  return layoutNode
}

export function placeVertical(
  measured: MeasuredNode,
  left: number,
  top: number,
  depth: number,
  parentId: string | null,
  branchColor: string,
  theme: MindMapTheme,
  nodes: LayoutNode[],
): LayoutNode {
  const x = left + (measured.subtreeWidth - measured.width) / 2
  const layoutNode = createLayoutNode(measured, x, top, depth, parentId, branchColor)
  nodes.push(layoutNode)

  const blockWidth = childrenBlockWidth(measured.children)
  let childLeft = left + (measured.subtreeWidth - blockWidth) / 2
  const childTop = top + measured.height + ORG_V_GAP

  for (let index = 0; index < measured.children.length; index += 1) {
    const child = measured.children[index]
    const color = childColor(depth, index, branchColor, theme)

    layoutNode.children.push(
      placeVertical(child, childLeft, childTop, depth + 1, measured.node.id, color, theme, nodes),
    )
    childLeft += child.subtreeWidth + ORG_H_GAP
  }

  return layoutNode
}

function connectionBounds(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  curve: number,
): Rect {
  const pad = curve + 8
  return {
    x: Math.min(startX, endX) - pad,
    y: Math.min(startY, endY) - pad,
    width: Math.abs(endX - startX) + pad * 2,
    height: Math.abs(endY - startY) + pad * 2,
  }
}

function sampleCubic(
  start: { x: number; y: number },
  control1: { x: number; y: number },
  control2: { x: number; y: number },
  end: { x: number; y: number },
  steps = 18,
) {
  const samples: Array<{ x: number; y: number }> = []

  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps
    const inverse = 1 - t
    samples.push({
      x:
        inverse ** 3 * start.x +
        3 * inverse ** 2 * t * control1.x +
        3 * inverse * t ** 2 * control2.x +
        t ** 3 * end.x,
      y:
        inverse ** 3 * start.y +
        3 * inverse ** 2 * t * control1.y +
        3 * inverse * t ** 2 * control2.y +
        t ** 3 * end.y,
    })
  }

  return samples
}

function samplePolyline(points: Array<{ x: number; y: number }>, step = 12) {
  const samples: Array<{ x: number; y: number }> = []

  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]
    const end = points[index]
    const count = Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / step))
    for (let part = 0; part <= count; part += 1) {
      const ratio = part / count
      samples.push({
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      })
    }
  }

  return samples
}

function createConnection(parent: LayoutNode, child: LayoutNode, structure: Structure): Connection {
  const id = `${parent.id}->${child.id}`
  const lineStyle = child.node.style?.lineStyle
  const color = child.node.style?.lineColor ?? child.branchColor
  const width = child.node.style?.lineWidth ?? 2
  const dasharray = lineStyle === 'dashed' ? '7 5' : lineStyle === 'dotted' ? '2 4' : undefined

  if (structure === 'org-down') {
    const startX = parent.x + parent.width / 2
    const startY = parent.y + parent.height
    const endX = child.x + child.width / 2
    const endY = child.y
    const curve = Math.max((endY - startY) * 0.4, 20)
    const start = { x: startX, y: startY }
    const control1 = { x: startX, y: startY + curve }
    const control2 = { x: endX, y: endY - curve }
    const end = { x: endX, y: endY }

    return {
      id,
      parentId: parent.id,
      childId: child.id,
      color,
      width,
      dasharray,
      samples: sampleCubic(start, control1, control2, end),
      bounds: connectionBounds(startX, startY, endX, endY, curve),
      path: `M ${startX} ${startY} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${endX} ${endY}`,
    }
  }

  const leftward = child.x + child.width / 2 < parent.x + parent.width / 2
  const startX = leftward ? parent.x : parent.x + parent.width
  const startY = parent.y + parent.height / 2
  const endX = leftward ? child.x + child.width : child.x
  const endY = child.y + child.height / 2

  if (structure === 'bracket') {
    const midX = (startX + endX) / 2
    const points = [
      { x: startX, y: startY },
      { x: midX, y: startY },
      { x: midX, y: endY },
      { x: endX, y: endY },
    ]

    return {
      id,
      parentId: parent.id,
      childId: child.id,
      color,
      width,
      dasharray,
      kind: 'bracket',
      samples: samplePolyline(points),
      bounds: connectionBounds(startX, startY, endX, endY, 0),
      path: `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`,
    }
  }

  if (structure === 'fishbone' || structure === 'timeline') {
    return {
      id,
      parentId: parent.id,
      childId: child.id,
      color,
      width,
      dasharray,
      kind: 'straight',
      samples: samplePolyline([
        { x: startX, y: startY },
        { x: endX, y: endY },
      ]),
      bounds: connectionBounds(startX, startY, endX, endY, 0),
      path: `M ${startX} ${startY} L ${endX} ${endY}`,
    }
  }

  const curve = Math.max(Math.abs(endX - startX) * 0.5, 24)
  const control1 = {
    x: leftward ? startX - curve : startX + curve,
    y: startY,
  }
  const control2 = {
    x: leftward ? endX + curve : endX - curve,
    y: endY,
  }
  const start = { x: startX, y: startY }
  const end = { x: endX, y: endY }

  return {
    id,
    parentId: parent.id,
    childId: child.id,
    color,
    width,
    dasharray,
    kind: 'curve',
    samples: sampleCubic(start, control1, control2, end),
    bounds: connectionBounds(startX, startY, endX, endY, curve),
    path: leftward
      ? `M ${startX} ${startY} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${endX} ${endY}`
      : `M ${startX} ${startY} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${endX} ${endY}`,
  }
}

export function finishLayout(
  nodes: LayoutNode[],
  structure: Structure,
  guides: GuideLine[] = [],
): LayoutResult {
  const byId = new Map(nodes.map((node) => [node.id, node]))

  for (const layoutNode of nodes) {
    layoutNode.children = layoutNode.node.collapsed
      ? []
      : layoutNode.node.children
          .map((child) => byId.get(child.id))
          .filter((child): child is LayoutNode => Boolean(child))
  }

  const firstLevelUsesGuides = structure === 'fishbone' || structure === 'timeline'
  const connections = nodes
    .filter((node) => node.parentId !== null)
    .filter((node) => !(firstLevelUsesGuides && node.depth === 1))
    .map((node) =>
      createConnection(byId.get(node.parentId as string) as LayoutNode, node, structure),
    )

  const minX = Math.min(
    ...nodes.map((node) => node.x),
    ...guides.map((line) => Math.min(line.x1, line.x2)),
  )
  const minY = Math.min(
    ...nodes.map((node) => node.y),
    ...guides.map((line) => Math.min(line.y1, line.y2)),
  )
  const maxX = Math.max(
    ...nodes.map((node) => node.x + node.width),
    ...guides.map((line) => Math.max(line.x1, line.x2)),
  )
  const maxY = Math.max(
    ...nodes.map((node) => node.y + node.height),
    ...guides.map((line) => Math.max(line.y1, line.y2)),
  )

  return {
    nodes,
    connections,
    guides,
    boundaries: [],
    summaries: [],
    relationships: [],
    byId,
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    },
  }
}

function layoutHorizontal(
  doc: MindMapSheet,
  direction: HorizontalDirection,
  theme: MindMapTheme,
  plan: SummaryLayoutPlan,
  numbering?: ReadonlyMap<string, string>,
): LayoutResult {
  const measured = measureSubtree(doc.root, 0, 'horizontal', plan.childOrder, numbering)
  const nodes: LayoutNode[] = []
  placeHorizontal(measured, 0, 0, 0, null, theme.rootFill, direction, theme, nodes)
  return finishLayout(nodes, doc.structure)
}

function layoutVertical(
  doc: MindMapSheet,
  theme: MindMapTheme,
  plan: SummaryLayoutPlan,
  numbering?: ReadonlyMap<string, string>,
): LayoutResult {
  const measured = measureSubtree(doc.root, 0, 'vertical', plan.childOrder, numbering)
  const nodes: LayoutNode[] = []
  placeVertical(measured, 0, 0, 0, null, theme.rootFill, theme, nodes)
  return finishLayout(nodes, doc.structure)
}

function measuredUnits(children: MeasuredNode[], blocks: string[][] | undefined): MeasuredNode[][] {
  if (!blocks?.length) return children.map((child) => [child])

  const byId = new Map(children.map((child) => [child.node.id, child]))
  const blockByChild = new Map<string, number>()
  blocks.forEach((block, index) => {
    for (const id of block) blockByChild.set(id, index)
  })

  const emitted = new Set<number>()
  const units: MeasuredNode[][] = []

  for (const child of children) {
    const blockIndex = blockByChild.get(child.node.id)
    if (blockIndex === undefined) {
      units.push([child])
      continue
    }
    if (emitted.has(blockIndex)) continue
    emitted.add(blockIndex)
    units.push(
      blocks[blockIndex]
        .map((id) => byId.get(id))
        .filter((node): node is MeasuredNode => Boolean(node)),
    )
  }

  return units
}

function unitHeight(unit: MeasuredNode[]): number {
  return (
    unit.reduce((sum, child) => sum + child.subtreeHeight, 0) + Math.max(0, unit.length - 1) * V_GAP
  )
}

function layoutBoth(
  doc: MindMapSheet,
  theme: MindMapTheme,
  plan: SummaryLayoutPlan,
  numbering?: ReadonlyMap<string, string>,
): LayoutResult {
  const measured = measureSubtree(doc.root, 0, 'horizontal', plan.childOrder, numbering)
  const rightChildren: MeasuredNode[] = []
  const leftChildren: MeasuredNode[] = []
  let rightHeight = 0
  let leftHeight = 0

  const units = measuredUnits(measured.children, plan.blocksByParent.get(doc.root.id))

  for (const unit of units) {
    const height = unitHeight(unit)
    if (rightHeight <= leftHeight) {
      rightChildren.push(...unit)
      rightHeight += height + V_GAP
    } else {
      leftChildren.push(...unit)
      leftHeight += height + V_GAP
    }
  }

  rightHeight = Math.max(0, rightHeight - V_GAP)
  leftHeight = Math.max(0, leftHeight - V_GAP)
  const totalHeight = Math.max(measured.height, rightHeight, leftHeight)

  const nodes: LayoutNode[] = []
  const rootLayout = createLayoutNode(
    measured,
    0,
    (totalHeight - measured.height) / 2,
    0,
    null,
    theme.rootFill,
  )
  nodes.push(rootLayout)

  let top = (totalHeight - rightHeight) / 2
  for (const child of rightChildren) {
    const index = measured.children.indexOf(child)
    placeHorizontal(
      child,
      measured.width + H_GAP,
      top,
      1,
      measured.node.id,
      childColor(0, index, theme.rootFill, theme),
      'right',
      theme,
      nodes,
    )
    top += child.subtreeHeight + V_GAP
  }

  top = (totalHeight - leftHeight) / 2
  for (const child of leftChildren) {
    const index = measured.children.indexOf(child)
    placeHorizontal(
      child,
      -H_GAP - child.subtreeWidth,
      top,
      1,
      measured.node.id,
      childColor(0, index, theme.rootFill, theme),
      'left',
      theme,
      nodes,
    )
    top += child.subtreeHeight + V_GAP
  }

  return finishLayout(nodes, doc.structure)
}

function layoutAlternating(
  doc: MindMapSheet,
  theme: MindMapTheme,
  kind: 'fishbone' | 'timeline',
  plan: SummaryLayoutPlan,
  numbering?: ReadonlyMap<string, string>,
): LayoutResult {
  const measured = measureSubtree(doc.root, 0, 'horizontal', plan.childOrder, numbering)
  const nodes: LayoutNode[] = []
  const guides: GuideLine[] = []
  const axisY = 0
  const rootLayout = createLayoutNode(
    measured,
    0,
    axisY - measured.height / 2,
    0,
    null,
    theme.rootFill,
  )
  nodes.push(rootLayout)

  const offset = kind === 'fishbone' ? 120 : 90
  let left = measured.width + H_GAP

  for (let index = 0; index < measured.children.length; index += 1) {
    const child = measured.children[index]
    const above = index % 2 === 0
    const top = above ? axisY - offset - child.subtreeHeight : axisY + offset
    const color = childColor(0, index, theme.rootFill, theme)
    const childLayout = placeHorizontal(
      child,
      left,
      top,
      1,
      measured.node.id,
      color,
      'right',
      theme,
      nodes,
    )

    const centerX = childLayout.x + childLayout.width / 2
    const centerY = childLayout.y + childLayout.height / 2

    if (kind === 'fishbone') {
      guides.push({
        id: `rib-${index}`,
        x1: left - H_GAP / 2,
        y1: axisY,
        x2: centerX,
        y2: centerY,
        color,
        width: 1.5,
      })
    } else {
      guides.push({
        id: `tick-${index}`,
        x1: centerX,
        y1: axisY,
        x2: centerX,
        y2: centerY,
        color,
        width: 1.5,
        dasharray: '4 4',
      })
    }

    left += child.subtreeWidth + H_GAP
  }

  guides.unshift({
    id: 'spine',
    x1: measured.width,
    y1: axisY,
    x2: Math.max(left, measured.width),
    y2: axisY,
    color: theme.rootFill,
    width: 2,
  })

  return finishLayout(nodes, doc.structure, guides)
}

export function layoutDocument(
  doc: MindMapSheet,
  theme: MindMapTheme = CLASSIC_THEME,
): LayoutResult {
  const plan = buildSummaryLayoutPlan(doc)
  const numbering = doc.numbering ? buildNumbering(doc.root) : undefined
  let result: LayoutResult

  switch (doc.structure) {
    case 'logic-left':
      result = layoutHorizontal(doc, 'left', theme, plan, numbering)
      break
    case 'logic-both':
      result = layoutBoth(doc, theme, plan, numbering)
      break
    case 'org-down':
      result = layoutVertical(doc, theme, plan, numbering)
      break
    case 'mind-map':
      result = layoutBoth(doc, theme, plan, numbering)
      break
    case 'fishbone':
      result = layoutAlternating(doc, theme, 'fishbone', plan, numbering)
      break
    case 'timeline':
      result = layoutAlternating(doc, theme, 'timeline', plan, numbering)
      break
    case 'bracket':
      result = layoutHorizontal(doc, 'right', theme, plan, numbering)
      break
    case 'logic-right':
    default:
      result = layoutHorizontal(doc, 'right', theme, plan, numbering)
      break
  }

  return decorateLayout(doc, result, theme)
}
