<script setup lang="ts">
import { computed } from 'vue'

import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { markerKey } from '@/domain/markers/catalog'
import type { Marker } from '@/domain/model/types'

const props = defineProps<{
  markers: Marker[]
}>()

const decorativeMarkers = computed(() =>
  props.markers.filter((marker) => marker.type !== 'priority' && marker.type !== 'progress'),
)
</script>

<template>
  <div
    v-if="decorativeMarkers.length > 0"
    class="flex flex-wrap items-center gap-1"
    data-task-markers
  >
    <MarkerIcon
      v-for="marker in decorativeMarkers"
      :key="markerKey(marker)"
      :marker="marker"
      :size="14"
    />
  </div>
</template>
