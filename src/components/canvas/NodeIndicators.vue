<script setup lang="ts">
import { Link2, StickyNote } from '@lucide/vue'

import { useI18n } from '@/i18n'

defineProps<{
  notes: boolean
  link: boolean
  noteTitle?: string
  linkTitle?: string
}>()

const emit = defineEmits<{
  openNotes: []
  openLink: []
}>()

const { t } = useI18n()
</script>

<template>
  <div
    v-if="notes || link"
    class="ml-1 flex shrink-0 items-center gap-1 self-center"
    data-node-indicators
  >
    <button
      v-if="notes"
      type="button"
      class="flex size-3 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
      :title="noteTitle || t('topic.hasNotes')"
      :aria-label="t('topic.hasNotes')"
      data-node-indicator="notes"
      @pointerdown.stop.prevent
      @dblclick.stop
      @click.stop="emit('openNotes')"
    >
      <StickyNote class="size-3" />
    </button>
    <button
      v-if="link"
      type="button"
      class="flex size-3 items-center justify-center rounded text-sky-500 hover:bg-accent hover:text-sky-600 dark:hover:text-sky-300"
      :title="linkTitle || t('topic.hasLink')"
      :aria-label="t('topic.hasLink')"
      data-node-indicator="link"
      @pointerdown.stop.prevent
      @dblclick.stop
      @click.stop="emit('openLink')"
    >
      <Link2 class="size-3" />
    </button>
  </div>
</template>
