import type {
  MindMapSheet,
  Structure,
  Summary,
  TopicNode,
} from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'

import type { LayoutNode, SummaryLayout } from './logical'
import { measureNodeSize } from './measure'

export type SummaryBraceSide = 'left' | 'right' | 'top' | 'bottom'

export interface SummaryLayoutPlan {
  /** parentId -> ordered direct children for measurement and placement */
  childOrder: Map<string, TopicNode[]>
  /** parentId -> merged contiguous sibling blocks, used by layoutBoth */
  blocksByParent: Map<string, string[][]>
}

const BRACE_GAP = 24
const BOUNDS_PADDING = 8

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function parentMap(root: TopicNode): {
  byId: Map<string, TopicNode>
  parentOf: Map<string, string | null>
} {
  const byId = new Map<string, TopicNode>()
  const parentOf = new Map<string, string | null>()

  const walk = (node: TopicNode, parentId: string | null) => {
    byId.set(node.id, node)
    parentOf.set(node.id, parentId)
    for (const child of node.children) walk(child, node.id)
  }

  walk(root, null)
  return { byId, parentOf }
}

export function buildSummaryLayoutPlan(sheet: MindMapSheet): SummaryLayoutPlan {
  const { byId, parentOf } = parentMap(sheet.root)
  const groupsByParent = new Map<string, string[][]>()

  for (const summary of sheet.summaries) {
    const ids = Array.from(new Set(summary.nodeIds)).filter((id) => byId.has(id))
    if (ids.length < 2) continue

    const parents = new Set(ids.map((id) => parentOf.get(id) ?? null))
    if (parents.size !== 1) continue

    const parentId = parents.values().next().value
    if (!parentId) continue

    const groups = groupsByParent.get(parentId) ?? []
    groups.push(ids)
    groupsByParent.set(parentId, groups)
  }

  const childOrder = new Map<string, TopicNode[]>()
  const blocksByParent = new Map<string, string[][]>()

  for (const [parentId, groups] of groupsByParent) {
    const parent = byId.get(parentId)
    if (!parent) continue

    const baseIds = parent.children.map((child) => child.id)
    const baseIndex = new Map(baseIds.map((id, index) => [id, index]))
    const unionFind = new Map<string, string>()

    const find = (id: string): string => {
      const parentId = unionFind.get(id) ?? id
      if (parentId === id) return id
      const root = find(parentId)
      unionFind.set(id, root)
      return root
    }

    const union = (first: string, second: string) => {
      const firstRoot = find(first)
      const secondRoot = find(second)
      if (firstRoot !== secondRoot) unionFind.set(secondRoot, firstRoot)
    }

    for (const group of groups) {
      for (const id of group) {
        if (!unionFind.has(id)) unionFind.set(id, id)
      }
      for (let index = 1; index < group.length; index += 1) {
        union(group[0], group[index])
      }
    }

    const merged = new Map<string, string[]>()
    for (const id of unionFind.keys()) {
      const rootId = find(id)
      const members = merged.get(rootId) ?? []
      members.push(id)
      merged.set(rootId, members)
    }

    const blocks = Array.from(merged.values())
      .map((members) => Array.from(new Set(members)))
      .filter((members) => members.length >= 2)
      .map((members) =>
        members.slice().sort((a, b) => (baseIndex.get(a) ?? 0) - (baseIndex.get(b) ?? 0)),
      )
      .sort(
        (a, b) =>
          (baseIndex.get(a[0]) ?? 0) - (baseIndex.get(b[0]) ?? 0),
      )

    const blockByChild = new Map<string, number>()
    blocks.forEach((block, index) => {
      for (const id of block) blockByChild.set(id, index)
    })

    const emitted = new Set<number>()
    const orderedIds: string[] = []

    for (const id of baseIds) {
      const blockIndex = blockByChild.get(id)
      if (blockIndex === undefined) {
        orderedIds.push(id)
        continue
      }
      if (emitted.has(blockIndex)) continue
      emitted.add(blockIndex)
      orderedIds.push(...blocks[blockIndex])
    }

    childOrder.set(
      parentId,
      orderedIds
        .map((id) => byId.get(id))
        .filter((node): node is TopicNode => Boolean(node)),
    )
    blocksByParent.set(parentId, blocks)
  }

  return { childOrder, blocksByParent }
}

