<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import { findAncestorIds, findNode } from '@/domain/model/tree'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

interface Crumb {
  id: string
  title: string
}

const emit = defineEmits<{
  select: [id: string]
}>()

const docStore = useDocumentStore()
const { t } = useI18n()
const expanded = ref(false)

const path = computed<Crumb[]>(() => {
  const id = docStore.selectedNodeId
  if (!id) return []

  return [...findAncestorIds(docStore.doc.root, id), id]
    .map((nodeId) => {
      const node = findNode(docStore.doc.root, nodeId)
      return node ? { id: node.id, title: node.title || t('topic.untitled') } : null
    })
    .filter((item): item is Crumb => item !== null)
})

const visible = computed<Array<Crumb | null>>(() => {
  if (path.value.length <= 1) return []
  if (expanded.value || path.value.length <= 4) return path.value
  return [path.value[0], null, ...path.value.slice(-3)]
})

const show = computed(
  () =>
    docStore.selectionKind === 'topics' &&
    docStore.selectedNodeIds.length === 1 &&
    visible.value.length > 0,
)

watch(
  () => docStore.selectedNodeId,
  () => {
    expanded.value = false
  },
)
</script>

<template>
  <nav
    v-if="show"
    class="absolute top-4 left-4 z-10 flex max-w-[calc(100%-2rem)] items-center gap-0.5 rounded-md border border-border bg-card/90 px-1.5 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur select-none"
    :aria-label="t('canvas.breadcrumb')"
    data-canvas-breadcrumb
    @pointerdown.stop
  >
    <template v-for="(item, index) in visible" :key="item?.id ?? 'ellipsis'">
      <ChevronRight v-if="index > 0" class="size-3 shrink-0 opacity-50" aria-hidden="true" />
      <button
        v-if="!item"
        type="button"
        class="rounded px-1 hover:bg-accent hover:text-foreground"
        :title="t('canvas.breadcrumbShowAll')"
        data-breadcrumb-expand
        @click="expanded = true"
      >
        …
      </button>
      <button
        v-else
        type="button"
        class="max-w-32 truncate rounded px-1 hover:bg-accent hover:text-foreground disabled:pointer-events-none"
        :class="{ 'font-medium text-foreground': item.id === docStore.selectedNodeId }"
        :disabled="item.id === docStore.selectedNodeId"
        :title="item.title"
        :data-breadcrumb-node="item.id"
        @click="emit('select', item.id)"
      >
        {{ item.title }}
      </button>
    </template>
  </nav>
</template>
