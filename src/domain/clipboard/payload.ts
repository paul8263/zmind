import { snapshotTopicForest } from '@/domain/commands/clipboard'
import type { TopicNode } from '@/domain/model/types'

export const TOPIC_CLIPBOARD_FORMAT = 'zmind/topics'
export const TOPIC_CLIPBOARD_VERSION = 1

export interface TopicClipboardSource {
  workbookId: string
  sheetId: string
}

export interface TopicClipboardPayload {
  format: typeof TOPIC_CLIPBOARD_FORMAT
  version: typeof TOPIC_CLIPBOARD_VERSION
  nodes: TopicNode[]
  assets: Record<string, Uint8Array>
  source: TopicClipboardSource
  copiedAt: string
}

export function createClipboardPayload(
  nodes: TopicNode[],
  source: TopicClipboardSource,
  assets: Record<string, Uint8Array> = {},
): TopicClipboardPayload {
  return {
    format: TOPIC_CLIPBOARD_FORMAT,
    version: TOPIC_CLIPBOARD_VERSION,
    nodes: snapshotTopicForest(nodes),
    assets: { ...assets },
    source: { ...source },
    copiedAt: new Date().toISOString(),
  }
}
