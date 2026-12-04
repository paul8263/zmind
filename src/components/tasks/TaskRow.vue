<script setup lang="ts">
import { LocateFixed } from '@lucide/vue'
import { computed } from 'vue'

import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { PRIORITY_VALUES, PROGRESS_VALUES } from '@/domain/markers/catalog'
import type { Marker } from '@/domain/model/types'
import type { TaskItem } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'

import TaskMarkers from './TaskMarkers.vue'

const props = defineProps<{
  task: TaskItem
  showCanvas: boolean
}>()

const emit = defineEmits<{
  'toggle-done': [task: TaskItem]
  'set-progress': [task: TaskItem, value: string | null]
  'set-priority': [task: TaskItem, value: string | null]
  jump: [task: TaskItem]
}>()

const { t } = useI18n()

const priorityMarker = computed<Marker | null>(() => {
  if (props.task.priority === null) return null

  return {
    type: 'priority',
    color: props.task.priorityColor ?? 'red',
    value: String(props.task.priority),
  }
})

const location = computed(() => {
  const parts: string[] = []
  if (props.showCanvas) parts.push(props.task.sheetTitle)
  parts.push(props.task.branchTitle || t('tasks.centralTopic'))
  parts.push(...props.task.path)
  return parts.join(' / ')
})

const title = computed(() => props.task.title || t('topic.untitled'))

function onDoneChange() {
  emit('toggle-done', props.task)
}

function onPriorityChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('set-priority', props.task, value || null)
}

function onProgressChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('set-progress', props.task, value || null)
}
</script>

<template>
  <div
    class="group flex items-center gap-2 border-b border-border/60 px-3 py-2 text-xs transition-colors hover:bg-accent/40"
    :data-task-row="task.key"
    :data-task-status="task.status"
  >
    <input
      type="checkbox"
      class="size-3.5 shrink-0 accent-emerald-500"
      :checked="task.status === 'done'"
      :aria-label="task.status === 'done' ? t('tasks.markUndone') : t('tasks.markDone')"
      data-task-done
      @change="onDoneChange"
    />

    <div class="flex min-w-0 flex-1 items-center gap-2">
      <MarkerIcon v-if="priorityMarker" :marker="priorityMarker" :size="14" />
      <TaskMarkers :markers="task.markers" class="shrink-0" />

      <select
        class="h-6 w-20 shrink-0 cursor-pointer rounded border border-border bg-background px-1 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
        :value="task.priority === null ? '' : String(task.priority)"
        :aria-label="t('tasks.setPriority')"
        data-task-priority
        @change="onPriorityChange"
      >
        <option value="">{{ t('tasks.priority.none') }}</option>
        <option v-for="value in PRIORITY_VALUES" :key="value" :value="value">
          {{ t('tasks.priorityValue', { value }) }}
        </option>
      </select>

      <button
        type="button"
        class="min-w-0 flex-1 truncate text-left text-xs font-medium hover:text-sky-600"
        :title="title"
        data-task-title
        @click="emit('jump', task)"
      >
        {{ title }}
      </button>

      <span
        class="hidden max-w-48 truncate text-[10px] text-muted-foreground lg:inline"
        :title="location"
      >
        {{ location }}
      </span>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <div class="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
        <div
          class="h-full rounded-full bg-emerald-500 transition-[width]"
          :style="{ width: `${task.progress ?? 0}%` }"
        ></div>
      </div>

      <select
        class="h-6 w-20 shrink-0 cursor-pointer rounded border border-border bg-background px-1 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
        :value="task.progress === null ? '' : String(task.progress)"
        :aria-label="t('tasks.setProgress')"
        data-task-progress
        @change="onProgressChange"
      >
        <option value="">{{ t('tasks.progress.none') }}</option>
        <option v-for="value in PROGRESS_VALUES" :key="value" :value="value">
          {{ t('tasks.progressValue', { value }) }}
        </option>
      </select>

      <button
        type="button"
        class="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        :title="t('tasks.jump')"
        :aria-label="t('tasks.jump')"
        data-task-jump
        @click="emit('jump', task)"
      >
        <LocateFixed class="size-3.5" />
      </button>
    </div>
  </div>
</template>
