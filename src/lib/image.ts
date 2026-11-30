import type { ImageRef } from '@/domain/model/types'
import { toArrayBuffer } from '@/lib/bytes'

export interface ProcessedImage {
  bytes: Uint8Array
  mime: string
  width: number
  height: number
}

const MAX_EDGE = 1600
const MAX_BYTES = 3 * 1024 * 1024

export function imageMimeFromPath(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase()
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  if (extension === 'webp') return 'image/webp'
  if (extension === 'gif') return 'image/gif'
  return 'image/png'
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load the image'))
    image.src = url
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the image'))
      },
      mime,
      quality,
    )
  })
}

export async function processImage(
  input: Uint8Array,
  mime: string,
): Promise<ProcessedImage> {
  const original: ProcessedImage = {
    bytes: input,
    mime,
    width: 0,
    height: 0,
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') return original
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return original

  const url = URL.createObjectURL(new Blob([toArrayBuffer(input)], { type: mime }))
  try {
    const image = await loadImage(url)
    original.width = image.naturalWidth
    original.height = image.naturalHeight

    const needsResize =
      image.naturalWidth > MAX_EDGE || image.naturalHeight > MAX_EDGE || input.byteLength > MAX_BYTES
    if (!needsResize || mime === 'image/gif') return original

    const scale = Math.min(1, MAX_EDGE / image.naturalWidth, MAX_EDGE / image.naturalHeight)
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return original

    context.drawImage(image, 0, 0, width, height)
    const outputMime = 'image/webp'
    const blob = await canvasToBlob(canvas, outputMime, 0.85)
    const bytes = new Uint8Array(await blob.arrayBuffer())

    return {
      bytes,
      mime: outputMime,
      width,
      height,
    }
  } catch {
    return original
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function imageRefFromProcessed(src: string, image: ProcessedImage): ImageRef {
  return {
    src,
    ...(image.width > 0 ? { width: image.width } : {}),
    ...(image.height > 0 ? { height: image.height } : {}),
  }
}
