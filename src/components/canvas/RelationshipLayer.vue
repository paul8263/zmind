<script setup lang="ts">
import type { Rect, RelationshipLayout } from '@/domain/layout/logical'

defineProps<{
  relationships: RelationshipLayout[]
  bounds: Rect
  selectedId?: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
}>()
</script>

<template>
  <svg
    class="pointer-events-none absolute top-0 left-0 overflow-visible"
    :width="bounds.width"
    :height="bounds.height"
    aria-hidden="true"
  >
    <defs>
      <template v-for="relationship in relationships" :key="`markers-${relationship.id}`">
        <marker
          :id="`zmind-arrow-end-${relationship.id}`"
          markerWidth="8"
          markerHeight="8"
          refX="8"
          refY="4"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0 0 L 8 4 L 0 8 z" :fill="relationship.color" />
        </marker>
        <marker
          :id="`zmind-arrow-start-${relationship.id}`"
          markerWidth="8"
          markerHeight="8"
          refX="8"
          refY="4"
          orient="auto-start-reverse"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0 0 L 8 4 L 0 8 z" :fill="relationship.color" />
        </marker>
      </template>
    </defs>

    <g
      v-for="relationship in relationships"
      :key="relationship.id"
      :data-relationship-id="relationship.id"
    >
      <path
        :d="relationship.path"
        fill="none"
        :stroke="relationship.color"
        :stroke-width="selectedId === relationship.id ? relationship.width + 1.5 : relationship.width"
        :stroke-dasharray="relationship.dasharray"
        :marker-end="
          relationship.arrow === 'target' || relationship.arrow === 'both'
            ? `url(#zmind-arrow-end-${relationship.id})`
            : undefined
        "
        :marker-start="
          relationship.arrow === 'both'
            ? `url(#zmind-arrow-start-${relationship.id})`
            : undefined
        "
        stroke-linecap="round"
        stroke-linejoin="round"
        pointer-events="stroke"
        class="cursor-pointer"
        @pointerdown.stop
        @click.stop="emit('select', relationship.id)"
      />
      <text
        v-if="relationship.label"
        :x="relationship.labelX"
        :y="relationship.labelY"
        :fill="relationship.color"
        font-size="11"
        text-anchor="middle"
        dominant-baseline="central"
        paint-order="stroke"
        :stroke="'var(--zmind-canvas-bg, #ffffff)'"
        stroke-width="4"
        class="pointer-events-none select-none"
      >
        {{ relationship.label }}
      </text>
    </g>
  </svg>
</template>
