<script setup lang="ts">
import { GripVertical } from '@lucide/vue'
import { computed } from 'vue'

import MarkerIcon from '@/components/markers/MarkerIcon.vue'
import { PRIORITY_VALUES, PROGRESS_VALUES } from '@/domain/markers/catalog'
import type { Marker } from '@/domain/model/types'
import type { TaskItem, TaskStatus } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'

import TaskMarkers from './TaskMarkers.vue'

const props = defineProps<{
  task: TaskItem
}>()

const emit = defineEmits<{
  'toggle-done': [task: TaskItem]
  'set-progress': [task: TaskItem, value: string | null]
  'set-priority': [task: TaskItem, value: string | null]
  'set-status': [task: TaskItem, value: TaskStatus]
  jump: [task: TaskItem]
  'drag-start': [task: TaskItem, event: PointerEvent]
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
  const parts = [props.task.sheetTitle, props.task.branchTitle || t('tasks.centralTopic')]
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

function onStatusChange(event: Event) {
  emit('set-status', props.task, (event.target as HTMLSelectElement).value as TaskStatus)
}

function onDragHandlePointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  emit('drag-start', props.task, event)
}

function onCardPointerDown(event: PointerEvent) {
  if (event.button !== 0) return

  const target = event.target
  if (target instanceof HTMLElement && target.closest('button, input, select, textarea, a')) return

  event.preventDefault()
  emit('drag-start', props.task, event)
}
</script>

<template>
  <article
    class="rounded-lg border border-border bg-card p-2.5 text-card-foreground shadow-sm transition-shadow select-none hover:shadow-md"
    :data-task-card="task.key"
    :data-task-status="task.status"
    @pointerdown="onCardPointerDown"
  >
    <div class="flex items-start gap-2">
      <input
        type="checkbox"
        class="mt-0.5 size-3.5 shrink-0 accent-emerald-500"
        :checked="task.status === 'done'"
        :aria-label="task.status === 'done' ? t('tasks.markUndone') : t('tasks.markDone')"
        data-task-done
        @change="onDoneChange"
      />

      <div class="min-w-0 flex-1">
        <button
          type="button"
          class="block w-full truncate text-left text-xs font-medium hover:text-sky-600"
          :title="title"
          data-task-title
          @click="emit('jump', task)"
        >
          {{ title }}
        </button>

        <p class="mt-1 truncate text-[10px] text-muted-foreground" :title="location">
          {{ location }}
        </p>

        <TaskMarkers :markers="task.markers" class="mt-1" />
      </div>

      <button
        type="button"
        class="flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing"
        :title="t('tasks.drag')"
        :aria-label="t('tasks.drag')"
        data-task-drag-handle
        @pointerdown.stop.prevent="onDragHandlePointerDown"
      >
        <GripVertical class="size-3.5" />
      </button>
    </div>

    <div class="mt-2 flex items-center gap-1.5">
      <MarkerIcon v-if="priorityMarker" :marker="priorityMarker" :size="14" />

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

      <div class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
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
    </div>

    <div class="mt-2 flex items-center justify-between gap-2">
      <select
        class="h-6 cursor-pointer rounded border border-border bg-background px-1 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
        :value="task.status"
        :aria-label="t('tasks.setStatus')"
        data-task-status-select
        @change="onStatusChange"
      >
        <option value="todo">{{ t('tasks.status.todo') }}</option>
        <option value="doing">{{ t('tasks.status.doing') }}</option>
        <option value="done">{{ t('tasks.status.done') }}</option>
      </select>

      <button
        type="button"
        class="rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        :title="t('tasks.jump')"
        data-task-jump
        @click="emit('jump', task)"
      >
        {{ t('tasks.jump') }}
      </button>
    </div>
  </article>
</template>
