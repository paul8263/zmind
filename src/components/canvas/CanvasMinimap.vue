<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'

import type { LayoutResult, Rect } from '@/domain/layout/logical'

const MAP_WIDTH = 168
const MAP_HEIGHT = 112
const PADDING = 8

const props = defineProps<{
  layout: LayoutResult
  viewport: Rect
  selectedIds: readonly string[]
  dimmedIds?: ReadonlySet<string> | null
  background: string
  label: string
}>()

const emit = defineEmits<{
  navigate: [x: number, y: number]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
let frame: number | null = null
let dragging = false
let projection = { scale: 1, offsetX: 0, offsetY: 0 }

interface StaticSource {
  layout: LayoutResult
  selectedIds: readonly string[]
  dimmedIds: ReadonlySet<string> | null | undefined
  background: string
}

let staticCanvas: HTMLCanvasElement | null = null
let staticSource: StaticSource | null = null
let staticRatio = 0

function scheduleDraw() {
  if (frame !== null) return

  frame = requestAnimationFrame(() => {
    frame = null
    draw()
  })
}

function ensureStaticCanvas(ratio: number): HTMLCanvasElement | null {
  const source = staticSource
  if (
    source &&
    staticCanvas &&
    source.layout === props.layout &&
    source.selectedIds === props.selectedIds &&
    source.dimmedIds === props.dimmedIds &&
    source.background === props.background &&
    staticRatio === ratio
  ) {
    return staticCanvas
  }

  if (!staticCanvas) staticCanvas = document.createElement('canvas')

  const element = staticCanvas
  element.width = MAP_WIDTH * ratio
  element.height = MAP_HEIGHT * ratio
  const context = element.getContext('2d')
  if (!context) return null

  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT)

  context.fillStyle = props.background
  context.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT)

  const bounds = props.layout.bounds
  const scale = Math.min(
    (MAP_WIDTH - PADDING * 2) / Math.max(bounds.width, 1),
    (MAP_HEIGHT - PADDING * 2) / Math.max(bounds.height, 1),
  )
  const offsetX = (MAP_WIDTH - bounds.width * scale) / 2 - bounds.x * scale
  const offsetY = (MAP_HEIGHT - bounds.height * scale) / 2 - bounds.y * scale
  projection = { scale, offsetX, offsetY }

  const selected = new Set(props.selectedIds)
  for (const node of props.layout.nodes) {
    const dimmed = props.dimmedIds?.has(node.id) ?? false
    context.globalAlpha = dimmed ? 0.15 : node.depth === 0 ? 1 : 0.65
    context.fillStyle = selected.has(node.id) ? '#0ea5e9' : node.branchColor
    context.fillRect(
      node.x * scale + offsetX,
      node.y * scale + offsetY,
      Math.max(1, node.width * scale),
      Math.max(1, node.height * scale),
    )
  }

  context.globalAlpha = 1
  staticSource = {
    layout: props.layout,
    selectedIds: props.selectedIds,
    dimmedIds: props.dimmedIds,
    background: props.background,
  }
  staticRatio = ratio
  return element
}

function draw() {
  const element = canvasRef.value
  if (!element) return

  const context = element.getContext('2d')
  if (!context) return

  const ratio = window.devicePixelRatio || 1
  const width = MAP_WIDTH * ratio
  const height = MAP_HEIGHT * ratio
  if (element.width !== width || element.height !== height) {
    element.width = width
    element.height = height
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT)

  // The node layer only changes when the layout, selection or theme changes.
  // Panning and zooming only redraw the viewport rectangle on top of it.
  const staticLayer = ensureStaticCanvas(ratio)
  if (!staticLayer) return
  context.drawImage(staticLayer, 0, 0, MAP_WIDTH, MAP_HEIGHT)

  const scale = projection.scale
  const offsetX = projection.offsetX
  const offsetY = projection.offsetY
  const viewportX = props.viewport.x * scale + offsetX
  const viewportY = props.viewport.y * scale + offsetY
  const viewportWidth = Math.max(1, props.viewport.width * scale)
  const viewportHeight = Math.max(1, props.viewport.height * scale)

  context.fillStyle = 'rgba(14, 165, 233, 0.12)'
  context.fillRect(viewportX, viewportY, viewportWidth, viewportHeight)
  context.strokeStyle = '#0ea5e9'
  context.lineWidth = 1
  context.strokeRect(viewportX, viewportY, viewportWidth, viewportHeight)
}

function navigate(event: PointerEvent) {
  const element = canvasRef.value
  if (!element) return

  if (!ensureStaticCanvas(window.devicePixelRatio || 1)) return

  const rect = element.getBoundingClientRect()
  if (!rect.width || !rect.height) return

  const mapX = ((event.clientX - rect.left) / rect.width) * MAP_WIDTH
  const mapY = ((event.clientY - rect.top) / rect.height) * MAP_HEIGHT
  emit(
    'navigate',
    (mapX - projection.offsetX) / projection.scale,
    (mapY - projection.offsetY) / projection.scale,
  )
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return

  dragging = true
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  navigate(event)
}

function onPointerMove(event: PointerEvent) {
  if (dragging) navigate(event)
}

function onPointerUp(event: PointerEvent) {
  dragging = false
  ;(event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId)
}

watchEffect(() => {
  void props.layout
  void props.viewport
  void props.selectedIds
  void props.dimmedIds
  void props.background
  scheduleDraw()
})

onMounted(scheduleDraw)

onBeforeUnmount(() => {
  if (frame !== null) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    class="overflow-hidden rounded-lg border border-border bg-card/90 shadow-sm backdrop-blur"
    data-canvas-minimap
  >
    <canvas
      ref="canvasRef"
      class="block h-[112px] w-[168px] cursor-crosshair touch-none"
      :aria-label="label"
      @pointerdown.stop.prevent="onPointerDown"
      @pointermove.stop="onPointerMove"
      @pointerup.stop="onPointerUp"
      @pointercancel.stop="onPointerUp"
    />
  </div>
</template>
