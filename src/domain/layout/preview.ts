import { produce } from 'immer'

import { cloneTopicForest } from '@/domain/commands/clipboard'
import { insertNodesToTarget, moveNodesToTarget } from '@/domain/commands/tree'
import { findNode } from '@/domain/model/tree'
import type { MindMapSheet, TopicNode } from '@/domain/model/types'
import type { MindMapTheme } from '@/domain/theme'

import type { DropTarget } from './drop'
import { layoutDocument, type LayoutNode, type LayoutResult } from './logical'

export type DropPreviewMode = 'move' | 'copy'

export interface DropPreview {
  layout: LayoutResult
  ghost: LayoutNode
  target: DropTarget
  mode: DropPreviewMode
}

export interface DropPreviewOptions {
  mode?: DropPreviewMode
}

export function buildDropPreview(
  doc: MindMapSheet,
  theme: MindMapTheme,
  draggedId: string | string[],
  target: DropTarget,
  options: DropPreviewOptions = {},
): DropPreview | null {
  const mode = options.mode ?? 'move'
  const ids = Array.isArray(draggedId) ? draggedId : [draggedId]
  if (ids.length === 0) return null

  if (mode === 'copy') {
    const nodes = ids
      .map((id) => findNode(doc.root, id))
      .filter((node): node is TopicNode => Boolean(node))
    if (nodes.length === 0) return null

    const clones = cloneTopicForest(nodes)
    let inserted = false
    const previewDoc = produce(doc, (draft) => {
      inserted = insertNodesToTarget(draft, clones, target.nodeId, target.mode)
    })

    if (!inserted) return null

    const layout = layoutDocument(previewDoc, theme)
    const ghost = layout.byId.get(clones[0].id)
    if (!ghost) return null

    return { layout, ghost, target, mode }
  }

  let moved = false
  const previewDoc = produce(doc, (draft) => {
    moved = moveNodesToTarget(draft, ids, target.nodeId, target.mode)
  })

  if (!moved) return null

  const layout = layoutDocument(previewDoc, theme)
  const ghost = layout.byId.get(ids[0])
  if (!ghost) return null

  return { layout, ghost, target, mode }
}
