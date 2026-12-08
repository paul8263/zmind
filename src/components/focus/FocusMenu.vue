<script setup lang="ts">
import { Focus, LogOut, X } from '@lucide/vue'

import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { Button } from '@/components/ui/button'
import type { FocusDisplay, FocusMode } from '@/domain/focus/focus'
import {
  MARKER_TYPES,
  PRIORITY_VALUES,
  PROGRESS_VALUES,
  priorityColor,
} from '@/domain/markers/catalog'
import { markerLabel } from '@/domain/markers/labels'
import type { Marker } from '@/domain/model/types'
import { useI18n } from '@/i18n'
import { useFocusStore } from '@/stores/focus'

const focusStore = useFocusStore()
const { t } = useI18n()

const modes: FocusMode[] = ['branch', 'filter']
const displays: FocusDisplay[] = ['dim', 'hide']

function priorityMarker(value: string): Marker {
  return { type: 'priority', color: priorityColor(value), value }
}

function progressMarker(value: string): Marker {
  return { type: 'progress', value }
}

function markerTitle(marker: Marker): string {
  return markerLabel(marker, t)
}

function activeClass(active: boolean) {
  return active
    ? 'border-sky-400 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-100'
    : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
}
</script>

<template>
  <div class="relative">
    <Button
      variant="ghost"
      size="icon-sm"
      :class="{ 'bg-accent text-accent-foreground': focusStore.active }"
      :title="t('focus.title')"
      :aria-label="t('focus.title')"
      :aria-pressed="focusStore.active"
      data-focus-toggle
      @click="focusStore.togglePanel"
    >
      <Focus />
    </Button>

    <div
      v-if="focusStore.panelOpen"
      class="fixed inset-0 z-20"
      @pointerdown="focusStore.closePanel()"
    ></div>

    <div
      v-if="focusStore.panelOpen"
      class="absolute top-full right-0 z-30 mt-1 w-72 rounded-lg border border-border bg-card p-2 text-card-foreground shadow-xl"
      data-focus-panel
    >
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold">{{ t('focus.title') }}</span>
        <button
          type="button"
          class="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          :title="t('focus.closePanel')"
          :aria-label="t('focus.closePanel')"
          data-focus-close
          @click="focusStore.closePanel()"
        >
          <X class="size-3.5" />
        </button>
      </div>

      <div class="mt-2 space-y-2">
        <div class="flex overflow-hidden rounded-md border border-border">
          <button
            v-for="mode in modes"
            :key="mode"
            type="button"
            class="flex-1 px-2 py-1 text-[11px] transition-colors"
            :class="
              focusStore.mode === mode
                ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
                : 'text-muted-foreground hover:bg-accent'
            "
            :data-focus-mode="mode"
            @click="focusStore.setMode(mode)"
          >
            {{ t(`focus.${mode}`) }}
          </button>
        </div>

        <div class="flex overflow-hidden rounded-md border border-border">
          <button
            v-for="display in displays"
            :key="display"
            type="button"
            class="flex-1 px-2 py-1 text-[11px] transition-colors"
            :class="
              focusStore.display === display
                ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-100'
                : 'text-muted-foreground hover:bg-accent'
            "
            :data-focus-display="display"
            @click="focusStore.setDisplay(display)"
          >
            {{ t(`focus.${display}`) }}
          </button>
        </div>

        <template v-if="focusStore.mode === 'filter'">
          <div>
            <span class="mb-1 block text-[10px] text-muted-foreground">
              {{ t('focus.markers') }}
            </span>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="type in MARKER_TYPES"
                :key="type"
                type="button"
                class="rounded border px-1.5 py-0.5 text-[10px] transition-colors"
                :class="activeClass(focusStore.markerTypes.includes(type))"
                :data-focus-marker="type"
                @click="focusStore.toggleMarkerType(type)"
              >
                {{ t(`markers.category.${type}`) }}
              </button>
            </div>
          </div>

          <div>
            <span class="mb-1 block text-[10px] text-muted-foreground">
              {{ t('focus.priority') }}
            </span>
            <div class="grid grid-cols-7 gap-1">
              <button
                v-for="value in PRIORITY_VALUES"
                :key="value"
                type="button"
                class="flex size-8 items-center justify-center rounded border transition-colors"
                :class="activeClass(focusStore.priorities.includes(value))"
                :title="markerTitle(priorityMarker(value))"
                :aria-label="markerTitle(priorityMarker(value))"
                :aria-pressed="focusStore.priorities.includes(value)"
                :data-focus-priority="value"
                @click="focusStore.togglePriority(value)"
              >
                <MarkerIcon :marker="priorityMarker(value)" :size="18" />
              </button>
            </div>
          </div>

          <div>
            <span class="mb-1 block text-[10px] text-muted-foreground">
              {{ t('focus.progress') }}
            </span>
            <div class="grid grid-cols-7 gap-1">
              <button
                v-for="value in PROGRESS_VALUES"
                :key="value"
                type="button"
                class="flex size-8 items-center justify-center rounded border transition-colors"
                :class="activeClass(focusStore.progress.includes(value))"
                :title="markerTitle(progressMarker(value))"
                :aria-label="markerTitle(progressMarker(value))"
                :aria-pressed="focusStore.progress.includes(value)"
                :data-focus-progress="value"
                @click="focusStore.toggleProgress(value)"
              >
                <MarkerIcon :marker="progressMarker(value)" :size="18" />
              </button>
            </div>
          </div>

          <button
            type="button"
            class="w-full rounded-md border border-border py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            :disabled="!focusStore.hasFilters"
            data-focus-clear
            @click="focusStore.clearFilters()"
          >
            {{ t('focus.clear') }}
          </button>
        </template>

        <p
          v-if="focusStore.active && focusStore.focusIds.size === 0"
          class="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700 dark:bg-amber-500/10 dark:text-amber-200"
          data-focus-empty
        >
          {{ t('focus.noMatches') }}
        </p>
      </div>

      <button
        type="button"
        class="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-red-200 py-1.5 text-[11px] text-red-600 transition-colors hover:bg-red-50 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/10"
        data-focus-exit
        @click="focusStore.exit()"
      >
        <LogOut class="size-3.5" />
        {{ t('focus.exit') }}
      </button>
    </div>
  </div>
</template>
