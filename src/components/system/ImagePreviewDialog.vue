<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useI18n } from '@/i18n'
import { useAssetStore } from '@/stores/assets'
import { useUiStore } from '@/stores/ui'

const MIN_SCALE = 1
const MAX_SCALE = 8
const VISIBLE_EDGE = 64

interface PanState {
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
}

const uiStore = useUiStore()
const assets = useAssetStore()
const { t } = useI18n()

const closeButton = ref<HTMLButtonElement | null>(null)
const stage = ref<HTMLDivElement | null>(null)
const imageElement = ref<HTMLImageElement | null>(null)
const scale = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const panning = ref(false)
let pan: PanState | null = null
let restoreFocus: HTMLElement | null = null

const image = computed(() => uiStore.imagePreview)
const src = computed(() => assets.resolve(image.value?.src))
const zoomPercent = computed(() => Math.round(scale.value * 100))
const imageStyle = computed(() => ({
  transform: `translate3d(${offsetX.value}px, ${offsetY.value}px, 0) scale(${scale.value})`,
}))

function close() {
  uiStore.closeImagePreview()
}

function resetView() {
  scale.value = 1
  offsetX.value = 0
  offsetY.value = 0
}

function clampOffsets() {
  const stageElement = stage.value
  const element = imageElement.value
  if (!stageElement || !element) return

  const width = element.offsetWidth * scale.value
  const height = element.offsetHeight * scale.value
  const maxX = Math.max(0, (width + stageElement.clientWidth) / 2 - VISIBLE_EDGE)
  const maxY = Math.max(0, (height + stageElement.clientHeight) / 2 - VISIBLE_EDGE)

  offsetX.value = Math.min(maxX, Math.max(-maxX, offsetX.value))
  offsetY.value = Math.min(maxY, Math.max(-maxY, offsetY.value))
}

function onWheel(event: WheelEvent) {
  const stageElement = stage.value
  if (!stageElement) return

  const nextScale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, scale.value * Math.exp(-event.deltaY * 0.0015)),
  )
  if (nextScale === scale.value) return

  const rect = stageElement.getBoundingClientRect()
  const dx = event.clientX - (rect.left + rect.width / 2)
  const dy = event.clientY - (rect.top + rect.height / 2)
  const ratio = nextScale / scale.value

  offsetX.value = dx - ratio * (dx - offsetX.value)
  offsetY.value = dy - ratio * (dy - offsetY.value)
  scale.value = nextScale
  clampOffsets()
}

function startPan(event: PointerEvent) {
  if (event.button !== 0) return

  pan = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: offsetX.value,
    offsetY: offsetY.value,
  }
  panning.value = true

  const target = event.currentTarget as HTMLImageElement
  if (event.pointerId !== undefined) target.setPointerCapture?.(event.pointerId)
  event.preventDefault()
}

function movePan(event: PointerEvent) {
  if (!pan || pan.pointerId !== event.pointerId) return

  offsetX.value = pan.offsetX + event.clientX - pan.startX
  offsetY.value = pan.offsetY + event.clientY - pan.startY
  clampOffsets()
}

function endPan(event: PointerEvent) {
  if (!pan || pan.pointerId !== event.pointerId) return

  const target = event.currentTarget as HTMLImageElement
  if (event.pointerId !== undefined && target.hasPointerCapture?.(event.pointerId)) {
    target.releasePointerCapture(event.pointerId)
  }
  pan = null
  panning.value = false
}

function onWindowKeydown(event: KeyboardEvent) {
  if (!uiStore.imagePreview || event.key !== 'Escape') return

  event.preventDefault()
  event.stopPropagation()
  close()
}

watch(
  () => uiStore.imagePreview,
  async (value) => {
    if (value) {
      resetView()
      restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      closeButton.value?.focus()
      return
    }

    resetView()
    restoreFocus?.focus({ preventScroll: true })
    restoreFocus = null
  },
  { immediate: true },
)

onMounted(() => window.addEventListener('keydown', onWindowKeydown, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onWindowKeydown, true))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="image && src"
      class="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm"
      data-image-preview-dialog
      role="dialog"
      aria-modal="true"
      :aria-label="t('image.preview')"
      @wheel.stop.prevent="onWheel"
      @keydown.stop
    >
      <div
        ref="stage"
        class="flex h-full w-full items-center justify-center overflow-hidden p-6"
        data-image-preview-stage
        @pointerdown.self="close"
      >
        <img
          ref="imageElement"
          :src="src"
          class="max-h-full max-w-full touch-none object-contain shadow-2xl will-change-transform select-none"
          :class="panning ? 'cursor-grabbing' : 'cursor-grab'"
          :style="imageStyle"
          alt=""
          draggable="false"
          data-image-preview-image
          @pointerdown="startPan"
          @pointermove="movePan"
          @pointerup="endPan"
          @pointercancel="endPan"
          @dblclick.stop="resetView"
        />
      </div>

      <button
        ref="closeButton"
        type="button"
        class="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full border border-white/20 bg-slate-900/70 text-white/80 shadow-lg hover:bg-slate-800 hover:text-white"
        :title="t('image.close')"
        :aria-label="t('image.close')"
        data-image-preview-close
        @click="close"
      >
        <X class="size-4" />
      </button>

      <p
        class="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/70 px-3 py-1 text-center text-[11px] whitespace-nowrap text-white/60"
      >
        {{ zoomPercent }}%<template v-if="image.width && image.height">
          · {{ t('image.size', { width: image.width, height: image.height }) }}</template
        >
        <span class="hidden sm:inline"> · {{ t('image.previewControls') }}</span>
      </p>
    </div>
  </Teleport>
</template>
