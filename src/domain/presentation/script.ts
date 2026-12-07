import { findAncestorIds, findNode, findParent } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

export type PresentationFocusMode = 'reveal' | 'node' | 'step'

export interface PresentationStep {
  index: number
  depth: number
  activeNodeId: string
  revealedIds: string[]
}

export interface PresentationNavigationState {
  activeNodeId: string
  expandedIds: ReadonlySet<string>
}

export interface PresentationNavigationOptions {
  keepExpanded?: boolean
}

export interface PresentationNavigationResult {
  activeNodeId: string
  expandedIds: Set<string>
  revealedIds: string[]
  focusMode: PresentationFocusMode
  depth: number
}

function cloneTree(node: TopicNode): TopicNode {
  return {
    ...node,
    children: node.children.map(cloneTree),
  }
}

function removeSubtreeExpansion(node: TopicNode, expanded: Set<string>) {
  expanded.delete(node.id)
  for (const child of node.children) removeSubtreeExpansion(child, expanded)
}

export function walkOrder(root: TopicNode): TopicNode[] {
  const nodes: TopicNode[] = []

  const walk = (node: TopicNode) => {
    nodes.push(node)
    for (const child of node.children) walk(child)
  }

  walk(root)
  return nodes
}

function depthOf(root: TopicNode, id: string): number {
  return findAncestorIds(root, id).length
}

/**
 * Builds a temporary sheet in which only nodes in `expandedIds` have visible
 * children. The source sheet is never mutated.
 */
export function buildPresentationSheet(
  sheet: MindMapSheet,
  expandedIds: ReadonlySet<string>,
): MindMapSheet {
  const root = cloneTree(sheet.root)

  const walk = (node: TopicNode) => {
    node.collapsed = node.children.length > 0 && !expandedIds.has(node.id)
    for (const child of node.children) walk(child)
  }

  walk(root)
  return { ...sheet, root }
}

/**
 * Advances one stop in the branch walk:
 * - expand the active node and focus its first child;
 * - drill into an already expanded node's first child;
 * - otherwise move to the next topic in pre-order.
 */
export function nextBranchStep(
  sheet: MindMapSheet,
  state: PresentationNavigationState,
  order: readonly TopicNode[] = walkOrder(sheet.root),
  options: PresentationNavigationOptions = {},
): PresentationNavigationResult | null {
  const root = sheet.root
  const activeIndex = order.findIndex((node) => node.id === state.activeNodeId)
  const active = activeIndex >= 0 ? order[activeIndex] : findNode(root, state.activeNodeId)
  if (!active) return null

  const expanded = new Set(state.expandedIds)

  if (active.children.length > 0) {
    const first = active.children[0]
    const wasExpanded = expanded.has(active.id)
    for (const id of findAncestorIds(root, first.id)) expanded.add(id)

    if (!wasExpanded) {
      if (!options.keepExpanded) {
        const parent = findParent(root, active.id)
        if (parent) {
          for (const sibling of parent.children) {
            if (sibling.id !== active.id) removeSubtreeExpansion(sibling, expanded)
          }
        }
      }

      removeSubtreeExpansion(active, expanded)
      expanded.add(active.id)
      return {
        activeNodeId: first.id,
        expandedIds: expanded,
        revealedIds: active.children.map((child) => child.id),
        focusMode: 'reveal',
        depth: depthOf(root, first.id),
      }
    }

    return {
      activeNodeId: first.id,
      expandedIds: expanded,
      revealedIds: [],
      focusMode: 'node',
      depth: depthOf(root, first.id),
    }
  }

  const next = activeIndex >= 0 ? order[activeIndex + 1] : undefined
  if (!next) return null

  for (const id of findAncestorIds(root, next.id)) expanded.add(id)

  return {
    activeNodeId: next.id,
    expandedIds: expanded,
    revealedIds: [],
    focusMode: 'node',
    depth: depthOf(root, next.id),
  }
}

/**
 * Steps back one stop:
 * - collapse the active node if it is expanded;
 * - otherwise focus its parent.
 */
export function prevBranchStep(
  sheet: MindMapSheet,
  state: PresentationNavigationState,
): PresentationNavigationResult | null {
  const root = sheet.root
  const active = findNode(root, state.activeNodeId)
  if (!active) return null

  const expanded = new Set(state.expandedIds)

  if (expanded.has(active.id) && active.children.length > 0) {
    const removeDescendants = (node: TopicNode) => {
      for (const child of node.children) {
        expanded.delete(child.id)
        removeDescendants(child)
      }
    }

    expanded.delete(active.id)
    removeDescendants(active)
    return {
      activeNodeId: active.id,
      expandedIds: expanded,
      revealedIds: [],
      focusMode: 'step',
      depth: depthOf(root, active.id),
    }
  }

  const parent = findParent(root, active.id)
  if (!parent) return null

  return {
    activeNodeId: parent.id,
    expandedIds: expanded,
    revealedIds: [],
    focusMode: 'node',
    depth: depthOf(root, parent.id),
  }
}

export function siblingIds(root: TopicNode, activeNodeId: string): string[] {
  const parent = findParent(root, activeNodeId)
  if (!parent) return []
  return parent.children.map((child) => child.id)
}

/** Simulates the full branch walk, used for the exported presentation outline. */
export function buildBranchWalkSteps(sheet: MindMapSheet): PresentationStep[] {
  const root = sheet.root
  const order = walkOrder(root)
  const steps: PresentationStep[] = [
    {
      index: 0,
      depth: 0,
      activeNodeId: root.id,
      revealedIds: [],
    },
  ]

  let state: PresentationNavigationState = {
    activeNodeId: root.id,
    expandedIds: new Set(),
  }

  while (true) {
    const result = nextBranchStep(sheet, state, order)
    if (!result) break

    steps.push({
      index: steps.length,
      depth: result.depth,
      activeNodeId: result.activeNodeId,
      revealedIds: result.revealedIds,
    })
    state = {
      activeNodeId: result.activeNodeId,
      expandedIds: result.expandedIds,
    }
  }

  return steps
}
