<script setup lang="ts">
import { Bold, Italic, RemoveFormatting, Strikethrough, Underline } from '@lucide/vue'
import type { Editor } from '@tiptap/vue-3'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { useI18n } from '@/i18n'
import { useTextFormattingStore } from '@/stores/textFormatting'

const props = defineProps<{
  editor: Editor
}>()

const TEXT_COLORS = [
  { value: 'black', labelKey: 'style.colorBlack', hex: '#000000' },
  { value: 'white', labelKey: 'style.colorWhite', hex: '#ffffff' },
  { value: 'red', labelKey: 'markers.color.red', hex: '#EF4444' },
  { value: 'yellow', labelKey: 'markers.color.yellow', hex: '#EAB308' },
  { value: 'blue', labelKey: 'markers.color.blue', hex: '#3B82F6' },
  { value: 'green', labelKey: 'markers.color.green', hex: '#22C55E' },
]

const formatting = useTextFormattingStore()
const { t } = useI18n()
const position = ref({ left: 0, top: 0, below: false })
const toolbarRef = ref<HTMLElement | null>(null)

const visible = computed(() => formatting.hasSelection)
const fontSize = computed(() =>
  typeof formatting.fontSize === 'number' ? formatting.fontSize : null,
)

function updatePosition() {
  const editor = props.editor
  const selection = editor.state.selection
  if (selection.empty) return

  const editorRect = editor.view.dom.getBoundingClientRect()
  const rawLeft = editorRect.left + editorRect.width / 2
  const top = editorRect.top
  const bottom = editorRect.bottom
  const below = top < 64
  const width = toolbarRef.value?.offsetWidth ?? 380

  position.value = {
    left: Math.max(width / 2 + 8, Math.min(window.innerWidth - width / 2 - 8, rawLeft)),
    top: below ? bottom + 8 : top - 8,
    below,
  }

  void nextTick(() => {
    const measured = toolbarRef.value?.offsetWidth
    if (!measured) return
    position.value = {
      ...position.value,
      left: Math.max(measured / 2 + 8, Math.min(window.innerWidth - measured / 2 - 8, rawLeft)),
    }
  })
}

function refresh() {
  formatting.sync()
  if (formatting.hasSelection) updatePosition()
}

function toggle(mark: 'bold' | 'italic' | 'underline' | 'strike') {
  formatting.toggle(mark)
  updatePosition()
}

function setColor(color: string) {
  formatting.setColor(color)
  updatePosition()
}

function stepSize(delta: number) {
  const domSize = Number.parseFloat(getComputedStyle(props.editor.view.dom).fontSize)
  const base = fontSize.value ?? (Number.isFinite(domSize) ? domSize : 14)
  formatting.setFontSize(Math.min(96, Math.max(8, base + delta)))
  updatePosition()
}

watch(
  visible,
  (value) => {
    if (value) void nextTick(updatePosition)
  },
  { immediate: true },
)

onMounted(() => {
  props.editor.on('selectionUpdate', refresh)
  void nextTick(updatePosition)
})

onBeforeUnmount(() => {
  props.editor.off('selectionUpdate', refresh)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      ref="toolbarRef"
      class="fixed z-50 flex items-center gap-0.5 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-xl"
      :style="{
        left: `${position.left}px`,
        top: `${position.top}px`,
        transform: position.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      }"
      data-text-toolbar
      @pointerdown.prevent
    >
      <button
        type="button"
        class="flex size-7 items-center justify-center rounded transition-colors"
        :class="
          formatting.bold === true
            ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        :aria-pressed="formatting.bold === true"
        :title="t('style.bold')"
        data-rich-bold
        @click="toggle('bold')"
      >
        <Bold class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-7 items-center justify-center rounded transition-colors"
        :class="
          formatting.italic === true
            ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        :aria-pressed="formatting.italic === true"
        :title="t('style.italic')"
        data-rich-italic
        @click="toggle('italic')"
      >
        <Italic class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-7 items-center justify-center rounded transition-colors"
        :class="
          formatting.underline === true
            ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        :aria-pressed="formatting.underline === true"
        :title="t('style.underline')"
        data-rich-underline
        @click="toggle('underline')"
      >
        <Underline class="size-3.5" />
      </button>
      <button
        type="button"
        class="flex size-7 items-center justify-center rounded transition-colors"
        :class="
          formatting.strike === true
            ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        "
        :aria-pressed="formatting.strike === true"
        :title="t('style.strike')"
        data-rich-strike
        @click="toggle('strike')"
      >
        <Strikethrough class="size-3.5" />
      </button>

      <span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />

      <button
        v-for="color in TEXT_COLORS"
        :key="color.value"
        type="button"
        class="size-4 rounded-full border border-black/10 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none active:scale-90 dark:border-white/20"
        :class="{ 'ring-2 ring-sky-400 ring-offset-1': formatting.color === color.hex }"
        :style="{ backgroundColor: color.hex }"
        :title="t(color.labelKey)"
        :aria-label="t(color.labelKey)"
        :data-rich-color="color.value"
        @click="setColor(color.hex)"
      />

      <span class="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />

      <button
        type="button"
        class="flex h-6 items-center gap-1 rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('style.decreaseFontSize')"
        :aria-label="t('style.decreaseFontSize')"
        data-rich-size-down
        @click="stepSize(-2)"
      >
        A-
      </button>
      <button
        type="button"
        class="flex h-6 items-center gap-1 rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('style.increaseFontSize')"
        :aria-label="t('style.increaseFontSize')"
        data-rich-size-up
        @click="stepSize(2)"
      >
        A+
      </button>

      <button
        type="button"
        class="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        :title="t('style.clearFormatting')"
        :aria-label="t('style.clearFormatting')"
        data-rich-clear
        @click="formatting.clearFormatting()"
      >
        <RemoveFormatting class="size-3.5" />
      </button>
    </div>
  </Teleport>
</template>
