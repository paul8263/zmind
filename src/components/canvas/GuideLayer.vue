<script setup lang="ts">
import type { GuideLine, Rect } from '@/domain/layout/logical'

defineProps<{
  guides: GuideLine[]
  bounds: Rect
}>()
</script>

<template>
  <svg
    class="pointer-events-none absolute"
    :style="{ left: `${bounds.x}px`, top: `${bounds.y}px` }"
    :width="bounds.width"
    :height="bounds.height"
    :viewBox="`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`"
    aria-hidden="true"
  >
    <line
      v-for="guide in guides"
      :key="guide.id"
      :x1="guide.x1"
      :y1="guide.y1"
      :x2="guide.x2"
      :y2="guide.y2"
      :stroke="guide.color"
      :stroke-width="guide.width"
      :stroke-dasharray="guide.dasharray"
      stroke-linecap="round"
    />
  </svg>
</template>
