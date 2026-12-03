<script setup lang="ts">
import { computed } from 'vue'

import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

import ImagePanel from './ImagePanel.vue'
import NotesPanel from './NotesPanel.vue'

const docStore = useDocumentStore()
const { t } = useI18n()

const selected = computed(() => docStore.selectedNode)
</script>

<template>
  <div class="space-y-5 p-3" data-content-panel>
    <p
      v-if="docStore.hasMultiSelection"
      class="py-6 text-center text-xs text-muted-foreground"
      data-content-multi
    >
      {{ t('inspector.multiContent', { count: docStore.selectionCount }) }}
    </p>
    <p v-else-if="!selected" class="py-6 text-center text-xs text-muted-foreground">
      {{ t('inspector.noSelection') }}
    </p>

    <template v-else>
      <NotesPanel embedded />

      <section class="space-y-4 border-t border-border pt-5" data-content-image>
        <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {{ t('inspector.image') }}
        </h3>
        <ImagePanel embedded />
      </section>
    </template>
  </div>
</template>