function unionBounds(nodes: LayoutNode[]): {
  x: number
  y: number
  width: number
  height: number
} {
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

function summarySide(
  structure: Structure,
  bounds: { x: number; width: number },
  root?: LayoutNode,
): SummaryBraceSide {
  switch (structure) {
    case 'logic-left':
      return 'left'
    case 'org-down':
      return 'bottom'
    case 'logic-both':
    case 'mind-map': {
      const rootCenter = root ? root.x + root.width / 2 : bounds.x + bounds.width / 2
      const groupCenter = bounds.x + bounds.width / 2
      return groupCenter >= rootCenter ? 'right' : 'left'
    }
    case 'logic-right':
    case 'bracket':
    case 'fishbone':
    case 'timeline':
    default:
      return 'right'
  }
}

function verticalBrace(
  bounds: { x: number; y: number; width: number; height: number },
  summary: { x: number; y: number; width: number },
  side: 'left' | 'right',
  depth: number,
  corner: number,
): string {
  const direction = side === 'right' ? 1 : -1
  const edgeX = side === 'right' ? bounds.x + bounds.width : bounds.x
  const bodyX = edgeX + direction * (depth / 2)
  const tipX = edgeX + direction * depth
  const summaryEdgeX = side === 'right' ? summary.x : summary.x + summary.width
  const startY = bounds.y
  const endY = bounds.y + bounds.height
  const midY = (startY + endY) / 2

  return [
    `M ${edgeX} ${startY}`,
    `Q ${bodyX} ${startY}, ${bodyX} ${startY + corner}`,
    `L ${bodyX} ${midY - corner}`,
    `Q ${bodyX} ${midY}, ${tipX} ${midY}`,
    `Q ${bodyX} ${midY}, ${bodyX} ${midY + corner}`,
    `L ${bodyX} ${endY - corner}`,
    `Q ${bodyX} ${endY}, ${edgeX} ${endY}`,
    `M ${tipX} ${midY}`,
    `L ${summaryEdgeX} ${midY}`,
  ].join(' ')
}

function horizontalBrace(
  bounds: { x: number; y: number; width: number; height: number },
  summary: { x: number; y: number; height: number },
  side: 'top' | 'bottom',
  depth: number,
  corner: number,
): string {
  const direction = side === 'bottom' ? 1 : -1
  const edgeY = side === 'bottom' ? bounds.y + bounds.height : bounds.y
  const bodyY = edgeY + direction * (depth / 2)
  const tipY = edgeY + direction * depth
  const summaryEdgeY = side === 'bottom' ? summary.y : summary.y + summary.height
  const startX = bounds.x
  const endX = bounds.x + bounds.width
  const midX = (startX + endX) / 2

  return [
    `M ${startX} ${edgeY}`,
    `Q ${startX} ${bodyY}, ${startX + corner} ${bodyY}`,
    `L ${midX - corner} ${bodyY}`,
    `Q ${midX} ${bodyY}, ${midX} ${tipY}`,
    `Q ${midX} ${bodyY}, ${midX + corner} ${bodyY}`,
    `L ${endX - corner} ${bodyY}`,
    `Q ${endX} ${bodyY}, ${endX} ${edgeY}`,
    `M ${midX} ${tipY}`,
    `L ${midX} ${summaryEdgeY}`,
  ].join(' ')
}

export function layoutSummary(
  summary: Summary,
  nodes: LayoutNode[],
  structure: Structure,
  theme: MindMapTheme,
  root?: LayoutNode,
): SummaryLayout {
  const bounds = unionBounds(nodes)
  const measured = measureNodeSize(summary.title, 1)
  const side = summarySide(structure, bounds, root)
  const horizontal = side === 'left' || side === 'right'
  const span = horizontal ? bounds.height : bounds.width
  const depth = clamp(span * 0.12, 12, 30)
  const corner = Math.min(clamp(depth * 0.8, 8, 20), Math.max(4, span / 4))

  let x = bounds.x + (bounds.width - measured.width) / 2
  let y = bounds.y + (bounds.height - measured.height) / 2

  if (side === 'right') {
    x = bounds.x + bounds.width + depth + BRACE_GAP
  } else if (side === 'left') {
    x = bounds.x - depth - BRACE_GAP - measured.width
  } else if (side === 'bottom') {
    y = bounds.y + bounds.height + depth + BRACE_GAP
  } else {
    y = bounds.y - depth - BRACE_GAP - measured.height
  }

  const summaryRect = {
    x,
    y,
    width: measured.width,
    height: measured.height,
  }
  const path =
    side === 'left' || side === 'right'
      ? verticalBrace(bounds, summaryRect, side, depth, corner)
      : horizontalBrace(bounds, summaryRect, side, depth, corner)

  const minX = Math.min(bounds.x, summaryRect.x) - BOUNDS_PADDING
  const minY = Math.min(bounds.y, summaryRect.y) - BOUNDS_PADDING
  const maxX = Math.max(bounds.x + bounds.width, summaryRect.x + summaryRect.width) + BOUNDS_PADDING
  const maxY =
    Math.max(bounds.y + bounds.height, summaryRect.y + summaryRect.height) + BOUNDS_PADDING

  return {
    id: summary.id,
    x,
    y,
    width: measured.width,
    height: measured.height,
    title: summary.title,
    color: summary.color ?? theme.branchPalette[1] ?? theme.rootFill,
    path,
    side,
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    },
  }
}
