<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import ContentPanel from './ContentPanel.vue'
import EntityPanel from './EntityPanel.vue'
import MarkerPanel from './MarkerPanel.vue'
import StylePanel from './StylePanel.vue'
import ThemePanel from './ThemePanel.vue'

const docStore = useDocumentStore()
const uiStore = useUiStore()
const { t } = useI18n()

const tabs = [
  { value: 'style', labelKey: 'inspector.style' },
  { value: 'content', labelKey: 'inspector.content' },
  { value: 'markers', labelKey: 'inspector.markers' },
  { value: 'theme', labelKey: 'inspector.theme' },
] as const

const entityTitle = computed(() => {
  if (docStore.selectionKind === 'relationship') {
    const relationship = docStore.selectedRelationship
    return relationship?.label || t('entity.relationship')
  }
  if (docStore.selectionKind === 'boundary') {
    const boundary = docStore.selectedBoundary
    return boundary?.label || t('entity.boundary')
  }
  if (docStore.selectionKind === 'summary') {
    return docStore.selectedSummary?.title || t('entity.summary')
  }
  return ''
})
</script>

<template>
  <aside
    class="flex h-full w-72 shrink-0 flex-col border-l border-border bg-card text-card-foreground"
    data-inspector-panel
  >
    <div class="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
      <h2 class="text-xs font-semibold tracking-wide text-muted-foreground">
        {{ t('inspector.title') }}
      </h2>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('inspector.close')"
        :title="t('app.inspector')"
        @click="uiStore.toggleInspector()"
      >
        <X />
      </Button>
    </div>

    <template v-if="docStore.selectionKind !== 'topics'">
      <div
        class="shrink-0 truncate border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground"
      >
        {{ entityTitle }}
      </div>
      <div class="min-h-0 flex-1 overflow-auto">
        <EntityPanel />
      </div>
    </template>

    <template v-else>
      <div class="flex shrink-0 gap-1 border-b border-border px-2 pt-2">
        <template v-for="tab in tabs" :key="tab.value">
          <span
            v-if="tab.value === 'theme'"
            class="mx-0.5 h-4 w-px self-center bg-border"
            aria-hidden="true"
          />
          <button
            type="button"
            class="flex-1 border-b-2 px-2 py-1.5 text-xs transition-colors"
            :class="
              uiStore.inspectorTab === tab.value
                ? 'border-sky-500 font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            "
            :data-inspector-tab="tab.value"
            @click="uiStore.setInspectorTab(tab.value)"
          >
            {{ t(tab.labelKey) }}
          </button>
        </template>
      </div>

      <div
        v-if="uiStore.inspectorTab !== 'theme' && docStore.selectedNode"
        class="shrink-0 truncate border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground"
      >
        <template v-if="docStore.hasMultiSelection">
          {{ t('inspector.multiSelection', { count: docStore.selectionCount }) }}
        </template>
        <template v-else>
          {{ docStore.selectedNode.title || t('topic.untitled') }}
        </template>
      </div>

      <div class="min-h-0 flex-1 overflow-auto">
        <StylePanel v-if="uiStore.inspectorTab === 'style'" />
        <ContentPanel v-else-if="uiStore.inspectorTab === 'content'" />
        <MarkerPanel v-else-if="uiStore.inspectorTab === 'markers'" />
        <ThemePanel v-else />
      </div>
    </template>
  </aside>
</template>
