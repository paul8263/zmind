<script setup lang="ts">
import type { BoundaryLayout, Rect } from '@/domain/layout/logical'

defineProps<{
  boundaries: BoundaryLayout[]
  bounds: Rect
  selectedId?: string | null
  dimmedIds?: ReadonlySet<string> | null
}>()

const emit = defineEmits<{
  select: [id: string]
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
    <g
      v-for="boundary in boundaries"
      :key="boundary.id"
      :data-boundary-id="boundary.id"
      :opacity="dimmedIds?.has(boundary.id) ? 0.15 : 1"
      class="cursor-pointer"
    >
      <rect
        :x="boundary.x"
        :y="boundary.y"
        :width="boundary.width"
        :height="boundary.height"
        rx="10"
        :fill="boundary.color"
        fill-opacity="0.06"
        :stroke="boundary.color"
        :stroke-width="selectedId === boundary.id ? 3 : 1.5"
        stroke-dasharray="6 4"
        pointer-events="stroke"
        @pointerdown.stop
        @click.stop="emit('select', boundary.id)"
      />
      <text
        v-if="boundary.label"
        :x="boundary.x + 10"
        :y="boundary.y + 16"
        :fill="boundary.color"
        font-size="11"
        font-weight="600"
        class="select-none"
        pointer-events="none"
      >
        {{ boundary.label }}
      </text>
    </g>
  </svg>
</template>
