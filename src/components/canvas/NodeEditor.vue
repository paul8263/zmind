<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'

const props = defineProps<{
  title: string
}>()

const emit = defineEmits<{
  commit: [title: string]
  cancel: []
}>()

const value = ref(props.title)
const textarea = ref<HTMLTextAreaElement | null>(null)
let finished = false

function resizeEditor() {
  const element = textarea.value
  if (!element) return

  element.style.height = 'auto'
  element.style.height = `${element.scrollHeight}px`
}

onMounted(async () => {
  await nextTick()
  resizeEditor()
  textarea.value?.focus()
  textarea.value?.select()
})

function commit() {
  if (finished) return
  finished = true
  emit('commit', value.value)
}

function cancel() {
  if (finished) return
  finished = true
  emit('cancel')
}

function onKeydown(event: KeyboardEvent) {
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
  <textarea
    ref="textarea"
    v-model="value"
    rows="1"
    class="max-h-full w-full cursor-text resize-none overflow-hidden border-0 bg-transparent p-0 outline-none select-text"
    spellcheck="false"
    data-node-editor
    @input="resizeEditor"
    @keydown="onKeydown"
    @blur="commit"
    @click.stop
    @dblclick.stop
  />
</template>

<style scoped>
textarea {
  font: inherit;
  line-height: inherit;
  color: inherit;
  text-align: inherit;
}
</style>
