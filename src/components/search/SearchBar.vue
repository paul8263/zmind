<script setup lang="ts">
import { ChevronDown, ChevronUp, Replace, Search, X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import type { SearchField, TextRange } from '@/domain/search/search'
import { useI18n } from '@/i18n'
import { useSearchStore } from '@/stores/search'

interface Segment {
  text: string
  match: boolean
}

const search = useSearchStore()
const { t } = useI18n()

const inputRef = ref<HTMLInputElement | null>(null)
const replaceRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLDivElement | null>(null)
const localQuery = ref(search.query)
let debounceTimer: ReturnType<typeof setTimeout> | undefined

const displayed = computed(() => search.matches.slice(0, 200))
const countLabel = computed(() => {
  const total = search.matches.length
  if (total === 0) return '0/0'
  return `${search.currentIndex + 1}/${total}`
})
const hasQuery = computed(() => localQuery.value.trim().length > 0)

watch(
  () => search.open,
  async (open) => {
    if (!open) {
      if (debounceTimer) clearTimeout(debounceTimer)
      return
    }

    localQuery.value = search.query
    await nextTick()
    inputRef.value?.focus()
    inputRef.value?.select()
  },
)

watch(
  () => search.focusRequest,
  async () => {
    if (!search.open) return

    await nextTick()
    if (search.mode === 'replace' && search.query.trim()) {
      replaceRef.value?.focus()
      replaceRef.value?.select()
      return
    }

    inputRef.value?.focus()
    inputRef.value?.select()
  },
)

watch(localQuery, (value) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => search.setQuery(value), 120)
})

watch(
  () => search.query,
  (value) => {
    if (value !== localQuery.value) localQuery.value = value
  },
)

watch(
  [() => search.activeIndex, () => search.matches.length],
  async () => {
    await nextTick()
    listRef.value
      ?.querySelector<HTMLElement>('[data-search-result][data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  },
)

function close() {
  search.close()
  nextTick(() => {
    document.querySelector<HTMLElement>('[data-mindmap-canvas]')?.focus({ preventScroll: true })
  })
}

function onPanelKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  event.preventDefault()
  close()
}

function flushQuery() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = undefined
  }
  search.setQuery(localQuery.value)
}

function nextMatch() {
  flushQuery()
  search.next()
}

function previousMatch() {
  flushQuery()
  search.prev()
}

function activate(index: number) {
  flushQuery()
  search.activate(index)
}

function replaceCurrent() {
  flushQuery()
  search.replaceCurrent()
}

function replaceAll() {
  flushQuery()
  search.replaceAll()
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.isComposing) return

  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()

  if (mod && key === 'h') {
    event.preventDefault()
    event.stopPropagation()
    void toggleReplace()
    return
  }
  if (mod && key === 'f') {
    event.preventDefault()
    event.stopPropagation()
    inputRef.value?.focus()
    inputRef.value?.select()
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    if (event.shiftKey) previousMatch()
    else nextMatch()
  }
}

function onReplaceKeydown(event: KeyboardEvent) {
  if (event.isComposing) return

  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()

  if (mod && key === 'f') {
    event.preventDefault()
    event.stopPropagation()
    inputRef.value?.focus()
    inputRef.value?.select()
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    replaceCurrent()
  }
}

async function toggleReplace() {
  search.toggleReplace()
  await nextTick()
  if (search.mode === 'replace') replaceRef.value?.focus()
  else inputRef.value?.focus()
}

function setReplacement(event: Event) {
  search.setReplacement((event.target as HTMLInputElement).value)
}

function fieldKey(field: SearchField): string {
  return `search.field.${field}`
}

function segments(text: string, ranges: TextRange[] | undefined): Segment[] {
  if (!ranges?.length) return [{ text, match: false }]

  const result: Segment[] = []
  let cursor = 0

  for (const range of ranges) {
    if (range.start > cursor) {
      result.push({ text: text.slice(cursor, range.start), match: false })
    }
    result.push({ text: text.slice(range.start, range.end), match: true })
    cursor = Math.max(cursor, range.end)
  }

  if (cursor < text.length) result.push({ text: text.slice(cursor), match: false })
  return result
}

function nodeTitle(title: string): string {
  return title || t('topic.untitled')
}

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})
</script>

