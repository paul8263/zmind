import { defineStore } from 'pinia'

import type { MindMapWorkbook, TopicNode } from '@/domain/model/types'
import { toArrayBuffer } from '@/lib/bytes'

export interface AssetEntry {
  bytes: Uint8Array
  mime: string
  url: string
}

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}

function extensionForMime(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/gif') return 'gif'
  return 'png'
}

function mimeForExtension(extension: string): string {
  return MIME_BY_EXTENSION[extension.toLowerCase()] ?? 'image/png'
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

async function hashBytes(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes))
    return Array.from(new Uint8Array(digest))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')
  }

  let hash = 0x811c9dc5
  for (const byte of bytes) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function createObjectUrl(bytes: Uint8Array, mime: string): string {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return URL.createObjectURL(new Blob([toArrayBuffer(bytes)], { type: mime }))
  }
  return `data:${mime};base64,${bytesToBase64(bytes)}`
}

export const useAssetStore = defineStore('assets', {
  state: () => ({
    assets: {} as Record<string, AssetEntry>,
    dataUrls: {} as Record<string, string>,
  }),
  getters: {
    hasAssets: (state) => Object.keys(state.assets).length > 0,
  },
  actions: {
    setAll(assets: Record<string, Uint8Array>) {
      this.clear()
      this.merge(assets)
    },
    merge(assets: Record<string, Uint8Array>) {
      for (const [src, bytes] of Object.entries(assets)) {
        if (!src.startsWith('asset:') || bytes.length === 0 || this.assets[src]) continue
        const extension = src.split('.').pop() ?? 'png'
        const mime = mimeForExtension(extension)
        this.assets[src] = { bytes, mime, url: createObjectUrl(bytes, mime) }
      }
    },
    async add(bytes: Uint8Array, mime: string): Promise<string> {
      const extension = extensionForMime(mime)
      const hash = await hashBytes(bytes)
      const src = `asset:${hash}.${extension}`
      if (!this.assets[src]) {
        this.assets[src] = { bytes, mime, url: createObjectUrl(bytes, mime) }
      }
      return src
    },
    resolve(src: string | undefined): string {
      if (!src) return ''
      if (!src.startsWith('asset:')) return src
      return this.assets[src]?.url ?? ''
    },
    dataUrl(src: string | undefined): string {
      if (!src) return ''
      if (!src.startsWith('asset:')) return src

      const cached = this.dataUrls[src]
      if (cached) return cached

      const entry = this.assets[src]
      if (!entry) return ''
      const url = `data:${entry.mime};base64,${bytesToBase64(entry.bytes)}`
      this.dataUrls[src] = url
      return url
    },
    collect(workbook: MindMapWorkbook): Record<string, Uint8Array> {
      const result: Record<string, Uint8Array> = {}
      const visit = (node: TopicNode) => {
        const src = node.image?.src
        if (src?.startsWith('asset:')) {
          const entry = this.assets[src]
          if (entry) result[src] = entry.bytes
        }
        for (const child of node.children) visit(child)
      }

      for (const sheet of workbook.sheets) visit(sheet.root)
      return result
    },
    clear() {
      for (const entry of Object.values(this.assets)) {
        if (
          entry.url.startsWith('blob:') &&
          typeof URL !== 'undefined' &&
          typeof URL.revokeObjectURL === 'function'
        ) {
          URL.revokeObjectURL(entry.url)
        }
      }
      this.assets = {}
      this.dataUrls = {}
    },
  },
})
