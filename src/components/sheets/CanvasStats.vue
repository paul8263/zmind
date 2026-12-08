<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { countSheetStats } from '@/domain/text/count'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

const docStore = useDocumentStore()
const { t, locale } = useI18n()

const selectedIds = computed(() =>
  docStore.selectionKind === 'topics' && docStore.selectedNodeIds.length > 1
    ? docStore.selectedNodeIds
    : [],
)
const countStats = () => countSheetStats(docStore.doc, selectedIds.value)
const stats = ref(countStats())
let statsTimer: ReturnType<typeof setTimeout> | undefined

// Word counting scans every title and note, so coalesce bursts of document edits.
watch([() => docStore.doc, selectedIds], () => {
  if (statsTimer) clearTimeout(statsTimer)
  statsTimer = setTimeout(() => {
    statsTimer = undefined
    stats.value = countStats()
  }, 120)
})

onBeforeUnmount(() => {
  if (statsTimer) clearTimeout(statsTimer)
})

const numberFormat = computed(
  () => new Intl.NumberFormat(locale.value === 'zh' ? 'zh-CN' : 'en-US'),
)

function format(value: number): string {
  return numberFormat.value.format(value)
}
</script>

<template>
  <div
    class="hidden shrink-0 items-center gap-1.5 border-l border-border pl-2 text-[11px] text-muted-foreground select-none sm:flex"
    data-canvas-stats
    role="status"
    aria-live="off"
  >
    <span data-stats-topics>{{ t('status.topics', { count: format(stats.topics) }) }}</span>
    <span aria-hidden="true">·</span>
    <span data-stats-words>{{ t('status.words', { count: format(stats.words) }) }}</span>
    <template v-if="stats.selectedTopics > 0">
      <span class="hidden md:inline" aria-hidden="true">·</span>
      <span class="hidden md:inline" data-stats-selected>
        {{ t('status.selectedTopics', { count: format(stats.selectedTopics) }) }} ·
        {{ t('status.selectedWords', { count: format(stats.selectedWords) }) }}
      </span>
    </template>
  </div>
</template>
