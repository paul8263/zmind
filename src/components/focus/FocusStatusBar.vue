<script setup lang="ts">
import { LogOut, SlidersHorizontal } from '@lucide/vue'
import { computed } from 'vue'

import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useFocusStore } from '@/stores/focus'

const docStore = useDocumentStore()
const focusStore = useFocusStore()
const { t } = useI18n()

const label = computed(() => {
  if (focusStore.mode === 'filter') return t('focus.statusFilter')
  const name = docStore.selectedNode?.title || t('topic.untitled')
  return t('focus.statusBranch', { name })
})
</script>

<template>
  <div
    v-if="focusStore.active && !focusStore.panelOpen"
    class="absolute top-4 right-4 z-10 flex max-w-[calc(100%-2rem)] items-center gap-1.5 rounded-md border border-border bg-card/90 px-2 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur select-none"
    data-focus-status
    @pointerdown.stop
  >
    <span class="max-w-40 truncate font-medium text-foreground">{{ label }}</span>
    <span aria-hidden="true">·</span>
    <span>{{ t(`focus.${focusStore.display}`) }}</span>
    <button
      type="button"
      class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
      :title="t('focus.settings')"
      :aria-label="t('focus.settings')"
      data-focus-settings
      @click="focusStore.openPanel()"
    >
      <SlidersHorizontal class="size-3" />
    </button>
    <button
      type="button"
      class="flex size-5 shrink-0 items-center justify-center rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
      :title="t('focus.exit')"
      :aria-label="t('focus.exit')"
      data-focus-status-exit
      @click="focusStore.exit()"
    >
      <LogOut class="size-3" />
    </button>
  </div>
</template>
