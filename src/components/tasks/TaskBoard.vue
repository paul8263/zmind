<script setup lang="ts">
import { computed, ref } from 'vue'

import { buildTaskGroups } from '@/domain/tasks/group'
import type { TaskGroup, TaskGroupBy, TaskItem, TaskStatus } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'

import TaskCard from './TaskCard.vue'

const props = defineProps<{
  tasks: TaskItem[]
  groupBy: TaskGroupBy
}>()

const emit = defineEmits<{
  'toggle-done': [task: TaskItem]
  'set-progress': [task: TaskItem, value: string | null]
  'set-priority': [task: TaskItem, value: string | null]
  jump: [task: TaskItem]
}>()

const { t } = useI18n()
const dragOverStatus = ref<TaskStatus | null>(null)
const draggingKey = ref<string | null>(null)

const statuses: TaskStatus[] = ['todo', 'doing', 'done']

const boardGroupBy = computed<TaskGroupBy>(() =>
  props.groupBy === 'canvas' || props.groupBy === 'branch' ? props.groupBy : 'none',
)

const showGroupHeaders = computed(() => props.groupBy === 'canvas' || props.groupBy === 'branch')

function tasksFor(status: TaskStatus): TaskItem[] {
  return props.tasks.filter((task) => task.status === status)
}

function groupsFor(status: TaskStatus) {
  return buildTaskGroups(tasksFor(status), boardGroupBy.value)
}

function progressForStatus(task: TaskItem, status: TaskStatus): string {
  if (status === 'done') return '100'
  if (status === 'todo') return '0'
  if (task.progress !== null && task.progress > 0 && task.progress < 100) {
    return String(task.progress)
  }
  return '50'
}

function onSetStatus(task: TaskItem, status: TaskStatus) {
  emit('set-progress', task, progressForStatus(task, status))
}

function onSetProgress(task: TaskItem, value: string | null) {
  emit('set-progress', task, value)
}

function onSetPriority(task: TaskItem, value: string | null) {
  emit('set-priority', task, value)
}

function groupLabel(group: TaskGroup): string {
  if (group.branchTitle !== undefined) return group.branchTitle || t('tasks.centralTopic')
  return group.sheetTitle || group.label
}

function onDragOver(status: TaskStatus) {
  dragOverStatus.value = status
}

function onDragLeave(status: TaskStatus) {
  if (dragOverStatus.value === status) dragOverStatus.value = null
}

function onDrop(status: TaskStatus, event: DragEvent) {
  dragOverStatus.value = null
  draggingKey.value = null

  const key = event.dataTransfer?.getData('text/plain')
  const task = props.tasks.find((item) => item.key === key)
  if (!task) return

  emit('set-progress', task, progressForStatus(task, status))
}

function onDragEnd() {
  dragOverStatus.value = null
  draggingKey.value = null
}
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3 overflow-x-auto p-3" data-task-board @dragend="onDragEnd">
    <section
      v-for="status in statuses"
      :key="status"
      class="flex min-h-0 w-72 shrink-0 flex-col rounded-lg border border-border bg-muted/30"
      :class="dragOverStatus === status ? 'ring-2 ring-sky-400' : ''"
      :data-task-column="status"
      @dragover.prevent="onDragOver(status)"
      @dragleave="onDragLeave(status)"
      @drop.prevent="onDrop(status, $event)"
    >
      <header class="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <h3 class="text-xs font-semibold">{{ t(`tasks.status.${status}`) }}</h3>
        <span class="ml-auto text-[10px] text-muted-foreground">
          {{ t('tasks.columnCount', { count: tasksFor(status).length }) }}
        </span>
      </header>

      <div class="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
        <template v-if="showGroupHeaders">
          <div v-for="group in groupsFor(status)" :key="group.key" class="space-y-2">
            <div class="flex items-center gap-2 px-0.5">
              <span class="min-w-0 truncate text-[10px] font-medium text-muted-foreground">
                {{ groupLabel(group) }}
              </span>
              <span
                v-if="group.branchTitle !== undefined && group.sheetTitle"
                class="shrink-0 truncate text-[10px] text-muted-foreground/70"
              >
                {{ group.sheetTitle }}
              </span>
              <span class="ml-auto shrink-0 text-[10px] text-muted-foreground">
                {{ t('tasks.columnCount', { count: group.stats.total }) }}
              </span>
            </div>

            <TaskCard
              v-for="task in group.tasks"
              :key="task.key"
              :task="task"
              :class="{ 'opacity-50': draggingKey === task.key }"
              @toggle-done="emit('toggle-done', $event)"
              @set-progress="onSetProgress"
              @set-priority="onSetPriority"
              @set-status="onSetStatus"
              @jump="emit('jump', $event)"
              @drag-start="draggingKey = $event.key"
            />
          </div>
        </template>

        <template v-else>
          <TaskCard
            v-for="task in tasksFor(status)"
            :key="task.key"
            :task="task"
            :class="{ 'opacity-50': draggingKey === task.key }"
            @toggle-done="emit('toggle-done', $event)"
            @set-progress="onSetProgress"
            @set-priority="onSetPriority"
            @set-status="onSetStatus"
            @jump="emit('jump', $event)"
            @drag-start="draggingKey = $event.key"
          />
        </template>

        <p
          v-if="tasksFor(status).length === 0"
          class="px-2 py-6 text-center text-[11px] text-muted-foreground"
          data-task-column-empty
        >
          {{ t('tasks.columnEmpty') }}
        </p>
      </div>
    </section>
  </div>
</template>