<template>
  <div
    v-if="search.open"
    class="absolute top-4 right-4 z-30 flex max-h-[calc(100%-2rem)] w-[min(24rem,calc(100%-2rem))] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-xl"
    data-search-bar
    role="search"
    :aria-label="t('search.title')"
    @pointerdown.stop
    @wheel.stop
    @contextmenu.stop.prevent
    @keydown="onPanelKeydown"
  >
    <div class="flex items-center gap-1 border-b border-border p-2">
      <Search class="ml-1 size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref="inputRef"
        v-model="localQuery"
        type="text"
        class="h-7 min-w-0 flex-1 border-0 bg-transparent px-1 text-xs outline-none"
        :placeholder="t('search.placeholder')"
        :aria-label="t('search.title')"
        spellcheck="false"
        data-search-input
        @keydown="onInputKeydown"
      />
      <span
        class="shrink-0 text-[10px] text-muted-foreground tabular-nums"
        aria-live="polite"
        data-search-count
      >
        {{ countLabel }}
      </span>
      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('search.prev')"
        :aria-label="t('search.prev')"
        data-search-prev
        @click="previousMatch"
      >
        <ChevronUp class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('search.next')"
        :aria-label="t('search.next')"
        data-search-next
        @click="nextMatch"
      >
        <ChevronDown class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :class="search.mode === 'replace' ? 'bg-accent text-accent-foreground' : ''"
        :title="t('search.replace')"
        :aria-label="t('search.replace')"
        data-search-toggle-replace
        @click="toggleReplace"
      >
        <Replace class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('search.close')"
        :aria-label="t('search.close')"
        data-search-close
        @click="close"
      >
        <X class="size-3.5" />
      </button>
    </div>

    <div v-if="search.mode === 'replace'" class="flex items-center gap-1 border-b border-border p-2">
      <input
        ref="replaceRef"
        :value="search.replacement"
        type="text"
        class="h-7 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
        :placeholder="t('search.replacePlaceholder')"
        :aria-label="t('search.replacePlaceholder')"
        spellcheck="false"
        data-search-replacement
        @input="setReplacement"
        @keydown="onReplaceKeydown"
      />
      <button
        type="button"
        class="h-7 shrink-0 rounded-md border border-border px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        :disabled="!hasQuery"
        data-search-replace
        @click="replaceCurrent"
      >
        {{ t('search.replace') }}
      </button>
      <button
        type="button"
        class="h-7 shrink-0 rounded-md border border-border px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        :disabled="!hasQuery"
        data-search-replace-all
        @click="replaceAll"
      >
        {{ t('search.replaceAll') }}
      </button>
    </div>

    <div
      ref="listRef"
      class="min-h-0 flex-1 overflow-auto p-1"
      data-search-results
      role="listbox"
      :aria-label="t('search.title')"
    >
      <p
        v-if="!hasQuery"
        class="px-2 py-4 text-center text-[11px] text-muted-foreground"
        data-search-hint
      >
        {{ t('search.emptyHint') }}
      </p>
      <p
        v-else-if="search.matches.length === 0"
        class="px-2 py-4 text-center text-[11px] text-muted-foreground"
        data-search-empty
      >
        {{ t('search.noResults') }}
      </p>

      <template v-else>
        <button
          v-for="(match, index) in displayed"
          :key="match.nodeId"
          type="button"
          role="option"
          class="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent"
          :class="index === search.currentIndex ? 'bg-accent' : ''"
          :aria-selected="index === search.currentIndex"
          :data-search-result="match.nodeId"
          :data-active="index === search.currentIndex"
          @click="activate(index)"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs" :class="{ 'text-muted-foreground': !match.title }">
              <template
                v-for="(segment, segmentIndex) in segments(match.title, match.titleRanges)"
                :key="segmentIndex"
              >
                <mark
                  v-if="segment.match"
                  class="rounded bg-amber-200/80 px-0 text-inherit dark:bg-amber-400/30"
                  >{{ segment.text }}</mark
                >
                <template v-else>{{ segment.text || nodeTitle(match.title) }}</template>
              </template>
            </span>
            <span
              v-if="match.noteSnippet"
              class="mt-0.5 block truncate text-[10px] text-muted-foreground"
            >
              <template
                v-for="(segment, segmentIndex) in segments(
                  match.noteSnippet,
                  match.noteSnippetRanges,
                )"
                :key="segmentIndex"
              >
                <mark
                  v-if="segment.match"
                  class="rounded bg-amber-200/70 px-0 text-inherit dark:bg-amber-400/20"
                  >{{ segment.text }}</mark
                >
                <template v-else>{{ segment.text }}</template>
              </template>
            </span>
          </span>

          <span class="flex shrink-0 flex-wrap justify-end gap-1">
            <span
              v-for="field in match.fields"
              :key="field"
              class="rounded bg-muted px-1 py-0.5 text-[9px] text-muted-foreground"
              :data-search-field="field"
            >
              {{ t(fieldKey(field)) }}
            </span>
          </span>
        </button>

        <p
          v-if="search.matches.length > displayed.length"
          class="px-2 py-2 text-center text-[10px] text-muted-foreground"
        >
          {{ t('search.limitHint', { count: displayed.length }) }}
        </p>
      </template>
    </div>
  </div>
</template>
