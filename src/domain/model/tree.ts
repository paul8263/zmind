import { isDraft } from 'immer'

import type { TopicNode } from './types'

interface TreeIndexData {
  byId: Map<string, TopicNode>
  parentById: Map<string, string | null>
}

const treeIndexCache = new WeakMap<object, TreeIndexData>()

function buildTreeIndex(root: TopicNode): TreeIndexData {
  const byId = new Map<string, TopicNode>()
  const parentById = new Map<string, string | null>()

  const walk = (node: TopicNode, parentId: string | null) => {
    byId.set(node.id, node)
    parentById.set(node.id, parentId)
    for (const child of node.children) walk(child, node.id)
  }

  walk(root, null)
  return { byId, parentById }
}

function treeIndex(root: TopicNode): TreeIndexData | null {
  // Immer drafts are short-lived and must not be cached: their proxies are revoked
  // when the producer finishes.
  if (isDraft(root)) return null

  const cached = treeIndexCache.get(root)
  if (cached) return cached

  const index = buildTreeIndex(root)
  treeIndexCache.set(root, index)
  return index
}

function parentMapFor(root: TopicNode): Map<string, string | null> {
  return treeIndex(root)?.parentById ?? buildTreeIndex(root).parentById
}

function findNodeDeep(root: TopicNode, id: string): TopicNode | null {
  if (root.id === id) return root

  for (const child of root.children) {
    const found = findNodeDeep(child, id)
    if (found) return found
  }

  return null
}

export function findNode(root: TopicNode, id: string): TopicNode | null {
  const index = treeIndex(root)
  if (index) return index.byId.get(id) ?? null

  return findNodeDeep(root, id)
}

export function findParent(root: TopicNode, id: string): TopicNode | null {
  const index = treeIndex(root)
  if (index) {
    const parentId = index.parentById.get(id)
    return parentId ? (index.byId.get(parentId) ?? null) : null
  }

  return findParentDeep(root, id)
}

function findParentDeep(root: TopicNode, id: string): TopicNode | null {
  for (const child of root.children) {
    if (child.id === id) return root

    const found = findParentDeep(child, id)
    if (found) return found
  }

  return null
}

function isDescendantViaParents(
  parents: Map<string, string | null>,
  ancestorId: string,
  nodeId: string,
): boolean {
  if (!parents.has(ancestorId) || !parents.has(nodeId)) return false
  if (ancestorId === nodeId) return true

  let current = parents.get(nodeId) ?? null
  while (current) {
    if (current === ancestorId) return true
    current = parents.get(current) ?? null
  }

  return false
}

export function isDescendant(root: TopicNode, ancestorId: string, nodeId: string): boolean {
  return isDescendantViaParents(parentMapFor(root), ancestorId, nodeId)
}

export function isDescendantOfAny(
  root: TopicNode,
  ancestorIds: readonly string[],
  nodeId: string,
): boolean {
  const parents = parentMapFor(root)
  return ancestorIds.some((ancestorId) => isDescendantViaParents(parents, ancestorId, nodeId))
}

/** Returns ancestor ids ordered from the root down to the node's parent. */
export function findAncestorIds(root: TopicNode, id: string): string[] {
  const parents = parentMapFor(root)
  const path: string[] = []

  let current = parents.get(id) ?? null
  while (current) {
    path.push(current)
    current = parents.get(current) ?? null
  }

  return path.reverse()
}

/** Visible ids in tree pre-order. Collapsed descendants are excluded. */
export function visibleTopicIds(root: TopicNode): string[] {
  const ids: string[] = []

  const walk = (node: TopicNode) => {
    ids.push(node.id)
    if (node.collapsed) return
    for (const child of node.children) walk(child)
  }

  walk(root)
  return ids
}

/** Keeps the outermost selected nodes, preserving order. */
export function topLevelSelection(root: TopicNode, ids: string[]): string[] {
  const selected = new Set(ids)
  const index = treeIndex(root)
  const parents = index?.parentById ?? buildTreeIndex(root).parentById

  return ids.filter((id) => {
    if (!selected.has(id)) return false
    if (!parents.has(id)) return false

    let parentId = parents.get(id) ?? null
    while (parentId) {
      if (selected.has(parentId)) return false
      parentId = parents.get(parentId) ?? null
    }

    return true
  })
}
