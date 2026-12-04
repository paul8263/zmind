<script setup lang="ts">
import { ChevronDown, ChevronRight } from '@lucide/vue'
import { computed, ref } from 'vue'

import type { TaskGroup, TaskGroupBy, TaskItem } from '@/domain/tasks/types'
import { useI18n } from '@/i18n'

import TaskRow from './TaskRow.vue'

const props = defineProps<{
  groups: TaskGroup[]
  groupBy: TaskGroupBy
}>()

const emit = defineEmits<{
  'toggle-done': [task: TaskItem]
  'set-progress': [task: TaskItem, value: string | null]
  'set-priority': [task: TaskItem, value: string | null]
  jump: [task: TaskItem]
}>()

const { t } = useI18n()
const collapsed = ref<Record<string, boolean>>({})

const showCanvasInRows = computed(
  () => props.groupBy === 'priority' || props.groupBy === 'status' || props.groupBy === 'none',
)

function onSetProgress(task: TaskItem, value: string | null) {
  emit('set-progress', task, value)
}

function onSetPriority(task: TaskItem, value: string | null) {
  emit('set-priority', task, value)
}

function toggle(key: string) {
  collapsed.value = { ...collapsed.value, [key]: !collapsed.value[key] }
}

function groupLabel(group: TaskGroup): string {
  if (group.priority !== undefined) {
    return group.priority === null
      ? t('tasks.priority.none')
      : t('tasks.priorityValue', { value: group.priority })
  }

  if (group.status) return t(`tasks.status.${group.status}`)
  if (group.branchTitle !== undefined) return group.branchTitle || t('tasks.centralTopic')
  return group.label
}
</script>

<template>
  <div class="flex flex-col" data-task-list>
    <section
      v-for="group in groups"
      :key="group.key"
      class="border-b border-border last:border-b-0"
      :data-task-group="group.key"
    >
      <template v-if="groupBy !== 'none'">
        <button
          type="button"
          class="flex w-full items-center gap-2 bg-muted/40 px-3 py-2 text-left transition-colors hover:bg-accent/60"
          :data-task-group-header="group.key"
          @click="toggle(group.key)"
        >
          <ChevronDown
            v-if="!collapsed[group.key]"
            class="size-3.5 shrink-0 text-muted-foreground"
          />
          <ChevronRight v-else class="size-3.5 shrink-0 text-muted-foreground" />

          <span class="min-w-0 truncate text-xs font-semibold">{{ groupLabel(group) }}</span>

          <span
            v-if="groupBy === 'branch' && group.sheetTitle"
            class="shrink-0 truncate text-[10px] text-muted-foreground"
          >
            {{ group.sheetTitle }}
          </span>

          <span class="ml-auto shrink-0 text-[10px] text-muted-foreground">
            {{ t('tasks.stats.total', { count: group.stats.total }) }}
          </span>

          <span class="hidden shrink-0 text-[10px] text-emerald-600 sm:inline">
            {{ t('tasks.stats.completion', { value: group.stats.completion }) }}
          </span>

          <span class="inline-block h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted">
            <span
              class="block h-full rounded-full bg-emerald-500"
              :style="{ width: `${group.stats.completion}%` }"
            ></span>
          </span>
        </button>
      </template>

      <div v-if="!collapsed[group.key]">
        <template v-if="group.children && group.children.length > 0">
          <section v-for="child in group.children" :key="child.key" :data-task-group="child.key">
            <button
              type="button"
              class="flex w-full items-center gap-2 border-b border-border/60 bg-background px-5 py-1.5 text-left transition-colors hover:bg-accent/40"
              :data-task-group-header="child.key"
              @click="toggle(child.key)"
            >
              <ChevronDown
                v-if="!collapsed[child.key]"
                class="size-3 shrink-0 text-muted-foreground"
              />
              <ChevronRight v-else class="size-3 shrink-0 text-muted-foreground" />

              <span class="min-w-0 truncate text-[11px] font-medium">
                {{ groupLabel(child) }}
              </span>

              <span class="ml-auto shrink-0 text-[10px] text-muted-foreground">
                {{ t('tasks.stats.total', { count: child.stats.total }) }}
              </span>

              <span class="inline-block h-1 w-12 shrink-0 overflow-hidden rounded-full bg-muted">
                <span
                  class="block h-full rounded-full bg-emerald-500"
                  :style="{ width: `${child.stats.completion}%` }"
                ></span>
              </span>
            </button>

            <div v-if="!collapsed[child.key]">
              <TaskRow
                v-for="task in child.tasks"
                :key="task.key"
                :task="task"
                :show-canvas="false"
                @toggle-done="emit('toggle-done', $event)"
                @set-progress="onSetProgress"
                @set-priority="onSetPriority"
                @jump="emit('jump', $event)"
              />
            </div>
          </section>
        </template>

        <template v-else>
          <TaskRow
            v-for="task in group.tasks"
            :key="task.key"
            :task="task"
            :show-canvas="showCanvasInRows"
            @toggle-done="emit('toggle-done', $event)"
            @set-progress="onSetProgress"
            @set-priority="onSetPriority"
            @jump="emit('jump', $event)"
          />
        </template>
      </div>
    </section>
  </div>
</template>
