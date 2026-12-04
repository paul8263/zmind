<script setup lang="ts">
import { ArrowLeft, LayoutGrid, List, Search, X } from '@lucide/vue'
import { computed, nextTick, ref, watch } from 'vue'

import { useNodeNavigation } from '@/composables/useNodeNavigation'
import { PRIORITY_VALUES } from '@/domain/markers/catalog'
import { collectTasks, taskStats } from '@/domain/tasks/extract'
import { buildTaskGroups } from '@/domain/tasks/group'
import type { TaskGroupBy, TaskItem, TaskStatus } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import TaskBoard from './TaskBoard.vue'
import TaskList from './TaskList.vue'

const docStore = useDocumentStore()
const uiStore = useUiStore()
const { t } = useI18n()
const { goToNode } = useNodeNavigation()

const query = ref('')
const canvasFilter = ref('all')
const statusFilter = ref<'all' | TaskStatus>('all')
const priorityFilter = ref('all')

const tasks = computed(() => collectTasks(docStore.workbook))
const filteredTasks = computed(() => {
  const needle = query.value.trim().toLowerCase()

  return tasks.value.filter((task) => {
    if (canvasFilter.value !== 'all' && task.sheetId !== canvasFilter.value) return false
    if (statusFilter.value !== 'all' && task.status !== statusFilter.value) return false

    if (priorityFilter.value === 'none' && task.priority !== null) return false
    if (
      priorityFilter.value !== 'all' &&
      priorityFilter.value !== 'none' &&
      task.priority !== Number(priorityFilter.value)
    ) {
      return false
    }

    if (!needle) return true

    const haystack = [
      task.title,
      task.sheetTitle,
      task.branchTitle,
      task.path.join(' '),
      task.notes,
    ]
      .join(' ')
      .toLowerCase()

    return haystack.includes(needle)
  })
})

const stats = computed(() => taskStats(filteredTasks.value))
const groups = computed(() => buildTaskGroups(filteredTasks.value, uiStore.taskGroupBy))
const hasFilters = computed(
  () =>
    Boolean(query.value.trim()) ||
    canvasFilter.value !== 'all' ||
    statusFilter.value !== 'all' ||
    priorityFilter.value !== 'all',
)

const allGroupByOptions: { value: TaskGroupBy; labelKey: string }[] = [
  { value: 'canvas', labelKey: 'tasks.groupBy.canvas' },
  { value: 'branch', labelKey: 'tasks.groupBy.branch' },
  { value: 'priority', labelKey: 'tasks.groupBy.priority' },
  { value: 'status', labelKey: 'tasks.groupBy.status' },
  { value: 'none', labelKey: 'tasks.groupBy.none' },
]

const groupByOptions = computed(() =>
  uiStore.taskViewMode === 'board'
    ? allGroupByOptions.filter((option) => option.value !== 'status')
    : allGroupByOptions,
)

const activeGroupLabel = computed(() => {
  const option = allGroupByOptions.find((item) => item.value === uiStore.taskGroupBy)
  return option ? t(option.labelKey) : ''
})

watch(
  () => uiStore.taskViewMode,
  (mode) => {
    if (mode === 'board' && uiStore.taskGroupBy === 'status') {
      uiStore.setTaskGroupBy('none')
    }
  },
  { immediate: true },
)

function onToggleDone(task: TaskItem) {
  docStore.setNodeProgress(task.sheetId, task.nodeId, task.status === 'done' ? '0' : '100')
}

function onSetProgress(task: TaskItem, value: string | null) {
  docStore.setNodeProgress(task.sheetId, task.nodeId, value)
}

function onSetPriority(task: TaskItem, value: string | null) {
  docStore.setNodePriority(task.sheetId, task.nodeId, value)
}

async function onJump(task: TaskItem) {
  uiStore.closeTaskView()
  await nextTick()
  goToNode(task.sheetId, task.nodeId)
}

function clearFilters() {
  query.value = ''
  canvasFilter.value = 'all'
  statusFilter.value = 'all'
  priorityFilter.value = 'all'
}

function onGroupByChange(event: Event) {
  uiStore.setTaskGroupBy((event.target as HTMLSelectElement).value as TaskGroupBy)
}
</script>

