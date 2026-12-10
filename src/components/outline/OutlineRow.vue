<script setup lang="ts">
import { ChevronDown, ChevronRight, Link2, StickyNote } from '@lucide/vue'
import { computed, nextTick, ref, watch } from 'vue'

import type { OutlineRow } from '@/domain/outline/flatten'
import { useI18n } from '@/i18n'
import { titleSegments as buildTitleSegments } from '@/domain/text/runs'
import { useDocumentStore } from '@/stores/document'

const props = defineProps<{
  row: OutlineRow
  selected: boolean
  primary: boolean
  activeMatch?: boolean
  dragging?: boolean
  dimmed?: boolean
}>()

const emit = defineEmits<{
  select: [id: string, event: MouseEvent]
  edit: [id: string]
  toggle: [id: string]
  contextmenu: [id: string, event: MouseEvent]
}>()

const docStore = useDocumentStore()
const { t } = useI18n()

const node = computed(() => props.row.node)
const hasChildren = computed(() => props.row.hasChildren)
const isCollapsed = computed(() => props.row.collapsed)
const hasNotes = computed(() => Boolean(node.value.notes?.trim()))
const hasLink = computed(() => Boolean(node.value.hyperlink?.trim()))
const isEditing = computed(
  () => docStore.editingNodeId === node.value.id && docStore.editingSource === 'outline',
)
const titleSegments = computed(() =>
  buildTitleSegments(node.value.title, node.value.titleRuns, props.row.titleRanges),
)

function segmentStyle(segment: (typeof titleSegments.value)[number]) {
  const decoration = [segment.underline ? 'underline' : '', segment.strike ? 'line-through' : '']
    .filter(Boolean)
    .join(' ')

  return {
    fontWeight: segment.bold ? 700 : undefined,
    fontStyle: segment.italic ? 'italic' : undefined,
    textDecoration: decoration || undefined,
    color: segment.color,
    fontSize: segment.fontSize ? `${segment.fontSize}px` : undefined,
  }
}

const titleDecoration = computed(
  () =>
    [node.value.style?.underline ? 'underline' : '', node.value.style?.strike ? 'line-through' : '']
      .filter(Boolean)
      .join(' ') || undefined,
)

const editorValue = ref('')
const editorRef = ref<HTMLTextAreaElement | null>(null)
let finished = false

watch(
  isEditing,
  async (editing) => {
    if (!editing) return

    editorValue.value = node.value.title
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

function toggle(event: MouseEvent) {
  event.stopPropagation()
  emit('toggle', node.value.id)
}

function commit() {
  if (finished || !isEditing.value) return
  finished = true
  docStore.rename(node.value.id, editorValue.value)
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
  <div
    class="flex cursor-default items-center gap-1 rounded-md py-1 pr-2 text-xs select-none"
    :class="[
      primary
        ? 'bg-sky-100 text-sky-900 dark:bg-sky-500/30 dark:text-sky-50'
        : selected
          ? 'bg-sky-50 text-sky-900 dark:bg-sky-500/15 dark:text-sky-50'
          : activeMatch
            ? 'bg-amber-100/70 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100'
            : 'hover:bg-accent',
      dragging ? 'opacity-40' : '',
      dimmed ? 'opacity-20' : '',
    ]"
    :style="{ paddingLeft: `${row.depth * 14 + 6}px` }"
    :data-outline-node="row.id"
    :data-outline-dimmed="dimmed ? 'true' : undefined"
    :data-outline-primary="primary ? 'true' : undefined"
    :data-outline-match="row.matched ? 'true' : undefined"
    @click="emit('select', row.id, $event)"
    @dblclick="emit('edit', row.id)"
    @contextmenu.stop.prevent="emit('contextmenu', row.id, $event)"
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
      v-if="row.numberLabel"
      class="mr-1 shrink-0 text-muted-foreground tabular-nums"
      data-outline-number
      >{{ row.numberLabel }}</span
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
      :style="{ textDecoration: titleDecoration }"
    >
      <template v-if="!node.title">{{ t('topic.untitled') }}</template>
      <template v-else>
        <span
          v-for="(segment, index) in titleSegments"
          :key="index"
          :class="{ 'rounded bg-amber-200/80 dark:bg-amber-400/30': segment.match }"
          :style="segmentStyle(segment)"
          >{{ segment.text }}</span
        >
      </template>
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
</template>

<style scoped>
textarea {
  font: inherit;
  line-height: inherit;
  color: inherit;
}
</style>
