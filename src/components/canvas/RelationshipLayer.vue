<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Rect, RelationshipLayout } from '@/domain/layout/logical'
import type { RelationshipHandleKind } from '@/domain/layout/relationship-geometry'

const props = defineProps<{
  relationships: RelationshipLayout[]
  bounds: Rect
  selectedId?: string | null
  editingId?: string | null
  scale: number
  dimmedIds?: ReadonlySet<string> | null
}>()

const emit = defineEmits<{
  select: [id: string]
  edit: [id: string]
  handleDown: [
    payload: {
      id: string
      handle: RelationshipHandleKind
      event: PointerEvent
    },
  ]
}>()

const hoveredId = ref<string | null>(null)

function isHighlighted(id: string): boolean {
  return props.selectedId === id || hoveredId.value === id
}

function onPointerLeave(id: string) {
  if (hoveredId.value === id) hoveredId.value = null
}

function glowWidth(relationship: RelationshipLayout): number {
  return relationship.width + 8 / Math.max(0.2, props.scale)
}

function hitWidth(relationship: RelationshipLayout): number {
  return Math.max(
    relationship.width + 12 / Math.max(0.2, props.scale),
    20 / Math.max(0.2, props.scale),
  )
}

const layerBounds = computed(() => {
  let minX = props.bounds.x
  let minY = props.bounds.y
  let maxX = props.bounds.x + props.bounds.width
  let maxY = props.bounds.y + props.bounds.height

  for (const relationship of props.relationships) {
    minX = Math.min(
      minX,
      relationship.bounds.x,
      relationship.anchorFrom.x,
      relationship.anchorTo.x,
      relationship.controlFrom?.x ?? Number.POSITIVE_INFINITY,
      relationship.controlTo?.x ?? Number.POSITIVE_INFINITY,
    )
    minY = Math.min(
      minY,
      relationship.bounds.y,
      relationship.anchorFrom.y,
      relationship.anchorTo.y,
      relationship.controlFrom?.y ?? Number.POSITIVE_INFINITY,
      relationship.controlTo?.y ?? Number.POSITIVE_INFINITY,
    )
    maxX = Math.max(
      maxX,
      relationship.bounds.x + relationship.bounds.width,
      relationship.anchorFrom.x,
      relationship.anchorTo.x,
      relationship.controlFrom?.x ?? Number.NEGATIVE_INFINITY,
      relationship.controlTo?.x ?? Number.NEGATIVE_INFINITY,
    )
    maxY = Math.max(
      maxY,
      relationship.bounds.y + relationship.bounds.height,
      relationship.anchorFrom.y,
      relationship.anchorTo.y,
      relationship.controlFrom?.y ?? Number.NEGATIVE_INFINITY,
      relationship.controlTo?.y ?? Number.NEGATIVE_INFINITY,
    )
  }

  const padding = 24 / Math.max(0.2, props.scale)
  const x = Math.max(minX - padding, props.bounds.x)
  const y = Math.max(minY - padding, props.bounds.y)
  const right = Math.min(
    maxX + padding,
    props.bounds.x + props.bounds.width,
  )
  const bottom = Math.min(
    maxY + padding,
    props.bounds.y + props.bounds.height,
  )

  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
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

function handleRadius(kind: 'anchor' | 'control'): number {
  const base = kind === 'anchor' ? 5.5 : 4.5
  return base / Math.max(0.2, props.scale)
}

function hitRadius(): number {
  return 12 / Math.max(0.2, props.scale)
}

function markerAngle(tangent: { x: number; y: number }, reverse: boolean): number {
  const x = reverse ? -tangent.x : tangent.x
  const y = reverse ? -tangent.y : tangent.y
  return (Math.atan2(y, x) * 180) / Math.PI
}

function onHandleDown(id: string, handle: RelationshipHandleKind, event: PointerEvent) {
  emit('handleDown', { id, handle, event })
}
</script>

<template>
  <svg
    class="pointer-events-none absolute"
    :style="layerStyle"
    :width="layerBounds.width"
    :height="layerBounds.height"
    :viewBox="viewBox"
    aria-hidden="true"
  >
    <defs>
      <template v-for="relationship in relationships" :key="`markers-${relationship.id}`">
        <marker
          :id="`zmind-arrow-end-${relationship.id}`"
          markerWidth="9"
          markerHeight="9"
          refX="7"
          refY="3.5"
          :orient="markerAngle(relationship.endTangent, false)"
          markerUnits="userSpaceOnUse"
          overflow="visible"
        >
          <path d="M 0 0 L 7 3.5 L 0 7 z" :fill="relationship.color" />
        </marker>
        <marker
          :id="`zmind-arrow-start-${relationship.id}`"
          markerWidth="9"
          markerHeight="9"
          refX="7"
          refY="3.5"
          :orient="markerAngle(relationship.startTangent, true)"
          markerUnits="userSpaceOnUse"
          overflow="visible"
        >
          <path d="M 0 0 L 7 3.5 L 0 7 z" :fill="relationship.color" />
        </marker>
      </template>
    </defs>

    <g
      v-for="relationship in relationships"
      :key="relationship.id"
      :data-relationship-id="relationship.id"
      :opacity="dimmedIds?.has(relationship.id) ? 0.15 : 1"
    >
      <path
        v-if="isHighlighted(relationship.id)"
        :d="relationship.path"
        fill="none"
        stroke="#93c5fd"
        :stroke-width="glowWidth(relationship)"
        opacity="0.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        pointer-events="none"
        data-relationship-glow
      />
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
        pointer-events="none"
        data-relationship-path
      />
      <path
        :d="relationship.path"
        fill="none"
        stroke="transparent"
        :stroke-width="hitWidth(relationship)"
        stroke-linecap="round"
        stroke-linejoin="round"
        pointer-events="stroke"
        class="cursor-pointer"
        data-relationship-hit
        @pointerenter="hoveredId = relationship.id"
        @pointerleave="onPointerLeave(relationship.id)"
        @pointerdown.stop="emit('select', relationship.id)"
        @dblclick.stop="emit('edit', relationship.id)"
      />
      <text
        v-if="relationship.label && relationship.id !== editingId"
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

      <template v-if="selectedId === relationship.id">
        <line
          v-for="(rod, index) in relationship.controlRods"
          :key="`rod-${index}`"
          :x1="rod[0].x"
          :y1="rod[0].y"
          :x2="rod[1].x"
          :y2="rod[1].y"
          :stroke="relationship.color"
          :stroke-width="1 / Math.max(0.2, scale)"
          stroke-dasharray="4 3"
          opacity="0.7"
          pointer-events="none"
        />

        <g
          v-if="relationship.lineType !== 'straight' && relationship.controlFrom"
          :transform="`translate(${relationship.controlFrom.x} ${relationship.controlFrom.y})`"
          class="cursor-grab"
          data-relationship-control="from"
          @pointerdown.stop.prevent="onHandleDown(relationship.id, 'control-from', $event)"
        >
          <circle
            :r="hitRadius()"
            fill="transparent"
            pointer-events="all"
            data-relationship-handle-hit
          />
          <circle
            :r="handleRadius('control')"
            fill="var(--zmind-canvas-bg, #ffffff)"
            :stroke="relationship.color"
            :stroke-width="1.5 / Math.max(0.2, scale)"
            pointer-events="all"
          />
        </g>

        <g
          v-if="relationship.lineType !== 'straight' && relationship.controlTo"
          :transform="`translate(${relationship.controlTo.x} ${relationship.controlTo.y})`"
          class="cursor-grab"
          data-relationship-control="to"
          @pointerdown.stop.prevent="onHandleDown(relationship.id, 'control-to', $event)"
        >
          <circle
            :r="hitRadius()"
            fill="transparent"
            pointer-events="all"
            data-relationship-handle-hit
          />
          <circle
            :r="handleRadius('control')"
            fill="var(--zmind-canvas-bg, #ffffff)"
            :stroke="relationship.color"
            :stroke-width="1.5 / Math.max(0.2, scale)"
            pointer-events="all"
          />
        </g>

        <g
          :transform="`translate(${relationship.anchorFrom.x} ${relationship.anchorFrom.y})`"
          class="cursor-grab"
          data-relationship-anchor="from"
          @pointerdown.stop.prevent="onHandleDown(relationship.id, 'anchor-from', $event)"
        >
          <circle :r="hitRadius()" fill="transparent" pointer-events="all" />
          <circle
            :r="handleRadius('anchor')"
            fill="transparent"
            :stroke="relationship.color"
            :stroke-width="2 / Math.max(0.2, scale)"
            pointer-events="all"
          />
        </g>

        <g
          :transform="`translate(${relationship.anchorTo.x} ${relationship.anchorTo.y})`"
          class="cursor-grab"
          data-relationship-anchor="to"
          @pointerdown.stop.prevent="onHandleDown(relationship.id, 'anchor-to', $event)"
        >
          <circle :r="hitRadius()" fill="transparent" pointer-events="all" />
          <circle
            :r="handleRadius('anchor')"
            fill="transparent"
            :stroke="relationship.color"
            :stroke-width="2 / Math.max(0.2, scale)"
            pointer-events="all"
          />
        </g>
      </template>
    </g>
  </svg>
</template>
