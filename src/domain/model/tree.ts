import type { TopicNode } from './types'

export function findNode(root: TopicNode, id: string): TopicNode | null {
  if (root.id === id) return root

  for (const child of root.children) {
    const found = findNode(child, id)
    if (found) return found
  }

  return null
}

export function findParent(root: TopicNode, id: string): TopicNode | null {
  for (const child of root.children) {
    if (child.id === id) return root

    const found = findParent(child, id)
    if (found) return found
  }

  return null
}

export function isDescendant(root: TopicNode, ancestorId: string, nodeId: string): boolean {
  const ancestor = findNode(root, ancestorId)
  if (!ancestor) return false

  return findNode(ancestor, nodeId) !== null
}

/** Returns ancestor ids ordered from the root down to the node's parent. */
export function findAncestorIds(root: TopicNode, id: string): string[] {
  if (root.id === id) return []

  const path: string[] = []

  const walk = (node: TopicNode): boolean => {
    for (const child of node.children) {
      if (child.id === id) {
        path.push(node.id)
        return true
      }

      if (walk(child)) {
        path.push(node.id)
        return true
      }
    }

    return false
  }

  return walk(root) ? path.reverse() : []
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

  return ids.filter((id) => {
    if (!selected.has(id)) return false
    if (!findNode(root, id)) return false

    let parent = findParent(root, id)
    while (parent) {
      if (selected.has(parent.id)) return false
      parent = findParent(root, parent.id)
    }

    return true
  })
}
