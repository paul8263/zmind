import {
  findNode,
  findParent,
  isDescendant,
  isDescendantOfAny,
  topLevelSelection,
  visibleTopicIds,
} from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

export function insertChild(draft: MindMapSheet, parentId: string, child: TopicNode): boolean {
  const parent = findNode(draft.root, parentId)
  if (!parent) return false

  parent.children.push(child)
  parent.collapsed = false
  return true
}

export function insertSibling(draft: MindMapSheet, nodeId: string, sibling: TopicNode): boolean {
  const parent = findParent(draft.root, nodeId)
  if (!parent) return false

  const index = parent.children.findIndex((child) => child.id === nodeId)
  if (index < 0) return false

  parent.children.splice(index + 1, 0, sibling)
  return true
}

export function removeNode(draft: MindMapSheet, nodeId: string): string | null {
  if (draft.root.id === nodeId) return null

  const parent = findParent(draft.root, nodeId)
  if (!parent) return null

  const index = parent.children.findIndex((child) => child.id === nodeId)
  if (index < 0) return null

  parent.children.splice(index, 1)
  return parent.id
}

export function renameNode(draft: MindMapSheet, nodeId: string, title: string): boolean {
  const node = findNode(draft.root, nodeId)
  if (!node) return false

  node.title = title
  return true
}

export function toggleCollapse(draft: MindMapSheet, nodeId: string): boolean {
  const node = findNode(draft.root, nodeId)
  if (!node || node.children.length === 0) return false

  node.collapsed = !node.collapsed
  return true
}

export function moveNode(
  draft: MindMapSheet,
  nodeId: string,
  newParentId: string,
  index: number,
): boolean {
  if (nodeId === draft.root.id || nodeId === newParentId) return false
  if (isDescendant(draft.root, nodeId, newParentId)) return false

  const node = findNode(draft.root, nodeId)
  const oldParent = findParent(draft.root, nodeId)
  const newParent = findNode(draft.root, newParentId)
  if (!node || !oldParent || !newParent) return false

  const oldIndex = oldParent.children.findIndex((child) => child.id === nodeId)
  if (oldIndex < 0) return false

  oldParent.children.splice(oldIndex, 1)
  const targetIndex = Math.max(0, Math.min(index, newParent.children.length))
  newParent.children.splice(targetIndex, 0, node)
  newParent.collapsed = false
  return true
}

function selectedNodesInOrder(draft: MindMapSheet, nodeIds: string[]): TopicNode[] {
  const candidates = nodeIds.filter((id) => id !== draft.root.id)
  const topLevel = topLevelSelection(draft.root, candidates)
  const order = new Map(visibleTopicIds(draft.root).map((id, index) => [id, index]))

  return topLevel
    .slice()
    .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .map((id) => findNode(draft.root, id))
    .filter((node): node is TopicNode => Boolean(node))
}

export function moveNodes(
  draft: MindMapSheet,
  nodeIds: string[],
  newParentId: string,
  index: number,
): boolean {
  const newParent = findNode(draft.root, newParentId)
  if (!newParent) return false

  const nodes = selectedNodesInOrder(draft, nodeIds)
  if (nodes.length === 0) return false

  const moving = new Set(nodes.map((node) => node.id))
  if (moving.has(newParentId)) return false
  if (isDescendantOfAny(draft.root, nodes.map((node) => node.id), newParentId)) return false

  const entries = nodes
    .map((node) => {
      const parent = findParent(draft.root, node.id)
      if (!parent) return null
      return {
        node,
        parent,
        oldIndex: parent.children.findIndex((child) => child.id === node.id),
      }
    })
    .filter(
      (entry): entry is { node: TopicNode; parent: TopicNode; oldIndex: number } =>
        entry !== null && entry.oldIndex >= 0,
    )

  if (entries.length !== nodes.length) return false

  const targetIndex = Math.max(0, Math.min(index, newParent.children.length))

  for (const entry of entries.sort((a, b) => b.oldIndex - a.oldIndex)) {
    entry.parent.children.splice(entry.oldIndex, 1)
  }

  newParent.children.splice(
    Math.min(targetIndex, newParent.children.length),
    0,
    ...nodes,
  )
  newParent.collapsed = false
  return true
}

export function removeNodes(draft: MindMapSheet, nodeIds: string[]): string | null {
  const nodes = selectedNodesInOrder(draft, nodeIds)
  if (nodes.length === 0) return null

  let fallbackParentId: string | null = null

  for (const node of nodes) {
    const parent = findParent(draft.root, node.id)
    if (!fallbackParentId && parent) fallbackParentId = parent.id
    removeNode(draft, node.id)
  }

  return fallbackParentId
}

export type PlacementMode = 'child' | 'before' | 'after'

function insertionPoint(
  draft: MindMapSheet,
  targetId: string,
  mode: PlacementMode,
): { parent: TopicNode; index: number } | null {
  const target = findNode(draft.root, targetId)
  if (!target) return null

  if (mode === 'child') {
    return { parent: target, index: target.children.length }
  }

  const parent = findParent(draft.root, targetId)
  if (!parent) return null

  const targetIndex = parent.children.findIndex((child) => child.id === targetId)
  if (targetIndex < 0) return null

  return { parent, index: targetIndex + (mode === 'after' ? 1 : 0) }
}

export function moveNodesToTarget(
  draft: MindMapSheet,
  nodeIds: string[],
  targetId: string,
  mode: PlacementMode,
): boolean {
  const nodes = selectedNodesInOrder(draft, nodeIds)
  if (nodes.length === 0) return false
  if (
    nodes.some((node) => node.id === targetId) ||
    isDescendantOfAny(draft.root, nodes.map((node) => node.id), targetId)
  ) {
    return false
  }

  const entries = nodes
    .map((node) => {
      const parent = findParent(draft.root, node.id)
      if (!parent) return null
      return {
        node,
        parent,
        oldIndex: parent.children.findIndex((child) => child.id === node.id),
      }
    })
    .filter(
      (entry): entry is { node: TopicNode; parent: TopicNode; oldIndex: number } =>
        entry !== null && entry.oldIndex >= 0,
    )

  if (entries.length !== nodes.length) return false

  for (const entry of entries.sort((a, b) => b.oldIndex - a.oldIndex)) {
    entry.parent.children.splice(entry.oldIndex, 1)
  }

  const point = insertionPoint(draft, targetId, mode)
  if (!point) return false

  point.parent.children.splice(
    Math.min(point.index, point.parent.children.length),
    0,
    ...nodes,
  )
  point.parent.collapsed = false
  return true
}

export function insertNodesToTarget(
  draft: MindMapSheet,
  nodes: TopicNode[],
  targetId: string,
  mode: PlacementMode,
): boolean {
  if (nodes.length === 0) return false

  const point = insertionPoint(draft, targetId, mode)
  if (!point) return false

  point.parent.children.splice(
    Math.min(point.index, point.parent.children.length),
    0,
    ...nodes,
  )
  point.parent.collapsed = false
  return true
}
