<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'

const props = defineProps<{
  value: string
  color: string
}>()

const emit = defineEmits<{
  commit: [value: string]
  cancel: []
}>()

const text = ref(props.value)
const input = ref<HTMLInputElement | null>(null)
const width = computed(() =>
  Math.min(260, Math.max(80, text.value.length * 10 + 32)),
)
let finished = false

onMounted(async () => {
  await nextTick()
  input.value?.focus()
  input.value?.select()
})

function commit() {
  if (finished) return
  finished = true
  emit('commit', text.value)
}

function cancel() {
  if (finished) return
  finished = true
  emit('cancel')
}

function onKeydown(event: KeyboardEvent) {
  event.stopPropagation()

  if (event.key === 'Enter') {
    event.preventDefault()
    commit()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    cancel()
  }
}
</script>

<template>
  <input
    ref="input"
    v-model="text"
    type="text"
    class="rounded border-2 bg-[var(--zmind-canvas-bg,#ffffff)] px-2 py-0.5 text-center text-[11px] shadow-sm outline-none select-text"
    :style="{ width: `${width}px`, color: props.color, borderColor: props.color }"
    spellcheck="false"
    aria-label="Relationship label"
    data-relationship-label-editor
    @keydown="onKeydown"
    @blur="commit"
    @pointerdown.stop
    @click.stop
    @dblclick.stop
  />
</template>
