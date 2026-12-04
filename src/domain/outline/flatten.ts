import type { TopicNode } from '@/domain/model/types'
import type { TextRange } from '@/domain/search/search'
import { searchTopicTree } from '@/domain/search/search'

export interface OutlineRow {
  id: string
  node: TopicNode
  depth: number
  parentId: string | null
  hasChildren: boolean
  collapsed: boolean
  matched: boolean
  titleRanges: TextRange[]
  numberLabel?: string
}

export interface OutlineFilterOptions {
  query?: string
  markerLabel?: (marker: NonNullable<TopicNode['markers']>[number]) => string
  numbering?: ReadonlyMap<string, string>
}

export function flattenOutline(
  root: TopicNode,
  options: OutlineFilterOptions = {},
): OutlineRow[] {
  const query = options.query?.trim() ?? ''
  const matches = query
    ? searchTopicTree(root, query, { markerLabel: options.markerLabel })
    : []
  const matchById = new Map(matches.map((match) => [match.nodeId, match]))
  const hasMatch = new Map<string, boolean>()
  const rows: OutlineRow[] = []

  const computeHasMatch = (node: TopicNode): boolean => {
    let result = matchById.has(node.id)
    for (const child of node.children) {
      if (computeHasMatch(child)) result = true
    }
    hasMatch.set(node.id, result)
    return result
  }

  computeHasMatch(root)

  const walk = (node: TopicNode, depth: number, parentId: string | null) => {
    if (query && !hasMatch.get(node.id)) return

    const match = matchById.get(node.id)
    rows.push({
      id: node.id,
      node,
      depth,
      parentId,
      hasChildren: node.children.length > 0,
      collapsed: node.collapsed,
      matched: Boolean(match),
      titleRanges: match?.titleRanges ?? [],
      numberLabel: options.numbering?.get(node.id),
    })

    if (!query && node.collapsed) return
    for (const child of node.children) walk(child, depth + 1, node.id)
  }

  walk(root, 0, null)
  return rows
}
