<script setup lang="ts">
import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { markerKey } from '@/domain/markers/catalog'
import { markerLabel } from '@/domain/markers/labels'
import type { Marker, MarkerType } from '@/domain/model/types'
import { useI18n } from '@/i18n'

const props = defineProps<{
  type: MarkerType
  options: Marker[]
  activeMarkers: Marker[]
}>()

const emit = defineEmits<{
  toggle: [marker: Marker]
}>()

const { t } = useI18n()

function isActive(marker: Marker): boolean {
  const key = markerKey(marker)
  return props.activeMarkers.some((item) => markerKey(item) === key)
}

function label(marker: Marker): string {
  return markerLabel(marker, t)
}
</script>

<template>
  <section class="space-y-2" :data-marker-section="type">
    <h3 class="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
      {{ t(`markers.category.${type}`) }}
    </h3>
    <div class="grid grid-cols-7 gap-1">
      <button
        v-for="marker in options"
        :key="markerKey(marker)"
        type="button"
        class="flex size-8 items-center justify-center rounded-md border transition-colors"
        :class="
          isActive(marker)
            ? 'border-sky-400 bg-sky-50 dark:bg-sky-500/20'
            : 'border-transparent hover:bg-accent'
        "
        :title="label(marker)"
        :aria-label="label(marker)"
        :aria-pressed="isActive(marker)"
        :data-marker-option="markerKey(marker)"
        @click="emit('toggle', marker)"
      >
        <MarkerIcon :marker="marker" :size="20" />
      </button>
    </div>
  </section>
</template>
