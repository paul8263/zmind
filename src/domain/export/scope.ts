import type { LayoutResult, Rect } from '@/domain/layout/logical'
import { findNode } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

export function collectSubtreeIds(root: TopicNode, nodeId: string): Set<string> | null {
  const target = findNode(root, nodeId)
  if (!target) return null

  const ids = new Set<string>()
  const walk = (node: TopicNode) => {
    ids.add(node.id)
    for (const child of node.children) walk(child)
  }
  walk(target)
  return ids
}

export function scopeBounds(layout: LayoutResult, ids: ReadonlySet<string>): Rect | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let found = false

  for (const node of layout.nodes) {
    if (!ids.has(node.id)) continue
    found = true
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }

  if (!found) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

export function buildBranchSheet(sheet: MindMapSheet, nodeId: string): MindMapSheet | null {
  const target = findNode(sheet.root, nodeId)
  if (!target) return null

  const ids = new Set<string>()
  const cloneNode = (node: TopicNode): TopicNode => {
    ids.add(node.id)
    return {
      ...node,
      children: node.children.map(cloneNode),
      collapsed: false,
    }
  }
  const root = cloneNode(target)

  return {
    ...sheet,
    root,
    relationships: sheet.relationships.filter(
      (relationship) => ids.has(relationship.fromId) && ids.has(relationship.toId),
    ),
    boundaries: sheet.boundaries.filter((boundary) => boundary.nodeIds.every((id) => ids.has(id))),
    summaries: sheet.summaries.filter((summary) => summary.nodeIds.every((id) => ids.has(id))),
  }
}
