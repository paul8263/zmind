import { produce } from 'immer'

import { cloneTopicForest, insertTopicForest } from '@/domain/commands/clipboard'
import { moveNode } from '@/domain/commands/tree'
import { findNode } from '@/domain/model/tree'
import type { MindMapSheet } from '@/domain/model/types'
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
  draggedId: string,
  target: DropTarget,
  options: DropPreviewOptions = {},
): DropPreview | null {
  const mode = options.mode ?? 'move'

  if (mode === 'copy') {
    const node = findNode(doc.root, draggedId)
    if (!node) return null

    const clone = cloneTopicForest([node])[0]
    let inserted = 0
    const previewDoc = produce(doc, (draft) => {
      inserted = insertTopicForest(draft, target.newParentId, target.index, [clone])
    })

    if (!inserted) return null

    const layout = layoutDocument(previewDoc, theme)
    const ghost = layout.byId.get(clone.id)
    if (!ghost) return null

    return { layout, ghost, target, mode }
  }

  let moved = false
  const previewDoc = produce(doc, (draft) => {
    moved = moveNode(draft, draggedId, target.newParentId, target.index)
  })

  if (!moved) return null

  const layout = layoutDocument(previewDoc, theme)
  const ghost = layout.byId.get(draggedId)
  if (!ghost) return null

  return { layout, ghost, target, mode }
}
