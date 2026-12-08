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
  const nodes = layout.nodes.filter((node) => ids.has(node.id))
  if (nodes.length === 0) return null

  const minX = Math.min(...nodes.map((node) => node.x))
  const minY = Math.min(...nodes.map((node) => node.y))
  const maxX = Math.max(...nodes.map((node) => node.x + node.width))
  const maxY = Math.max(...nodes.map((node) => node.y + node.height))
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
