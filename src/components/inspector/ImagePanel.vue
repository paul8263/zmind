<script setup lang="ts">
import { ImagePlus, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'

import { useI18n } from '@/i18n'
import { openFileDialog, isDesktop, readBinaryFile } from '@/lib/fileBridge'
import { imageMimeFromPath, imageRefFromProcessed, processImage } from '@/lib/image'
import { useAssetStore } from '@/stores/assets'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

const docStore = useDocumentStore()
const assets = useAssetStore()
const uiStore = useUiStore()
const { t } = useI18n()

defineProps<{ embedded?: boolean }>()

const errorKey = ref<string | null>(null)
const busy = ref(false)
const selected = computed(() => docStore.selectedNode)
const image = computed(() => selected.value?.image)
const preview = computed(() => assets.resolve(image.value?.src))

async function insertFromBytes(bytes: Uint8Array, mime: string) {
  const node = selected.value
  if (!node) return

  busy.value = true
  errorKey.value = null
  try {
    const processed = await processImage(bytes, mime)
    if (processed.width === 0 || processed.height === 0) {
      errorKey.value = 'image.error'
      return
    }
    if (processed.bytes.byteLength > 3 * 1024 * 1024) {
      errorKey.value = 'image.tooLarge'
      return
    }
    const src = await assets.add(processed.bytes, processed.mime)
    docStore.setNodeImage(node.id, imageRefFromProcessed(src, processed))
  } catch {
    errorKey.value = 'image.error'
  } finally {
    busy.value = false
  }
}

async function insertFromFile() {
  if (!isDesktop()) {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      await insertFromBytes(new Uint8Array(await file.arrayBuffer()), file.type || 'image/png')
    }
    input.click()
    return
  }

  try {
    const path = await openFileDialog({
      title: t('image.insert'),
      filterName: t('image.filterName'),
      extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
    })
    if (!path) return

    const buffer = await readBinaryFile(path)
    await insertFromBytes(new Uint8Array(buffer), imageMimeFromPath(path))
  } catch {
    errorKey.value = 'image.error'
  }
}

async function pasteImage() {
  const node = selected.value
  if (!node) return

  try {
    if (!navigator.clipboard?.read) {
      errorKey.value = 'image.pasteUnsupported'
      return
    }

    const items = await navigator.clipboard.read()
    for (const item of items) {
      const mime = item.types.find((type) => type.startsWith('image/'))
      if (!mime) continue

      const blob = await item.getType(mime)
      await insertFromBytes(new Uint8Array(await blob.arrayBuffer()), mime)
      return
    }
    errorKey.value = 'image.noImage'
  } catch {
    errorKey.value = 'image.pasteUnsupported'
  }
}

function removeImage() {
  const node = selected.value
  if (node) docStore.setNodeImage(node.id, null)
}

function openPreview() {
  const value = image.value
  if (value) uiStore.openImagePreview(value)
}
</script>

<template>
  <div :class="embedded ? 'space-y-4' : 'space-y-4 p-3'" data-image-panel>
    <p
      v-if="!embedded && docStore.hasMultiSelection"
      class="py-6 text-center text-xs text-muted-foreground"
    >
      {{ t('inspector.multiSelection', { count: docStore.selectionCount }) }}
    </p>
    <p v-else-if="!embedded && !selected" class="py-6 text-center text-xs text-muted-foreground">
      {{ t('inspector.noSelection') }}
    </p>

    <template v-else>
      <button
        v-if="preview"
        type="button"
        class="flex min-h-32 w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-md border border-border bg-background p-2"
        :title="t('image.preview')"
        :aria-label="t('image.preview')"
        data-image-preview
        @click="openPreview"
      >
        <img :src="preview" class="max-h-48 max-w-full object-contain" alt="" />
      </button>
      <div
        v-else
        class="flex min-h-32 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground"
      >
        {{ t('image.empty') }}
      </div>

      <p v-if="image?.width && image?.height" class="text-[11px] text-muted-foreground">
        {{ t('image.size', { width: image.width, height: image.height }) }}
      </p>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 rounded-md border border-border py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          :disabled="busy"
          data-image-insert
          @click="insertFromFile"
        >
          <ImagePlus class="size-3.5" />
          {{ image ? t('image.replace') : t('image.insert') }}
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 rounded-md border border-border py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          :disabled="busy"
          data-image-paste
          @click="pasteImage"
        >
          <ImagePlus class="size-3.5" />
          {{ t('image.paste') }}
        </button>
      </div>

      <button
        v-if="image"
        type="button"
        class="flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
        data-image-remove
        @click="removeImage"
      >
        <Trash2 class="size-3.5" />
        {{ t('image.remove') }}
      </button>

      <p v-if="errorKey" class="text-[11px] text-red-500" data-image-error>
        {{ t(errorKey) }}
      </p>
      <p class="text-[10px] text-muted-foreground">{{ t('image.hint') }}</p>
    </template>
  </div>
</template>
