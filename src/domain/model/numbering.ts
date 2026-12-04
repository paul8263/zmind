import type { TopicNode } from './types'

export function buildNumbering(root: TopicNode): Map<string, string> {
  const labels = new Map<string, string>()

  const assign = (node: TopicNode, label: string) => {
    labels.set(node.id, label)
    node.children.forEach((child, index) => assign(child, `${label}.${index + 1}`))
  }

  root.children.forEach((child, index) => assign(child, String(index + 1)))
  return labels
}
