<script setup lang="ts">
import { computed } from 'vue'

import type { Rect, SummaryLayout } from '@/domain/layout/logical'
import type { MindMapTheme } from '@/domain/theme'

const props = defineProps<{
  summaries: SummaryLayout[]
  bounds: Rect
  selectedId?: string | null
  theme: MindMapTheme
  dimmedIds?: ReadonlySet<string> | null
}>()

const emit = defineEmits<{
  select: [id: string]
}>()

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

const visibleSummaries = computed(() =>
  props.summaries.filter(
    (summary) =>
      intersects(summary.bounds, props.bounds) ||
      intersects(
        {
          x: summary.x,
          y: summary.y,
          width: summary.width,
          height: summary.height,
        },
        props.bounds,
      ),
  ),
)

const layerBounds = computed(() => {
  let minX = props.bounds.x
  let minY = props.bounds.y
  let maxX = props.bounds.x + props.bounds.width
  let maxY = props.bounds.y + props.bounds.height

  for (const summary of visibleSummaries.value) {
    minX = Math.min(minX, summary.bounds.x, summary.x)
    minY = Math.min(minY, summary.bounds.y, summary.y)
    maxX = Math.max(maxX, summary.bounds.x + summary.bounds.width, summary.x + summary.width)
    maxY = Math.max(
      maxY,
      summary.bounds.y + summary.bounds.height,
      summary.y + summary.height,
    )
  }

  const padding = 24
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  }
})

const layerStyle = computed(() => ({
  left: `${layerBounds.value.x}px`,
  top: `${layerBounds.value.y}px`,
}))

const viewBox = computed(
  () =>
    `${layerBounds.value.x} ${layerBounds.value.y} ${layerBounds.value.width} ${layerBounds.value.height}`,
)
</script>

<template>
  <div class="pointer-events-none absolute top-0 left-0" :style="{ width: `${bounds.width}px` }">
    <svg
      class="pointer-events-none absolute"
      :style="layerStyle"
      :width="layerBounds.width"
      :height="layerBounds.height"
      :viewBox="viewBox"
      aria-hidden="true"
    >
      <path
        v-for="summary in visibleSummaries"
        :key="`path-${summary.id}`"
        :d="summary.path"
        fill="none"
        :stroke="summary.color"
        :stroke-width="selectedId === summary.id ? 3 : 1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        data-summary-path
      />
    </svg>

    <div
      v-for="summary in visibleSummaries"
      :key="summary.id"
      class="pointer-events-auto absolute flex cursor-pointer items-center justify-center border-2 px-3 text-center text-xs shadow-sm"
      :class="[
        selectedId === summary.id
          ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-transparent'
          : '',
        dimmedIds?.has(summary.id) ? 'opacity-20' : '',
      ]"
      :style="{
        left: `${summary.x}px`,
        top: `${summary.y}px`,
        width: `${summary.width}px`,
        height: `${summary.height}px`,
        borderColor: summary.color,
        borderRadius: '8px',
        background: theme.nodeFill,
        color: theme.nodeText,
      }"
      :data-summary-id="summary.id"
      @pointerdown.stop
      @click.stop="emit('select', summary.id)"
    >
      <span class="w-full break-words whitespace-pre-wrap">{{ summary.title }}</span>
    </div>
  </div>
</template>
