import type { MarkerType, MindMapSheet, TopicNode } from '@/domain/model/types'

export type FocusMode = 'branch' | 'filter'
export type FocusDisplay = 'dim' | 'hide'

export interface FocusFilters {
  markerTypes: readonly MarkerType[]
  priorities: readonly string[]
  progress: readonly string[]
}

export interface FocusOptions {
  mode: FocusMode
  branchIds: readonly string[]
  filters: FocusFilters
}

function matchesFilters(node: TopicNode, filters: FocusFilters): boolean {
  const markers = node.markers ?? []

  if (
    filters.markerTypes.length > 0 &&
    !markers.some((marker) => filters.markerTypes.includes(marker.type))
  ) {
    return false
  }

  if (
    filters.priorities.length > 0 &&
    !markers.some(
      (marker) =>
        marker.type === 'priority' && filters.priorities.includes(marker.value ?? ''),
    )
  ) {
    return false
  }

  if (
    filters.progress.length > 0 &&
    !markers.some(
      (marker) => marker.type === 'progress' && filters.progress.includes(marker.value ?? ''),
    )
  ) {
    return false
  }

  return true
}

export function resolveFocusIds(root: TopicNode, options: FocusOptions): Set<string> {
  const ids = new Set<string>()
  const nodes: TopicNode[] = []
  const parentById = new Map<string, string | null>()

  const walk = (node: TopicNode, parentId: string | null) => {
    nodes.push(node)
    parentById.set(node.id, parentId)
    for (const child of node.children) walk(child, node.id)
  }
  walk(root, null)

  const addAncestors = (id: string) => {
    let parentId = parentById.get(id) ?? null
    while (parentId) {
      ids.add(parentId)
      parentId = parentById.get(parentId) ?? null
    }
  }

  const addSubtree = (node: TopicNode) => {
    ids.add(node.id)
    for (const child of node.children) addSubtree(child)
  }

  if (options.mode === 'branch') {
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const branchIds = options.branchIds.length > 0 ? options.branchIds : [root.id]

    for (const id of branchIds) {
      const node = nodeById.get(id)
      if (!node) continue
      addSubtree(node)
      addAncestors(id)
    }

    return ids
  }

  const { markerTypes, priorities, progress } = options.filters
  const hasFilters =
    markerTypes.length > 0 || priorities.length > 0 || progress.length > 0

  if (!hasFilters) {
    for (const node of nodes) ids.add(node.id)
    return ids
  }

  for (const node of nodes) {
    if (!matchesFilters(node, options.filters)) continue
    addSubtree(node)
    addAncestors(node.id)
  }

  return ids
}

export function buildFocusSheet(
  sheet: MindMapSheet,
  ids: ReadonlySet<string>,
  compact: boolean,
): MindMapSheet {
  const cloneNode = (node: TopicNode): TopicNode | null => {
    if (compact && !ids.has(node.id)) return null

    const children = node.children
      .map(cloneNode)
      .filter((child): child is TopicNode => child !== null)

    return {
      ...node,
      children,
      collapsed: ids.has(node.id) ? false : node.collapsed,
    }
  }

  if (ids.size === 0) {
    return {
      ...sheet,
      root: { ...sheet.root, children: [], collapsed: true },
      relationships: [],
      boundaries: [],
      summaries: [],
    }
  }

  const root = cloneNode(sheet.root) ?? { ...sheet.root, children: [], collapsed: true }

  return {
    ...sheet,
    root,
    relationships: compact
      ? sheet.relationships.filter(
          (relationship) => ids.has(relationship.fromId) && ids.has(relationship.toId),
        )
      : sheet.relationships,
    boundaries: compact
      ? sheet.boundaries.filter((boundary) => boundary.nodeIds.every((id) => ids.has(id)))
      : sheet.boundaries,
    summaries: compact
      ? sheet.summaries.filter((summary) => summary.nodeIds.every((id) => ids.has(id)))
      : sheet.summaries,
  }
}
