import {
  cloneTopicForest,
  outlineText,
  parseOutlineText,
} from '@/domain/commands/clipboard'
import { findNode } from '@/domain/model/tree'
import type { TopicNode } from '@/domain/model/types'
import { translate } from '@/i18n'
import { readClipboardText, writeClipboardText } from '@/lib/clipboard'
import { useClipboardStore } from '@/stores/clipboard'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

let clipboardWriteToken = 0

export function useNodeClipboard() {
  const docStore = useDocumentStore()
  const clipboardStore = useClipboardStore()
  const uiStore = useUiStore()

  function untitled(): string {
    return translate(uiStore.locale, 'topic.untitled')
  }

  function copy(nodeId?: string): boolean {
    const id = nodeId ?? docStore.selectedNodeId
    if (!id || id === docStore.doc.root.id) return false

    const node = findNode(docStore.doc.root, id)
    if (!node) return false

    clipboardStore.remember([node], {
      workbookId: docStore.workbook.id,
      sheetId: docStore.doc.id,
    })

    const text = outlineText([node], untitled())
    const token = ++clipboardWriteToken
    clipboardStore.setLastPlainText(null)
    void writeClipboardText(text).then((ok) => {
      if (ok && clipboardWriteToken === token) clipboardStore.setLastPlainText(text)
    })

    return true
  }

  function cut(nodeId?: string): boolean {
    const id = nodeId ?? docStore.selectedNodeId
    if (!id || id === docStore.doc.root.id) return false
    if (!copy(id)) return false

    docStore.remove(id)
    return true
  }

  async function paste(targetId?: string): Promise<boolean> {
    const target = targetId ?? docStore.selectedNodeId ?? docStore.doc.root.id
    const payload = clipboardStore.payload
    const systemText = await readClipboardText()

    let nodes: TopicNode[] = []
    const useStructured =
      payload &&
      (systemText === null ||
        clipboardStore.lastPlainText === null ||
        systemText === clipboardStore.lastPlainText)

    if (useStructured) {
      nodes = cloneTopicForest(payload.nodes)
    } else if (systemText !== null) {
      nodes = parseOutlineText(systemText, untitled())
    } else if (payload) {
      nodes = cloneTopicForest(payload.nodes)
    }

    if (nodes.length === 0) return false
    return docStore.pasteTopicForest(nodes, target)
  }

  function duplicate(nodeId?: string): boolean {
    return docStore.duplicateNode(nodeId)
  }

  function copyInto(sourceId: string, parentId: string, index: number): boolean {
    return docStore.duplicateInto(sourceId, parentId, index)
  }

  return { copy, cut, paste, duplicate, copyInto }
}
