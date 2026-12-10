import { cloneTopicForest, outlineText, parseOutlineText } from '@/domain/commands/clipboard'
import type { PlacementMode } from '@/domain/commands/tree'
import { findNode } from '@/domain/model/tree'
import type { TopicNode } from '@/domain/model/types'
import { translate } from '@/i18n'
import { nodesToHtml, parseHtmlToTopics } from '@/domain/clipboard/html'
import { readClipboardHtml, readClipboardText, writeClipboardContent } from '@/lib/clipboard'
import { useAssetStore } from '@/stores/assets'
import { useClipboardStore } from '@/stores/clipboard'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

let clipboardWriteToken = 0

export function useNodeClipboard() {
  const docStore = useDocumentStore()
  const clipboardStore = useClipboardStore()
  const assetStore = useAssetStore()
  const uiStore = useUiStore()

  function untitled(): string {
    return translate(uiStore.locale, 'topic.untitled')
  }

  function collectAssets(nodes: TopicNode[]): Record<string, Uint8Array> {
    const assets: Record<string, Uint8Array> = {}

    const visit = (node: TopicNode) => {
      const src = node.image?.src
      if (src?.startsWith('asset:')) {
        const entry = assetStore.assets[src]
        if (entry) assets[src] = entry.bytes
      }
      for (const child of node.children) visit(child)
    }

    for (const node of nodes) visit(node)
    return assets
  }

  function topicIds(nodeId?: string): string[] {
    const ids = nodeId ? [nodeId] : docStore.selectedNodeIds
    return ids.filter((id) => id !== docStore.doc.root.id && findNode(docStore.doc.root, id))
  }

  function copy(nodeId?: string): boolean {
    const ids = topicIds(nodeId)
    if (ids.length === 0) return false

    const nodes = ids
      .map((id) => findNode(docStore.doc.root, id))
      .filter((node): node is TopicNode => Boolean(node))
    if (nodes.length === 0) return false

    clipboardStore.remember(
      nodes,
      {
        workbookId: docStore.workbook.id,
        sheetId: docStore.doc.id,
      },
      collectAssets(nodes),
    )

    const text = outlineText(nodes, untitled())
    const html = nodesToHtml(nodes, untitled())
    const token = ++clipboardWriteToken
    clipboardStore.setLastPlainText(null)
    void writeClipboardContent(text, html).then((ok) => {
      if (ok && clipboardWriteToken === token) clipboardStore.setLastPlainText(text)
    })

    return true
  }

  function cut(nodeId?: string): boolean {
    const ids = topicIds(nodeId)
    if (ids.length === 0) return false
    if (!copy(nodeId)) return false

    docStore.removeSelected(ids)
    return true
  }

  async function paste(targetId?: string): Promise<boolean> {
    const target = targetId ?? docStore.selectedNodeId ?? docStore.doc.root.id
    const payload = clipboardStore.payload
    const [systemText, systemHtml] = await Promise.all([readClipboardText(), readClipboardHtml()])

    let nodes: TopicNode[] = []
    const useStructured =
      payload &&
      (systemText === null ||
        clipboardStore.lastPlainText === null ||
        systemText === clipboardStore.lastPlainText)

    if (useStructured) {
      nodes = cloneTopicForest(payload.nodes)
    } else if (systemHtml) {
      nodes = parseHtmlToTopics(systemHtml, untitled())
    }

    if (nodes.length === 0 && systemText !== null) {
      nodes = parseOutlineText(systemText, untitled())
    }
    if (nodes.length === 0 && payload) {
      nodes = cloneTopicForest(payload.nodes)
    }

    if (nodes.length === 0) return false
    if (payload?.assets) assetStore.merge(payload.assets)
    return docStore.pasteTopicForest(nodes, target)
  }

  function duplicate(nodeId?: string): boolean {
    return docStore.duplicateNodes(nodeId ? [nodeId] : topicIds())
  }

  function copyInto(sourceId: string, parentId: string, index: number): boolean {
    return docStore.duplicateManyInto([sourceId], parentId, index)
  }

  function copyManyInto(sourceIds: string[], parentId: string, index: number): boolean {
    return docStore.duplicateManyInto(sourceIds, parentId, index)
  }

  function copyManyToTarget(sourceIds: string[], targetId: string, mode: PlacementMode): boolean {
    return docStore.duplicateManyToTarget(sourceIds, targetId, mode)
  }

  return { copy, cut, paste, duplicate, copyInto, copyManyInto, copyManyToTarget }
}
