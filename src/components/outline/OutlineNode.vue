<script setup lang="ts">
import { ChevronDown, ChevronRight, Link2, StickyNote } from '@lucide/vue'
import { computed, nextTick, ref, watch } from 'vue'

import type { TopicNode } from '@/domain/model/types'
import { visibleTopicIds } from '@/domain/model/tree'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

const props = defineProps<{
  node: TopicNode
  depth: number
  draggingId?: string | null
  numbering?: boolean
  numberLabel?: string
}>()

const docStore = useDocumentStore()
const { t } = useI18n()

const hasChildren = computed(() => props.node.children.length > 0)
const isCollapsed = computed(() => props.node.collapsed)
const hasNotes = computed(() => Boolean(props.node.notes?.trim()))
const hasLink = computed(() => Boolean(props.node.hyperlink?.trim()))
const selected = computed(() => docStore.selectedNodeIds.includes(props.node.id))
const primary = computed(() => docStore.selectedNodeId === props.node.id)
const isEditing = computed(
  () => docStore.editingNodeId === props.node.id && docStore.editingSource === 'outline',
)

function childLabel(index: number): string {
  return props.numberLabel ? `${props.numberLabel}.${index + 1}` : String(index + 1)
}

const editorValue = ref('')
const editorRef = ref<HTMLTextAreaElement | null>(null)
let finished = false

watch(
  isEditing,
  async (editing) => {
    if (!editing) return

    editorValue.value = props.node.title
    finished = false
    await nextTick()
    resizeEditor()
    editorRef.value?.focus()
    editorRef.value?.select()
  },
  { immediate: true },
)

function resizeEditor() {
  const element = editorRef.value
  if (!element) return

  element.style.height = 'auto'
  element.style.height = `${element.scrollHeight}px`
}

function select(event: MouseEvent) {
  const order = visibleTopicIds(docStore.doc.root)
  if (event.shiftKey) docStore.selectRangeTo(props.node.id, order)
  else if (event.ctrlKey || event.metaKey) docStore.toggleSelection(props.node.id)
  else docStore.select(props.node.id)
}

function edit() {
  docStore.startEditing(props.node.id, 'outline')
}

function toggle(event: MouseEvent) {
  event.stopPropagation()
  docStore.toggle(props.node.id)
}

function commit() {
  if (finished || !isEditing.value) return
  finished = true
  docStore.rename(props.node.id, editorValue.value)
}

function cancel() {
  if (finished) return
  finished = true
  docStore.stopEditing()
}

function onEditorKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    event.stopPropagation()
    commit()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (event.key === 'Tab') {
    event.stopPropagation()
  }
}
</script>

<template>
  <div>
    <div
      class="flex cursor-default items-center gap-1 rounded-md py-1 pr-2 text-xs select-none"
      :class="[
        primary
          ? 'bg-sky-100 text-sky-900 dark:bg-sky-500/30 dark:text-sky-50'
          : selected
            ? 'bg-sky-50 text-sky-900 dark:bg-sky-500/15 dark:text-sky-50'
            : 'hover:bg-accent',
        draggingId === node.id ? 'opacity-40' : '',
      ]"
      :style="{ paddingLeft: `${depth * 14 + 6}px` }"
      :data-outline-node="node.id"
      :data-outline-primary="primary ? 'true' : undefined"
      @click="select"
      @dblclick="edit"
    >
      <button
        v-if="hasChildren"
        type="button"
        class="flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="isCollapsed ? t('topic.expand') : t('topic.collapse')"
        @click="toggle"
      >
        <ChevronRight v-if="isCollapsed" class="size-3.5" />
        <ChevronDown v-else class="size-3.5" />
      </button>
      <span v-else class="size-4 shrink-0" />

      <span
        v-if="numbering && numberLabel"
        class="mr-1 shrink-0 text-muted-foreground tabular-nums"
        data-outline-number
        >{{ numberLabel }}</span
      >

      <textarea
        v-if="isEditing"
        ref="editorRef"
        v-model="editorValue"
        rows="1"
        class="min-w-0 flex-1 resize-none overflow-hidden rounded-sm border-0 bg-transparent p-0 text-xs leading-4 outline-none select-text"
        spellcheck="false"
        data-outline-editor
        @input="resizeEditor"
        @keydown="onEditorKeydown"
        @blur="commit"
        @click.stop
        @dblclick.stop
      />
      <span
        v-else
        class="min-w-0 flex-1 truncate"
        :class="{ 'text-muted-foreground': !node.title }"
      >
        {{ node.title || t('topic.untitled') }}
      </span>

      <StickyNote
        v-if="hasNotes"
        class="size-3 shrink-0 text-muted-foreground"
        :title="t('topic.hasNotes')"
        data-outline-indicator="notes"
      />
      <Link2
        v-if="hasLink"
        class="size-3 shrink-0 text-sky-500"
        :title="t('topic.hasLink')"
        data-outline-indicator="link"
      />
    </div>

    <OutlineNode
      v-for="(child, index) in isCollapsed ? [] : node.children"
      :key="child.id"
      :node="child"
      :depth="depth + 1"
      :dragging-id="draggingId"
      :numbering="numbering"
      :number-label="childLabel(index)"
    />
  </div>
</template>

<style scoped>
textarea {
  font: inherit;
  line-height: inherit;
  color: inherit;
}
</style>
