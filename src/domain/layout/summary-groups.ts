import type { Structure } from '@/domain/model/types'

import type { LayoutNode, LayoutResult } from './logical'

function byX(first: LayoutNode, second: LayoutNode): number {
  return first.x - second.x || first.y - second.y
}

function byY(first: LayoutNode, second: LayoutNode): number {
  return first.y - second.y || first.x - second.x
}

function partitionsFor(
  children: LayoutNode[],
  structure: Structure,
  parent: LayoutNode,
): LayoutNode[][] {
  switch (structure) {
    case 'logic-both':
    case 'mind-map': {
      const centerX = parent.x + parent.width / 2
      const left = children
        .filter((child) => child.x + child.width / 2 < centerX)
        .sort(byY)
      const right = children
        .filter((child) => child.x + child.width / 2 >= centerX)
        .sort(byY)
      return [left, right].filter((partition) => partition.length > 0)
    }
    case 'org-down':
    case 'fishbone':
    case 'timeline':
      return [children.slice().sort(byX)]
    case 'logic-right':
    case 'logic-left':
    case 'bracket':
    default:
      return [children.slice().sort(byY)]
  }
}

function runsFromPartition(
  children: LayoutNode[],
  selected: Set<string>,
): string[][] {
  const groups: string[][] = []
  let current: string[] = []

  for (const child of children) {
    if (selected.has(child.id)) {
      current.push(child.id)
    } else if (current.length > 0) {
      groups.push(current)
      current = []
    }
  }

  if (current.length > 0) groups.push(current)
  return groups
}

export function groupSummarySelection(
  layout: LayoutResult,
  selectedIds: string[],
  structure: Structure,
): string[][] {
  const ids = Array.from(new Set(selectedIds)).filter((id) => layout.byId.has(id))
  if (ids.length === 0) return []

  const selectedByParent = new Map<string | null, Set<string>>()
  const parentOrder: (string | null)[] = []

  for (const id of ids) {
    const node = layout.byId.get(id)
    if (!node) continue
    const parentId = node.parentId
    if (!selectedByParent.has(parentId)) {
      selectedByParent.set(parentId, new Set())
      parentOrder.push(parentId)
    }
    selectedByParent.get(parentId)?.add(id)
  }

  const childrenByParent = new Map<string, LayoutNode[]>()
  for (const node of layout.nodes) {
    if (!node.parentId) continue
    const children = childrenByParent.get(node.parentId) ?? []
    children.push(node)
    childrenByParent.set(node.parentId, children)
  }

  const groups: string[][] = []

  for (const parentId of parentOrder) {
    const selected = selectedByParent.get(parentId) ?? new Set<string>()
    if (!parentId) {
      for (const id of ids) {
        if (selected.has(id)) groups.push([id])
      }
      continue
    }

    const parent = layout.byId.get(parentId)
    const children = childrenByParent.get(parentId) ?? []
    if (!parent || children.length === 0) continue

    for (const partition of partitionsFor(children, structure, parent)) {
      groups.push(...runsFromPartition(partition, selected))
    }
  }

  return groups
}
