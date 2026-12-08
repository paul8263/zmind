<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

import { buildTaskGroups } from '@/domain/tasks/group'
import type { TaskGroup, TaskGroupBy, TaskItem, TaskStatus } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'

import TaskCard from './TaskCard.vue'

interface BoardDragState {
  task: TaskItem
  startX: number
  startY: number
  x: number
  y: number
  active: boolean
  overStatus: TaskStatus | null
}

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
const drag = ref<BoardDragState | null>(null)
const draggingKey = computed(() => (drag.value?.active ? drag.value.task.key : null))
const dragOverStatus = computed(() => (drag.value?.active ? drag.value.overStatus : null))
let pendingPointerMove: PointerEvent | null = null
let pointerMoveFrame: number | null = null

const statuses: TaskStatus[] = ['todo', 'doing', 'done']

const boardGroupBy = computed<TaskGroupBy>(() =>
  props.groupBy === 'canvas' || props.groupBy === 'branch' || props.groupBy === 'priority'
    ? props.groupBy
    : 'none',
)

const showGroupHeaders = computed(
  () => props.groupBy === 'canvas' || props.groupBy === 'branch' || props.groupBy === 'priority',
)

const columnTasks = computed<Record<TaskStatus, TaskItem[]>>(() => {
  const byStatus: Record<TaskStatus, TaskItem[]> = { todo: [], doing: [], done: [] }
  for (const task of props.tasks) byStatus[task.status].push(task)
  return byStatus
})

const columnGroups = computed<Record<TaskStatus, TaskGroup[]>>(() => {
  const byStatus = columnTasks.value
  return {
    todo: buildTaskGroups(byStatus.todo, boardGroupBy.value),
    doing: buildTaskGroups(byStatus.doing, boardGroupBy.value),
    done: buildTaskGroups(byStatus.done, boardGroupBy.value),
  }
})

function tasksFor(status: TaskStatus): TaskItem[] {
  return columnTasks.value[status]
}

function groupsFor(status: TaskStatus): TaskGroup[] {
  return columnGroups.value[status]
}

function progressForStatus(task: TaskItem, status: TaskStatus): string {
  if (status === 'done') return '100'
  if (status === 'todo') return '0'
  if (task.progress !== null && task.progress > 0 && task.progress < 100) {
    return String(task.progress)
  }
  return '50'
}

function onSetProgress(task: TaskItem, value: string | null) {
  emit('set-progress', task, value)
}

function onSetPriority(task: TaskItem, value: string | null) {
  emit('set-priority', task, value)
}

function groupLabel(group: TaskGroup): string {
  if (group.priority !== undefined) {
    return group.priority === null
      ? t('tasks.priority.none')
      : t('tasks.priorityValue', { value: group.priority })
  }
  if (group.branchTitle !== undefined) return group.branchTitle || t('tasks.centralTopic')
  return group.sheetTitle || group.label
}

function columnAt(x: number, y: number): TaskStatus | null {
  const element = document.elementFromPoint(x, y)
  const column = element?.closest<HTMLElement>('[data-task-column]')
  const status = column?.dataset.taskColumn

  return status === 'todo' || status === 'doing' || status === 'done' ? status : null
}

function onCardDragStart(task: TaskItem, event: PointerEvent) {
  if (event.button !== 0) return

  stopDragging()
  drag.value = {
    task,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    active: false,
    overStatus: null,
  }

  window.addEventListener('pointermove', onPointerMove, { passive: false })
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', stopDragging)
  window.addEventListener('keydown', onDragKeyDown)
  window.addEventListener('blur', stopDragging)
}

function handlePointerMove(event: PointerEvent) {
  const state = drag.value
  if (!state) return

  if (!state.active) {
    const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY)
    if (distance < 4) return
    state.active = true
  }

  state.x = event.clientX
  state.y = event.clientY
  state.overStatus = columnAt(event.clientX, event.clientY)
}

function onPointerMove(event: PointerEvent) {
  if (!drag.value) return

  event.preventDefault()
  pendingPointerMove = event
  if (pointerMoveFrame !== null) return

  pointerMoveFrame = requestAnimationFrame(() => {
    pointerMoveFrame = null
    const next = pendingPointerMove
    pendingPointerMove = null
    if (next) handlePointerMove(next)
  })
}

function flushPointerMove() {
  if (pointerMoveFrame !== null) {
    cancelAnimationFrame(pointerMoveFrame)
    pointerMoveFrame = null
  }

  const next = pendingPointerMove
  pendingPointerMove = null
  if (next) handlePointerMove(next)
}

function onPointerUp() {
  flushPointerMove()
  const state = drag.value
  if (!state) return

  if (state.active && state.overStatus) {
    const task = props.tasks.find((item) => item.key === state.task.key) ?? state.task
    emit('set-progress', task, progressForStatus(task, state.overStatus))
  }

  stopDragging()
}

function onDragKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !drag.value) return

  event.preventDefault()
  stopDragging()
}

function stopDragging() {
  drag.value = null
  if (pointerMoveFrame !== null) {
    cancelAnimationFrame(pointerMoveFrame)
    pointerMoveFrame = null
  }
  pendingPointerMove = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', stopDragging)
  window.removeEventListener('keydown', onDragKeyDown)
  window.removeEventListener('blur', stopDragging)
}

onBeforeUnmount(stopDragging)
</script>

<template>
  <div
    class="flex min-h-0 flex-1 gap-3 overflow-x-auto p-3"
    :class="{ 'cursor-grabbing select-none': drag?.active }"
    data-task-board
  >
    <section
      v-for="status in statuses"
      :key="status"
      class="flex min-h-0 w-72 shrink-0 flex-col rounded-lg border border-border bg-muted/30"
      :class="dragOverStatus === status ? 'ring-2 ring-sky-400' : ''"
      :data-task-column="status"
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
            <div
              v-if="groupsFor(status).length > 1"
              class="sticky top-0 z-10 -mx-2 flex items-center gap-2 bg-muted/90 px-2 py-1 backdrop-blur-sm"
              data-task-board-group-header
            >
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
              @jump="emit('jump', $event)"
              @drag-start="onCardDragStart"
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
            @jump="emit('jump', $event)"
            @drag-start="onCardDragStart"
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

    <div
      v-if="drag?.active"
      class="pointer-events-none fixed z-50 w-64 rounded-lg border border-sky-400 bg-card p-2.5 text-card-foreground opacity-90 shadow-2xl"
      :style="{ left: `${drag.x + 12}px`, top: `${drag.y + 12}px` }"
      data-task-drag-ghost
    >
      <p class="truncate text-xs font-medium">{{ drag.task.title || t('topic.untitled') }}</p>
      <p class="mt-1 truncate text-[10px] text-muted-foreground">
        {{ t(`tasks.status.${drag.overStatus ?? drag.task.status}`) }}
      </p>
    </div>
  </div>
</template>
