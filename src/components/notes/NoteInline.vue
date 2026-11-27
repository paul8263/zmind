<script setup lang="ts">
import type { InlineNode } from '@/domain/notes/markdown'

defineProps<{
  nodes: InlineNode[]
}>()

const emit = defineEmits<{
  openLink: [href: string]
}>()

function forward(href: string) {
  emit('openLink', href)
}
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <strong v-if="node.type === 'strong'">
      <NoteInline :nodes="node.children" @open-link="forward" />
    </strong>
    <em v-else-if="node.type === 'em'">
      <NoteInline :nodes="node.children" @open-link="forward" />
    </em>
    <del v-else-if="node.type === 'del'">
      <NoteInline :nodes="node.children" @open-link="forward" />
    </del>
    <code
      v-else-if="node.type === 'code'"
      class="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]"
      >{{ node.text }}</code
    >
    <a
      v-else-if="node.type === 'link' && node.kind !== 'invalid'"
      href="#"
      class="text-sky-600 underline underline-offset-2 hover:text-sky-500 dark:text-sky-400"
      :title="node.href"
      @click.prevent="emit('openLink', node.href)"
    >
      <NoteInline :nodes="node.children" @open-link="forward" />
    </a>
    <span v-else-if="node.type === 'link'" class="text-muted-foreground" :title="node.href">
      <NoteInline :nodes="node.children" @open-link="forward" />
    </span>
    <template v-else>{{ node.text }}</template>
  </template>
</template>
