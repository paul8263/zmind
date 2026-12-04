<script setup lang="ts">
import { ArrowUpRight, ListTodo, X } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { MARKER_COLORS, SYMBOL_VALUES, markerKey, markersForType } from '@/domain/markers/catalog'
import { markerLabel } from '@/domain/markers/labels'
import type { Marker, MarkerColor, MarkerSymbol, MarkerType } from '@/domain/model/types'
import { taskStatus } from '@/domain/tasks/extract'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import MarkerSection from './MarkerSection.vue'

const docStore = useDocumentStore()
const uiStore = useUiStore()
const { t } = useI18n()

const selected = computed(() => docStore.selectedNode)
const selectedMarkers = computed(() => selected.value?.markers ?? [])
const selectedSymbol = ref<MarkerSymbol>('heart')
const selectedColor = ref<MarkerColor>('blue')

const TASK_TYPES: MarkerType[] = ['priority', 'progress']
const SIMPLE_DECORATIVE_TYPES: MarkerType[] = ['solid', 'flag', 'star', 'portrait']

const activeSymbol = computed(() =>
  selectedMarkers.value.find((marker) => marker.type === 'symbol'),
)

const priorityMarker = computed(() =>
  selectedMarkers.value.find((marker) => marker.type === 'priority'),
)
const progressMarker = computed(() =>
  selectedMarkers.value.find((marker) => marker.type === 'progress'),
)
const hasTaskMarkers = computed(() => Boolean(priorityMarker.value || progressMarker.value))

const progressValue = computed(() => {
  const value = progressMarker.value?.value
  if (value === undefined) return null

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
})

const statusValue = computed(() => taskStatus(progressValue.value))
const priorityLabel = computed(() => {
  const value = priorityMarker.value?.value
  return value ? t('tasks.priorityValue', { value }) : t('tasks.priority.none')
})
const progressLabel = computed(() => {
  const value = progressMarker.value?.value
  return value ? t('tasks.progressValue', { value }) : t('tasks.progress.none')
})
const statusLabel = computed(() => t(`tasks.status.${statusValue.value}`))
const statusClass = computed(() => {
  if (statusValue.value === 'done') return 'text-emerald-700 dark:text-emerald-300'
  if (statusValue.value === 'doing') return 'text-sky-700 dark:text-sky-300'
  return 'text-amber-700 dark:text-amber-300'
})

watch(
  activeSymbol,
  (marker) => {
    if (marker?.value) selectedSymbol.value = marker.value as MarkerSymbol
    if (marker?.color) selectedColor.value = marker.color
  },
  { immediate: true },
)

function applySymbol(value: MarkerSymbol) {
  selectedSymbol.value = value
  toggle({ type: 'symbol', color: selectedColor.value, value })
}

function applySymbolColor(color: MarkerColor) {
  if (activeSymbol.value?.color === color) return

  selectedColor.value = color
  toggle({ type: 'symbol', color, value: selectedSymbol.value })
}

function optionsFor(type: MarkerType): Marker[] {
  return markersForType(type)
}

function toggle(marker: Marker) {
  if (docStore.selectedNodeIds.length > 0) {
    docStore.toggleMarkerMany(docStore.selectedNodeIds, marker)
  }
}

function remove(type: MarkerType) {
  if (docStore.selectedNodeIds.length > 0) {
    docStore.removeMarkerMany(docStore.selectedNodeIds, type)
  }
}

function clear() {
  if (docStore.selectedNodeIds.length > 0) {
    docStore.clearMarkersMany(docStore.selectedNodeIds)
  }
}

function label(marker: Marker): string {
  return markerLabel(marker, t)
}

function openTaskView() {
  uiStore.openTaskView()
}
</script>

