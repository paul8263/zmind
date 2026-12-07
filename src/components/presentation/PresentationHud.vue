<script setup lang="ts">
import { ChevronLeft, ChevronRight, Download, Layers, MousePointer2, X } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { useExportStore } from '@/stores/export'
import { usePresentationStore } from '@/stores/presentation'

const presentationStore = usePresentationStore()
const exportStore = useExportStore()
const { t } = useI18n()

const visible = ref(true)
const hintVisible = ref(true)
let hideTimer: ReturnType<typeof setTimeout> | null = null
let hintTimer: ReturnType<typeof setTimeout> | null = null

const stepTitle = computed(
  () => presentationStore.activeNode?.title || t('topic.untitled'),
)
const levelLabel = computed(() =>
  presentationStore.activeDepth === 0
    ? t('presentation.root')
    : t('presentation.level', { depth: presentationStore.activeDepth }),
)
const focusLabel = computed(() => {
  if (presentationStore.focusCount < 2) return ''
  return t('presentation.focus', {
    current: presentationStore.activeNodeIndex + 1,
    total: presentationStore.focusCount,
  })
})
const progress = computed(() => {
  if (presentationStore.totalSteps <= 1) return 100
  return ((presentationStore.stepIndex + 1) / presentationStore.totalSteps) * 100
})

function scheduleHide() {
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    visible.value = false
    hideTimer = null
  }, 3500)
}

function revealControls() {
  visible.value = true
  scheduleHide()
}

function onPointerMove() {
  revealControls()
}

function onKeyDown(event: KeyboardEvent) {
  if (!presentationStore.active || event.isComposing) return

  const key = event.key
  const lower = key.toLowerCase()

  if (event.repeat && (key === 'Escape' || lower === 'l')) return

  if (
    (key === ' ' || key === 'Enter') &&
    event.target instanceof HTMLElement &&
    event.target.closest('button, a, input, textarea, select')
  ) {
    return
  }

  if (key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    if (presentationStore.laserActive) presentationStore.setLaser(false)
    else void presentationStore.stop()
    return
  }

  if (key === 'F5') {
    event.preventDefault()
    event.stopPropagation()
    if (event.shiftKey) void presentationStore.stop()
    return
  }

  if (key === 'ArrowRight' || key === ' ' || key === 'PageDown') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.next()
    revealControls()
    return
  }

  if (key === 'ArrowLeft' || key === 'PageUp') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.prev()
    revealControls()
    return
  }

  if (key === 'ArrowDown') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.nextNode()
    revealControls()
    return
  }

  if (key === 'ArrowUp') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.prevNode()
    revealControls()
    return
  }

  if (key === 'Home') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.restart()
    revealControls()
    return
  }

  if (lower === 'l') {
    event.preventDefault()
    event.stopPropagation()
    presentationStore.toggleLaser()
    revealControls()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('pointermove', onPointerMove)
  scheduleHide()
  hintTimer = setTimeout(() => {
    hintVisible.value = false
    hintTimer = null
  }, 5000)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown, true)
  window.removeEventListener('pointermove', onPointerMove)
  if (hideTimer) clearTimeout(hideTimer)
  if (hintTimer) clearTimeout(hintTimer)
})
</script>

<template>
  <Teleport to="body">
    <div
      class="pointer-events-none fixed inset-0 z-40 select-none"
      data-presentation-hud
      :data-presentation-step="presentationStore.stepIndex"
      :data-presentation-total="presentationStore.totalSteps"
      :data-presentation-active-node="presentationStore.activeNodeId ?? undefined"
    >
      <div
        class="absolute top-0 right-0 left-0 flex items-start justify-between gap-4 p-4 transition-opacity duration-200"
        :class="visible ? 'opacity-100' : 'opacity-0'"
      >
        <div class="max-w-[60%] rounded-lg bg-black/55 px-3 py-2 text-white shadow-lg backdrop-blur">
          <p class="truncate text-xs font-medium" data-presentation-title>{{ stepTitle }}</p>
          <p class="mt-0.5 truncate text-[10px] text-white/70">
            {{ levelLabel }}<span v-if="focusLabel"> · {{ focusLabel }}</span>
          </p>
        </div>
        <div
          class="rounded-lg bg-black/55 px-3 py-1.5 text-xs text-white/80 shadow-lg tabular-nums backdrop-blur"
          aria-live="polite"
        >
          {{ t('presentation.step', {
            current: presentationStore.stepIndex + 1,
            total: presentationStore.totalSteps,
          }) }}
        </div>
      </div>

      <div class="absolute right-0 bottom-0 left-0 h-1 bg-black/20">
        <div
          class="h-full bg-sky-400 transition-[width] duration-300"
          :style="{ width: `${progress}%` }"
        ></div>
      </div>

      <div
        v-if="presentationStore.fullscreenError"
        class="absolute top-16 left-1/2 -translate-x-1/2 rounded-md bg-red-500/85 px-3 py-1.5 text-[11px] text-white shadow-lg backdrop-blur"
        data-presentation-fullscreen-error
      >
        {{ t('presentation.fullscreenError') }}
      </div>

      <div
        class="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-white/10 bg-black/65 p-1.5 text-white shadow-2xl backdrop-blur transition-opacity duration-200"
        :class="visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'"
        data-presentation-controls
      >
        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :disabled="!presentationStore.canPrev"
          :aria-label="t('presentation.prev')"
          :title="t('presentation.prev')"
          data-presentation-prev
          @click="presentationStore.prev()"
        >
          <ChevronLeft />
        </Button>
        <span class="w-16 text-center text-xs tabular-nums">
          {{ presentationStore.stepIndex + 1 }} / {{ presentationStore.totalSteps }}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :disabled="!presentationStore.canNext"
          :aria-label="t('presentation.next')"
          :title="t('presentation.next')"
          data-presentation-next
          @click="presentationStore.next()"
        >
          <ChevronRight />
        </Button>

        <span class="mx-1 h-5 w-px bg-white/20"></span>

        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :class="{ 'bg-sky-500/30 text-sky-200': presentationStore.keepExpanded }"
          :aria-label="t('presentation.keepExpanded')"
          :title="t('presentation.keepExpanded')"
          :aria-pressed="presentationStore.keepExpanded"
          data-presentation-keep-expanded
          @click="presentationStore.toggleKeepExpanded()"
        >
          <Layers />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :class="{ 'bg-red-500/30 text-red-200': presentationStore.laserActive }"
          :aria-label="
            presentationStore.laserActive ? t('presentation.laserOn') : t('presentation.laserOff')
          "
          :title="
            presentationStore.laserActive ? t('presentation.laserOn') : t('presentation.laserOff')
          "
          :aria-pressed="presentationStore.laserActive"
          data-presentation-laser
          @click="presentationStore.toggleLaser()"
        >
          <MousePointer2 />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :aria-label="t('presentation.exportOutline')"
          :title="t('presentation.exportOutline')"
          data-presentation-export
          @click="exportStore.exportPresentationOutline(presentationStore.exportSteps)"
        >
          <Download />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          class="cursor-pointer text-white hover:bg-white/15 hover:text-white"
          :aria-label="t('presentation.exit')"
          :title="t('presentation.exit')"
          data-presentation-exit
          @click="presentationStore.stop()"
        >
          <X />
        </Button>
      </div>

      <div
        v-if="hintVisible"
        class="absolute bottom-20 left-1/2 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-md bg-black/55 px-3 py-1 text-center text-[11px] leading-relaxed text-white/75 backdrop-blur"
        data-presentation-hint
      >
        {{ t('presentation.hint') }}
      </div>
    </div>
  </Teleport>
</template>
