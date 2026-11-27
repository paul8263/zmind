<script setup lang="ts">
import { computed } from 'vue'

import { parseNoteMarkdown } from '@/domain/notes/markdown'

import NoteInline from './NoteInline.vue'

const props = defineProps<{
  source: string
}>()

const emit = defineEmits<{
  openLink: [href: string]
}>()

const blocks = computed(() => parseNoteMarkdown(props.source))

function forward(href: string) {
  emit('openLink', href)
}
</script>

<template>
  <div class="space-y-2 text-xs leading-relaxed" data-note-markdown>
    <template v-for="(block, index) in blocks" :key="index">
      <h1 v-if="block.type === 'heading' && block.level === 1" class="text-sm font-semibold">
        <NoteInline :nodes="block.children" @open-link="forward" />
      </h1>
      <h2 v-else-if="block.type === 'heading' && block.level === 2" class="text-xs font-semibold">
        <NoteInline :nodes="block.children" @open-link="forward" />
      </h2>
      <h3
        v-else-if="block.type === 'heading' && block.level === 3"
        class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
      >
        <NoteInline :nodes="block.children" @open-link="forward" />
      </h3>
      <p v-else-if="block.type === 'paragraph'" class="break-words whitespace-pre-wrap">
        <NoteInline :nodes="block.children" @open-link="forward" />
      </p>
      <ul
        v-else-if="block.type === 'list' && !block.ordered"
        class="list-disc space-y-1 pl-5"
      >
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <NoteInline :nodes="item" @open-link="forward" />
        </li>
      </ul>
      <ol v-else-if="block.type === 'list'" class="list-decimal space-y-1 pl-5">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <NoteInline :nodes="item" @open-link="forward" />
        </li>
      </ol>
      <blockquote
        v-else-if="block.type === 'quote'"
        class="border-l-2 border-border pl-2 text-muted-foreground"
      >
        <NoteInline :nodes="block.children" @open-link="forward" />
      </blockquote>
      <pre
        v-else-if="block.type === 'code'"
        class="overflow-auto rounded bg-muted p-2 font-mono text-[11px]"
      ><code>{{ block.text }}</code></pre>
    </template>
  </div>
</template>
