import type { Marker, MindMapSheet, TopicNode } from '@/domain/model/types'

function escapeMarkdownTitle(title: string, fallback: string): string {
  const value = title.trim() || fallback
  return value.replace(/\r?\n/g, '<br>')
}

export function documentToMarkdown(
  doc: MindMapSheet,
  fallbackTitle = 'Untitled',
  markerText?: (marker: Marker) => string,
): string {
  const lines = [`# ${escapeMarkdownTitle(doc.root.title, fallbackTitle)}`]

  const walk = (nodes: TopicNode[], depth: number) => {
    for (const node of nodes) {
      const indent = '  '.repeat(depth)
      const markers =
        markerText && node.markers?.length
          ? `  ${node.markers.map((marker) => `[${markerText(marker)}]`).join(' ')}`
          : ''
      const hyperlink = node.hyperlink?.trim() ? ` [↗](<${node.hyperlink.trim()}>)` : ''
      lines.push(`${indent}- ${escapeMarkdownTitle(node.title, fallbackTitle)}${markers}${hyperlink}`)

      if (node.notes?.trim()) {
        for (const line of node.notes.trim().split(/\r?\n/)) {
          lines.push(`${indent}  > ${line}`)
        }
      }

      walk(node.children, depth + 1)
    }
  }

  walk(doc.root.children, 0)
  return `${lines.join('\n')}\n`
}
