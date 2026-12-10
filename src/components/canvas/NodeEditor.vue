<script setup lang="ts">
import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style'
import StarterKit from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { nextTick, onBeforeUnmount, onMounted } from 'vue'

import type { TextRun } from '@/domain/model/types'
import { editorContentToTitle, runsToEditorContent } from '@/domain/text/tiptap'
import { useTextFormattingStore } from '@/stores/textFormatting'

import RichTextToolbar from './RichTextToolbar.vue'

const props = defineProps<{
  title: string
  runs?: TextRun[]
}>()

const emit = defineEmits<{
  commit: [title: string, runs: TextRun[] | undefined]
  cancel: []
}>()

const formatting = useTextFormattingStore()
let finished = false

const editor = useEditor({
  content: runsToEditorContent(props.title, props.runs),
  extensions: [
    StarterKit.configure({
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      code: false,
      codeBlock: false,
      horizontalRule: false,
      link: false,
      dropcursor: false,
      gapcursor: false,
    }),
    TextStyle,
    Color,
    FontSize,
  ],
  editorProps: {
    attributes: {
      class:
        'w-full cursor-text outline-none select-text whitespace-pre-wrap break-words [font:inherit] leading-[inherit] [color:inherit] [text-align:inherit]',
      'data-node-editor': '',
    },
    handleKeyDown: (_view, event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        commit()
        return true
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        cancel()
        return true
      }
      if (event.key === 'Tab') {
        event.stopPropagation()
      }
      return false
    },
  },
  onSelectionUpdate: () => formatting.sync(),
  onTransaction: () => formatting.sync(),
  onBlur: ({ event }) => {
    const related = (event as FocusEvent).relatedTarget
    if (
      related instanceof Element &&
      related.closest('[data-style-panel], [data-color-popover], [data-text-toolbar]')
    ) {
      return
    }
    commit()
  },
})

function commit() {
  if (finished || !editor.value) return
  finished = true
  const { title, runs } = editorContentToTitle(editor.value.getJSON())
  emit('commit', title, runs)
}

function cancel() {
  if (finished) return
  finished = true
  emit('cancel')
}

onMounted(async () => {
  await nextTick()
  if (!editor.value) return
  formatting.attach(editor.value)
  editor.value.commands.focus()
  editor.value.commands.selectAll()
})

onBeforeUnmount(() => {
  if (editor.value) formatting.detach(editor.value)
  editor.value?.destroy()
})
</script>

<template>
  <div
    class="max-h-full min-w-0 flex-1 self-stretch"
    data-node-rich-editor
    @click.stop
    @dblclick.stop
  >
    <EditorContent :editor="editor" />
    <RichTextToolbar v-if="editor" :editor="editor" />
  </div>
</template>