<template>
  <div class="space-y-4 p-3" data-marker-panel>
    <p v-if="!selected" class="py-6 text-center text-xs text-muted-foreground">
      {{ t('markers.noSelection') }}
    </p>

    <template v-else>
      <div class="flex items-center justify-between gap-2">
        <p class="min-w-0 truncate text-xs font-medium">
          {{ selected.title || t('topic.untitled') }}
        </p>
        <span class="shrink-0 text-[10px] text-muted-foreground">
          {{ selectedMarkers.length }}
        </span>
      </div>

      <section
        class="space-y-3 rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/30"
        data-marker-task-attributes
      >
        <div class="flex items-start gap-2">
          <ListTodo class="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-300" />
          <div class="min-w-0 flex-1">
            <h3 class="text-xs font-semibold text-sky-900 dark:text-sky-100">
              {{ t('markers.taskAttributes') }}
            </h3>
            <p class="text-[10px] text-sky-700/70 dark:text-sky-300/70">
              {{ t('markers.taskAttributesHint') }}
            </p>
          </div>
        </div>

        <div
          v-if="hasTaskMarkers"
          class="flex flex-wrap items-center gap-1"
          data-marker-task-summary
        >
          <span
            class="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/50 dark:text-sky-200"
          >
            {{ priorityLabel }}
          </span>
          <span
            class="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-medium dark:bg-sky-900/50"
            :class="statusClass"
          >
            {{ statusLabel }}
          </span>
          <span
            class="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-sky-900/50 dark:text-emerald-300"
          >
            {{ progressLabel }}
          </span>
        </div>

        <div class="space-y-3">
          <MarkerSection
            v-for="type in TASK_TYPES"
            :key="type"
            :type="type"
            :options="optionsFor(type)"
            :active-markers="selectedMarkers"
            @toggle="toggle"
          />
        </div>

        <button
          type="button"
          class="flex w-full items-center justify-center gap-1 rounded-md border border-sky-200 bg-white/80 py-1.5 text-[11px] font-medium text-sky-700 transition-colors hover:bg-white dark:border-sky-800 dark:bg-sky-900/40 dark:text-sky-200 dark:hover:bg-sky-900/60"
          data-marker-open-tasks
          @click="openTaskView"
        >
          <ArrowUpRight class="size-3.5" />
          {{ t('markers.openTaskView') }}
        </button>
      </section>

      <div class="space-y-3" data-marker-decorative>
        <div class="flex items-center gap-2 pt-1">
          <span class="h-px flex-1 bg-border"></span>
          <span class="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            {{ t('markers.decorative') }}
          </span>
          <span class="h-px flex-1 bg-border"></span>
        </div>

        <MarkerSection
          v-for="type in SIMPLE_DECORATIVE_TYPES"
          :key="type"
          :type="type"
          :options="optionsFor(type)"
          :active-markers="selectedMarkers"
          class="border-b border-border pb-3"
          @toggle="toggle"
        />

        <section class="space-y-2" data-marker-section="symbol">
          <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {{ t('markers.category.symbol') }}
          </h3>

          <div class="grid grid-cols-7 gap-1" data-marker-symbols>
            <button
              v-for="value in SYMBOL_VALUES"
              :key="value"
              type="button"
              class="flex size-8 items-center justify-center rounded-md border transition-colors"
              :class="
                activeSymbol?.value === value
                  ? 'border-sky-400 bg-sky-50 dark:bg-sky-500/20'
                  : 'border-transparent hover:bg-accent'
              "
              :title="label({ type: 'symbol', color: selectedColor, value })"
              :aria-label="label({ type: 'symbol', color: selectedColor, value })"
              :aria-pressed="activeSymbol?.value === value"
              :data-marker-symbol="value"
              :data-marker-color-preview="selectedColor"
              @click="applySymbol(value)"
            >
              <MarkerIcon :marker="{ type: 'symbol', color: selectedColor, value }" :size="20" />
            </button>
          </div>

          <div class="space-y-1 pt-1">
            <span class="block text-[10px] text-muted-foreground">
              {{ t('markers.colorLabel') }}
            </span>
            <div class="grid grid-cols-7 gap-1" data-marker-symbol-colors>
              <button
                v-for="color in MARKER_COLORS"
                :key="color.value"
                type="button"
                class="flex size-8 items-center justify-center rounded-md border transition-colors"
                :class="
                  activeSymbol?.color === color.value
                    ? 'border-sky-400 bg-sky-50 dark:bg-sky-500/20'
                    : 'border-transparent hover:bg-accent'
                "
                :title="label({ type: 'symbol', color: color.value, value: selectedSymbol })"
                :aria-label="label({ type: 'symbol', color: color.value, value: selectedSymbol })"
                :aria-pressed="activeSymbol?.color === color.value"
                :data-marker-symbol-color="color.value"
                :data-marker-symbol-preview="selectedSymbol"
                @click="applySymbolColor(color.value)"
              >
                <MarkerIcon
                  :marker="{ type: 'symbol', color: color.value, value: selectedSymbol }"
                  :size="20"
                />
              </button>
            </div>
          </div>
        </section>
      </div>

      <div class="border-t border-border pt-3">
        <section v-if="selectedMarkers.length > 0" class="space-y-2" data-marker-selected>
          <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {{ t('markers.selected') }}
          </h3>
          <div class="space-y-1">
            <div
              v-for="marker in selectedMarkers"
              :key="markerKey(marker)"
              class="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1"
            >
              <span class="flex min-w-0 items-center gap-2 text-xs">
                <MarkerIcon :marker="marker" :size="16" />
                <span class="truncate">{{ label(marker) }}</span>
              </span>
              <button
                type="button"
                class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                :title="t('markers.remove')"
                :aria-label="t('markers.remove')"
                :data-marker-remove="marker.type"
                @click="remove(marker.type)"
              >
                <X class="size-3" />
              </button>
            </div>
          </div>
          <button
            type="button"
            class="w-full rounded-md border border-border py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            data-marker-clear
            @click="clear"
          >
            {{ t('markers.clear') }}
          </button>
        </section>

        <p v-else class="text-[11px] text-muted-foreground">{{ t('markers.empty') }}</p>
      </div>
    </template>
  </div>
</template>
