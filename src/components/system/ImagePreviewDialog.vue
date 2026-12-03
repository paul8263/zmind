<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useI18n } from '@/i18n'
import { useAssetStore } from '@/stores/assets'
import { useUiStore } from '@/stores/ui'

const uiStore = useUiStore()
const assets = useAssetStore()
const { t } = useI18n()

const closeButton = ref<HTMLButtonElement | null>(null)
let restoreFocus: HTMLElement | null = null

const image = computed(() => uiStore.imagePreview)
const src = computed(() => assets.resolve(image.value?.src))

function close() {
  uiStore.closeImagePreview()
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
      restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      closeButton.value?.focus()
      return
    }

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
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm"
      data-image-preview-dialog
      @pointerdown.self="close"
      @wheel.stop.prevent
      @keydown.stop
    >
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

      <figure
        class="flex max-h-full max-w-full flex-col items-center gap-2"
        role="dialog"
        aria-modal="true"
        :aria-label="t('image.preview')"
      >
        <img
          :src="src"
          class="max-h-[88vh] max-w-[92vw] object-contain shadow-2xl"
          alt=""
          draggable="false"
          data-image-preview-image
        />
        <figcaption v-if="image.width && image.height" class="text-[11px] text-white/60">
          {{ t('image.size', { width: image.width, height: image.height }) }}
        </figcaption>
      </figure>
    </div>
  </Teleport>
</template>
