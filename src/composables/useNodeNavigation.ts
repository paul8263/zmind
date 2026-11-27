import { openUrl } from '@tauri-apps/plugin-opener'

import { parseHyperlink } from '@/domain/links'
import { findNode } from '@/domain/model/tree'
import { isDesktop } from '@/lib/fileBridge'
import { useDocumentStore } from '@/stores/document'

export type OpenLinkResult = 'opened' | 'node' | 'missing' | 'invalid' | 'error'

export function useNodeNavigation() {
  const docStore = useDocumentStore()

  function goToNode(sheetId: string, nodeId: string): boolean {
    const sheet = docStore.findSheet(sheetId)
    if (!sheet || !findNode(sheet.root, nodeId)) return false

    if (docStore.activeSheetId !== sheetId) docStore.switchSheet(sheetId)
    docStore.revealNode(nodeId)
    docStore.select(nodeId)
    return true
  }

  async function openLink(value: string | null | undefined): Promise<OpenLinkResult> {
    const parsed = parseHyperlink(value)
    if (parsed.kind === 'invalid') return 'invalid'

    if (parsed.kind === 'node') {
      return goToNode(parsed.sheetId, parsed.nodeId) ? 'node' : 'missing'
    }

    try {
      if (isDesktop()) await openUrl(parsed.url)
      else window.open(parsed.url, '_blank', 'noopener,noreferrer')

      return 'opened'
    } catch {
      return 'error'
    }
  }

  return { goToNode, openLink }
}
