import type { MindMapSheet, TopicNode } from '@/domain/model/types'

export interface PresentationStep {
  index: number
  revealDepth: number
  focusIds: string[]
  activeNodeId: string
  title: string
}

function clampDepth(depth: number): number {
  if (!Number.isFinite(depth)) return 0
  return Math.max(0, Math.floor(depth))
}

function cloneTree(node: TopicNode): TopicNode {
  return {
    ...node,
    children: node.children.map(cloneTree),
  }
}

/** Collects nodes per depth. Author-collapsed branches are intentionally ignored. */
export function nodesByDepth(root: TopicNode): TopicNode[][] {
  const levels: TopicNode[][] = []

  const walk = (node: TopicNode, depth: number) => {
    const level = levels[depth] ?? (levels[depth] = [])
    level.push(node)
    for (const child of node.children) walk(child, depth + 1)
  }

  walk(root, 0)
  return levels
}

export function maxDepth(root: TopicNode): number {
  return Math.max(0, nodesByDepth(root).length - 1)
}

export function buildPresentationSteps(sheet: MindMapSheet): PresentationStep[] {
  return nodesByDepth(sheet.root).map((nodes, depth) => {
    const first = nodes[0] ?? sheet.root
    return {
      index: depth,
      revealDepth: depth,
      focusIds: nodes.map((node) => node.id),
      activeNodeId: first.id,
      title: first.title,
    }
  })
}

/**
 * Builds a temporary sheet whose collapsed flags reveal only nodes up to
 * `revealDepth`. The source sheet is never mutated.
 */
export function buildPresentationSheet(
  sheet: MindMapSheet,
  revealDepth: number,
): MindMapSheet {
  const depth = clampDepth(revealDepth)
  const root = cloneTree(sheet.root)

  const walk = (node: TopicNode, level: number) => {
    node.collapsed = node.children.length > 0 && level >= depth
    for (const child of node.children) walk(child, level + 1)
  }

  walk(root, 0)
  return { ...sheet, root }
}
