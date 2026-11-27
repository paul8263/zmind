<script setup lang="ts">
import { Search, X } from '@lucide/vue'
import { computed, nextTick, ref, watch } from 'vue'

import { tokenizeQuery } from '@/domain/search/search'
import type { TopicNode } from '@/domain/model/types'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

interface PickerNode {
  id: string
  title: string
  depth: number
}

const props = defineProps<{
  open: boolean
  excludeId?: string | null
}>()

const emit = defineEmits<{
  close: []
  select: [nodeId: string]
}>()

const docStore = useDocumentStore()
const { t } = useI18n()

const query = ref('')
const activeIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLDivElement | null>(null)

const allNodes = computed<PickerNode[]>(() => {
  const nodes: PickerNode[] = []

  const walk = (node: TopicNode, depth: number) => {
    if (node.id !== props.excludeId) {
      nodes.push({ id: node.id, title: node.title, depth })
    }

    for (const child of node.children) walk(child, depth + 1)
  }

  walk(docStore.doc.root, 0)
  return nodes
})

const filtered = computed(() => {
  const tokens = tokenizeQuery(query.value)
  if (tokens.length === 0) return allNodes.value

  return allNodes.value.filter((node) => {
    const title = node.title.toLowerCase()
    return tokens.every((token) => title.includes(token.toLowerCase()))
  })
})

watch(
  () => props.open,
  async (open) => {
    if (!open) return

    query.value = ''
    activeIndex.value = 0
    await nextTick()
    inputRef.value?.focus()
  },
)

watch(filtered, () => {
  activeIndex.value = Math.min(activeIndex.value, Math.max(0, filtered.value.length - 1))
})

watch(query, () => {
  activeIndex.value = 0
})

function move(direction: 1 | -1) {
  const length = filtered.value.length
  if (length === 0) return

  activeIndex.value = (activeIndex.value + direction + length) % length
  nextTick(() => {
    listRef.value
      ?.querySelector<HTMLElement>('[data-node-picker-item][data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  })
}

function choose(index = activeIndex.value) {
  const node = filtered.value[index]
  if (!node) return

  emit('select', node.id)
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  event.stopPropagation()

  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    choose()
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-6 backdrop-blur-[2px]"
    data-node-picker
    @pointerdown.self="emit('close')"
    @wheel.stop
  >
    <div
      class="flex max-h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
      @keydown="onKeydown"
    >
      <div class="flex items-center gap-2 border-b border-border px-3 py-2">
        <Search class="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref="inputRef"
          v-model="query"
          class="h-7 min-w-0 flex-1 border-0 bg-transparent text-xs outline-none"
          :placeholder="t('notes.link.search')"
          :aria-label="t('notes.link.search')"
          data-node-picker-input
        />
        <button
          type="button"
          class="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          :aria-label="t('app.close')"
          @click="emit('close')"
        >
          <X class="size-3.5" />
        </button>
      </div>

      <div
        ref="listRef"
        class="min-h-0 flex-1 overflow-auto p-1"
        data-node-picker-list
        role="listbox"
        :aria-label="t('notes.link.dialogTitle')"
      >
        <p
          v-if="filtered.length === 0"
          class="px-3 py-6 text-center text-xs text-muted-foreground"
        >
          {{ t('notes.link.empty') }}
        </p>

        <button
          v-for="(node, index) in filtered"
          :key="node.id"
          type="button"
          class="flex w-full items-center rounded-md py-1.5 pr-2 text-left text-xs transition-colors hover:bg-accent"
          :class="index === activeIndex ? 'bg-accent' : ''"
          :style="{ paddingLeft: `${node.depth * 14 + 8}px` }"
          :data-node-picker-item="node.id"
          :data-active="index === activeIndex"
          role="option"
          :aria-selected="index === activeIndex"
          @mouseenter="activeIndex = index"
          @click="choose(index)"
        >
          <span class="truncate" :class="{ 'text-muted-foreground': !node.title }">
            {{ node.title || t('topic.untitled') }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
