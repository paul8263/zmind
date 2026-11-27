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
