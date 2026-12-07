import type { UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { imageMimeFromPath, imageRefFromProcessed, processImage } from '@/lib/image'
import { isDesktop, readBinaryFile } from '@/lib/fileBridge'
import { useAssetStore } from '@/stores/assets'
import { useDocumentStore } from '@/stores/document'
import { usePresentationStore } from '@/stores/presentation'

const IMAGE_PATTERN = /\.(png|jpe?g|webp|gif)$/i

export function useImageDrop() {
  const docStore = useDocumentStore()
  const assets = useAssetStore()
  let unlisten: UnlistenFn | undefined

  async function start() {
    if (!isDesktop()) return

    try {
      unlisten = await getCurrentWindow().onDragDropEvent(async (event) => {
        if (event.payload.type !== 'drop') return
        if (usePresentationStore().active) return

        const path = event.payload.paths.find((item) => IMAGE_PATTERN.test(item))
        const nodeId = docStore.selectedNodeId
        if (!path || !nodeId) return

        try {
          const buffer = await readBinaryFile(path)
          const processed = await processImage(
            new Uint8Array(buffer),
            imageMimeFromPath(path),
          )
          if (processed.width === 0 || processed.height === 0) return

          const src = await assets.add(processed.bytes, processed.mime)
          docStore.setNodeImage(nodeId, imageRefFromProcessed(src, processed))
        } catch {
          // Ignore unsupported or unreadable dropped files.
        }
      })
    } catch {
      // Drag and drop is optional; the app still works with the image picker.
    }
  }

  function stop() {
    unlisten?.()
    unlisten = undefined
  }

  return { start, stop }
}
