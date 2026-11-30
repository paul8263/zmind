<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import { computed } from 'vue'

import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'

const docStore = useDocumentStore()
const { t } = useI18n()

const relationship = computed(() => docStore.selectedRelationship)
const boundary = computed(() => docStore.selectedBoundary)
const summary = computed(() => docStore.selectedSummary)

function updateRelationshipLabel(event: Event) {
  const id = relationship.value?.id
  if (id) docStore.updateRelationship(id, { label: (event.target as HTMLInputElement).value })
}

function updateRelationshipColor(event: Event) {
  const id = relationship.value?.id
  if (id) docStore.updateRelationship(id, { style: { color: (event.target as HTMLInputElement).value } })
}

function updateRelationshipWidth(event: Event) {
  const id = relationship.value?.id
  const value = (event.target as HTMLInputElement).valueAsNumber
  if (id && !Number.isNaN(value)) {
    docStore.updateRelationship(id, { style: { width: Math.max(1, Math.min(12, value)) } })
  }
}

function updateRelationshipDashed(event: Event) {
  const id = relationship.value?.id
  if (id) {
    docStore.updateRelationship(id, {
      style: { dashed: (event.target as HTMLInputElement).checked },
    })
  }
}

function updateRelationshipArrow(event: Event) {
  const id = relationship.value?.id
  if (id) {
    docStore.updateRelationship(id, {
      style: {
        arrow: (event.target as HTMLSelectElement).value as 'target' | 'both' | 'none',
      },
    })
  }
}

function updateBoundaryLabel(event: Event) {
  const id = boundary.value?.id
  if (id) docStore.updateBoundary(id, { label: (event.target as HTMLInputElement).value })
}

function updateBoundaryColor(event: Event) {
  const id = boundary.value?.id
  if (id) docStore.updateBoundary(id, { color: (event.target as HTMLInputElement).value })
}

function updateSummaryTitle(event: Event) {
  const id = summary.value?.id
  if (id) docStore.updateSummary(id, { title: (event.target as HTMLInputElement).value })
}

function updateSummaryColor(event: Event) {
  const id = summary.value?.id
  if (id) docStore.updateSummary(id, { color: (event.target as HTMLInputElement).value })
}

function removeCurrent() {
  docStore.removeSelected()
}
</script>

<template>
  <div class="space-y-4 p-3" data-entity-panel>
    <section v-if="relationship" class="space-y-3" data-entity-kind="relationship">
      <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('entity.relationship') }}
      </h3>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.label') }}</span>
        <input
          :value="relationship.label ?? ''"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          data-entity-label
          @input="updateRelationshipLabel"
        />
      </label>
      <div class="grid grid-cols-2 gap-2">
        <label class="space-y-1">
          <span class="block text-xs text-muted-foreground">{{ t('entity.color') }}</span>
          <input
            type="color"
            :value="relationship.style?.color ?? '#64748b'"
            class="h-7 w-full rounded-md border border-border bg-background"
            @input="updateRelationshipColor"
          />
        </label>
        <label class="space-y-1">
          <span class="block text-xs text-muted-foreground">{{ t('entity.width') }}</span>
          <input
            type="number"
            min="1"
            max="12"
            step="1"
            :value="relationship.style?.width ?? 2"
            class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs outline-none"
            @change="updateRelationshipWidth"
          />
        </label>
      </div>
      <label class="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          :checked="relationship.style?.dashed ?? false"
          @change="updateRelationshipDashed"
        />
        {{ t('entity.dashed') }}
      </label>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.arrow') }}</span>
        <select
          :value="relationship.style?.arrow ?? 'target'"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
          data-entity-arrow
          @change="updateRelationshipArrow"
        >
          <option value="target">{{ t('entity.arrowTarget') }}</option>
          <option value="both">{{ t('entity.arrowBoth') }}</option>
          <option value="none">{{ t('entity.arrowNone') }}</option>
        </select>
      </label>
    </section>

    <section v-else-if="boundary" class="space-y-3" data-entity-kind="boundary">
      <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('entity.boundary') }}
      </h3>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.label') }}</span>
        <input
          :value="boundary.label ?? ''"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs outline-none"
          data-entity-label
          @input="updateBoundaryLabel"
        />
      </label>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.color') }}</span>
        <input
          type="color"
          :value="boundary.color ?? '#e8590c'"
          class="h-7 w-full rounded-md border border-border bg-background"
          @input="updateBoundaryColor"
        />
      </label>
      <p class="text-[11px] text-muted-foreground">
        {{ t('entity.nodeCount', { count: boundary.nodeIds.length }) }}
      </p>
    </section>

    <section v-else-if="summary" class="space-y-3" data-entity-kind="summary">
      <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {{ t('entity.summary') }}
      </h3>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.title') }}</span>
        <input
          :value="summary.title"
          class="h-7 w-full rounded-md border border-border bg-background px-2 text-xs outline-none"
          data-entity-title
          @input="updateSummaryTitle"
        />
      </label>
      <label class="block space-y-1">
        <span class="block text-xs text-muted-foreground">{{ t('entity.color') }}</span>
        <input
          type="color"
          :value="summary.color ?? '#1c7ed6'"
          class="h-7 w-full rounded-md border border-border bg-background"
          @input="updateSummaryColor"
        />
      </label>
      <p class="text-[11px] text-muted-foreground">
        {{ t('entity.nodeCount', { count: summary.nodeIds.length }) }}
      </p>
    </section>

    <button
      type="button"
      class="flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
      data-entity-delete
      @click="removeCurrent"
    >
      <Trash2 class="size-3.5" />
      {{ t('entity.delete') }}
    </button>
  </div>
</template>
