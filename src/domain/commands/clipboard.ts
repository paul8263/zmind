import { createId } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'

function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item)) as T

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      result[key] = cloneJson(item)
    }
    return result as T
  }

  return value
}

function cloneNode(node: TopicNode, makeId: (() => string) | null, isRoot: boolean): TopicNode {
  const copy: TopicNode = {
    id: makeId ? makeId() : node.id,
    title: node.title,
    ...(node.titleRuns ? { titleRuns: cloneJson(node.titleRuns) } : {}),
    children: node.children.map((child) => cloneNode(child, makeId, false)),
    collapsed: isRoot && makeId ? false : node.collapsed,
  }

  if (node.style) copy.style = cloneJson(node.style)
  if (node.notes !== undefined) copy.notes = node.notes
  if (node.markers) copy.markers = cloneJson(node.markers)
  if (node.hyperlink !== undefined) copy.hyperlink = node.hyperlink
  if (node.image) copy.image = cloneJson(node.image)
  if (node.layout) copy.layout = cloneJson(node.layout)
  if (node.meta) copy.meta = cloneJson(node.meta)

  return copy
}

/** Deep copy that keeps the original ids. Used for clipboard snapshots. */
export function snapshotTopicForest(nodes: TopicNode[]): TopicNode[] {
  return nodes.map((node) => cloneNode(node, null, false))
}

/** Deep copy with fresh ids. The copied roots are always expanded. */
export function cloneTopicForest(
  nodes: TopicNode[],
  makeId: () => string = () => createId(),
): TopicNode[] {
  return nodes.map((node) => cloneNode(node, makeId, true))
}

export function insertTopicForest(
  draft: MindMapSheet,
  parentId: string,
  index: number,
  nodes: TopicNode[],
): number {
  const parent = findNode(draft.root, parentId)
  if (!parent) return 0

  const target = Math.max(0, Math.min(index, parent.children.length))
  parent.children.splice(target, 0, ...nodes)
  parent.collapsed = false
  return nodes.length
}

export function outlineText(nodes: TopicNode[], fallbackTitle: string): string {
  const lines: string[] = []

  const walk = (items: TopicNode[], depth: number) => {
    for (const node of items) {
      const title = node.title.trim() || fallbackTitle
      lines.push(`${'\t'.repeat(depth)}${title.replace(/\r?\n/g, ' ')}`)
      walk(node.children, depth + 1)
    }
  }

  walk(nodes, 0)
  return lines.join('\n')
}

function indentLevel(line: string): number {
  const prefix = line.match(/^[\t ]*/)?.[0] ?? ''
  return Math.floor(prefix.replace(/\t/g, '  ').length / 2)
}

function stripListMarker(line: string): string {
  return line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()
}

export function parseOutlineText(text: string, fallbackTitle: string): TopicNode[] {
  const roots: TopicNode[] = []
  const stack: { level: number; node: TopicNode }[] = []

  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim()) continue

    const level = indentLevel(rawLine)
    const title = stripListMarker(rawLine)
    if (!title) continue

    const node: TopicNode = {
      id: createId(),
      title: title || fallbackTitle,
      children: [],
      collapsed: false,
    }

    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop()
    }

    const parent = stack[stack.length - 1]?.node
    if (parent) parent.children.push(node)
    else roots.push(node)

    stack.push({ level, node })
  }

  return roots
}