<template>
  <section
    class="flex h-full w-full flex-col bg-background text-foreground"
    role="region"
    :aria-label="t('tasks.title')"
    data-task-view
    :data-task-view-mode="uiStore.taskViewMode"
  >
    <header class="shrink-0 border-b border-border bg-card px-4 py-3 text-card-foreground">
      <div class="flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          :title="t('tasks.backToCanvas')"
          :aria-label="t('tasks.backToCanvas')"
          data-task-back
          @click="uiStore.closeTaskView()"
        >
          <ArrowLeft class="size-4" />
        </button>

        <div class="min-w-0">
          <h1 class="text-sm font-semibold">{{ t('tasks.title') }}</h1>
          <p class="truncate text-[11px] text-muted-foreground">{{ t('tasks.subtitle') }}</p>
        </div>

        <div
          class="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
          data-task-stats
        >
          <span class="rounded-full bg-muted px-2 py-0.5">
            {{ t('tasks.stats.total', { count: stats.total }) }}
          </span>
          <span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
            {{ t('tasks.stats.todo', { count: stats.todo }) }}
          </span>
          <span class="rounded-full bg-sky-500/10 px-2 py-0.5 text-sky-700 dark:text-sky-300">
            {{ t('tasks.stats.doing', { count: stats.doing }) }}
          </span>
          <span
            class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300"
          >
            {{ t('tasks.stats.done', { count: stats.done }) }}
          </span>
          <span
            class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300"
          >
            {{ t('tasks.stats.completion', { value: stats.completion }) }}
          </span>
        </div>

        <div class="ml-auto flex shrink-0 items-center gap-2">
          <div class="flex items-center rounded-md border border-border bg-background p-0.5">
            <button
              type="button"
              class="flex items-center gap-1 rounded px-2 py-1 text-[11px] transition-colors"
              :class="
                uiStore.taskViewMode === 'list'
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              "
              data-task-view-list
              @click="uiStore.setTaskViewMode('list')"
            >
              <List class="size-3.5" />
              {{ t('tasks.view.list') }}
            </button>
            <button
              type="button"
              class="flex items-center gap-1 rounded px-2 py-1 text-[11px] transition-colors"
              :class="
                uiStore.taskViewMode === 'board'
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              "
              data-task-view-board
              @click="uiStore.setTaskViewMode('board')"
            >
              <LayoutGrid class="size-3.5" />
              {{ t('tasks.view.board') }}
            </button>
          </div>

          <label class="flex items-center gap-1 text-[11px] text-muted-foreground">
            {{ t('tasks.groupBy') }}
            <select
              class="h-7 cursor-pointer rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
              :value="uiStore.taskGroupBy"
              data-task-group-by
              @change="onGroupByChange"
            >
              <option v-for="option in groupByOptions" :key="option.value" :value="option.value">
                {{ t(option.labelKey) }}
              </option>
            </select>
          </label>

          <span
            v-if="uiStore.taskViewMode === 'board' && uiStore.taskGroupBy !== 'none'"
            class="hidden rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-700 lg:inline dark:text-sky-300"
            data-task-board-grouping
          >
            {{ t('tasks.currentGrouping', { group: activeGroupLabel }) }}
          </span>

          <span
            v-if="uiStore.taskViewMode === 'board'"
            class="hidden text-[10px] text-muted-foreground lg:inline"
          >
            {{ t('tasks.dragHint') }}
          </span>

          <button
            type="button"
            class="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            :title="t('tasks.close')"
            :aria-label="t('tasks.close')"
            data-task-close
            @click="uiStore.closeTaskView()"
          >
            <X class="size-4" />
          </button>
        </div>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-2">
        <label
          class="flex min-w-48 flex-1 items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1"
        >
          <Search class="size-3.5 shrink-0 text-muted-foreground" />
          <input
            v-model="query"
            type="search"
            class="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
            :placeholder="t('tasks.searchPlaceholder')"
            data-task-search
          />
        </label>

        <select
          v-model="canvasFilter"
          class="h-7 cursor-pointer rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          :aria-label="t('tasks.filter.canvas')"
          data-task-filter-canvas
        >
          <option value="all">{{ t('tasks.filter.canvas') }}</option>
          <option v-for="sheet in docStore.sheets" :key="sheet.id" :value="sheet.id">
            {{ sheet.title }}
          </option>
        </select>

        <select
          v-model="statusFilter"
          class="h-7 cursor-pointer rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          :aria-label="t('tasks.filter.status')"
          data-task-filter-status
        >
          <option value="all">{{ t('tasks.filter.status') }}</option>
          <option value="todo">{{ t('tasks.status.todo') }}</option>
          <option value="doing">{{ t('tasks.status.doing') }}</option>
          <option value="done">{{ t('tasks.status.done') }}</option>
        </select>

        <select
          v-model="priorityFilter"
          class="h-7 cursor-pointer rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground outline-none hover:bg-accent focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-800"
          :aria-label="t('tasks.filter.priority')"
          data-task-filter-priority
        >
          <option value="all">{{ t('tasks.filter.priority') }}</option>
          <option value="none">{{ t('tasks.priority.none') }}</option>
          <option v-for="value in PRIORITY_VALUES" :key="value" :value="value">
            {{ t('tasks.priorityValue', { value }) }}
          </option>
        </select>

        <button
          v-if="hasFilters"
          type="button"
          class="rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          data-task-clear-filters
          @click="clearFilters()"
        >
          {{ t('tasks.filter.clear') }}
        </button>
      </div>
    </header>

    <div
      v-if="tasks.length === 0"
      class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-8 text-center"
      data-task-empty
    >
      <p class="text-sm font-medium">{{ t('tasks.empty.title') }}</p>
      <p class="max-w-md text-xs text-muted-foreground">{{ t('tasks.empty.body') }}</p>
    </div>

    <div
      v-else-if="filteredTasks.length === 0"
      class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-8 text-center"
      data-task-filtered-empty
    >
      <p class="text-sm font-medium">{{ t('tasks.empty.filtered') }}</p>
      <button
        type="button"
        class="rounded-md border border-border px-2 py-1 text-xs transition-colors hover:bg-accent"
        @click="clearFilters()"
      >
        {{ t('tasks.filter.clear') }}
      </button>
    </div>

    <div
      v-else-if="uiStore.taskViewMode === 'list'"
      class="min-h-0 flex-1 overflow-y-auto"
      data-task-list-scroll
    >
      <TaskList
        :groups="groups"
        :group-by="uiStore.taskGroupBy"
        @toggle-done="onToggleDone"
        @set-progress="onSetProgress"
        @set-priority="onSetPriority"
        @jump="onJump"
      />
    </div>

    <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden" data-task-board-scroll>
      <TaskBoard
        :tasks="filteredTasks"
        :group-by="uiStore.taskGroupBy"
        @toggle-done="onToggleDone"
        @set-progress="onSetProgress"
        @set-priority="onSetPriority"
        @jump="onJump"
      />
    </div>
  </section>
</template>
