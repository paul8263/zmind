<script setup lang="ts">
import type { Connection, Rect } from '@/domain/layout/logical'

defineProps<{
  connections: Connection[]
  bounds: Rect
  dimmedIds?: ReadonlySet<string> | null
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
    <path
      v-for="connection in connections"
      :key="connection.id"
      :d="connection.path"
      fill="none"
      :stroke="connection.color"
      :stroke-width="connection.width"
      :stroke-dasharray="connection.dasharray"
      :opacity="dimmedIds?.has(connection.childId) ? 0.15 : 1"
      stroke-linecap="round"
    />
  </svg>
</template>
