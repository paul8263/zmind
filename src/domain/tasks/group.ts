import type { TaskGroup, TaskGroupBy, TaskItem, TaskStatus } from './types'

import { sortTasks, taskStats } from './extract'

const STATUS_ORDER: Record<TaskStatus, number> = {
  todo: 0,
  doing: 1,
  done: 2,
}

function firstOrder(tasks: TaskItem[]): number {
  return tasks.length > 0 ? tasks[0].order : Number.MAX_SAFE_INTEGER
}

function branchGroups(tasks: TaskItem[], sheetId?: string): TaskGroup[] {
  const groups = new Map<string, TaskItem[]>()

  for (const task of tasks) {
    if (sheetId && task.sheetId !== sheetId) continue

    const key = `${task.sheetId}:${task.branchId ?? 'root'}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(task)
    else groups.set(key, [task])
  }

  return [...groups.entries()]
    .map(([key, groupTasks]) => ({ key, groupTasks }))
    .sort((left, right) => firstOrder(left.groupTasks) - firstOrder(right.groupTasks))
    .map(({ key, groupTasks }) => {
      const sorted = sortTasks(groupTasks)
      const first = sorted[0]

      return {
        key,
        label: first?.branchTitle ?? '',
        sheetId: first?.sheetId,
        sheetTitle: first?.sheetTitle,
        branchId: first?.branchId ?? null,
        branchTitle: first?.branchTitle ?? '',
        tasks: sorted,
        stats: taskStats(sorted),
      }
    })
}

function canvasGroups(tasks: TaskItem[]): TaskGroup[] {
  const groups = new Map<string, TaskItem[]>()

  for (const task of tasks) {
    const bucket = groups.get(task.sheetId)
    if (bucket) bucket.push(task)
    else groups.set(task.sheetId, [task])
  }

  return [...groups.entries()]
    .map(([sheetId, groupTasks]) => ({ sheetId, groupTasks }))
    .sort((left, right) => firstOrder(left.groupTasks) - firstOrder(right.groupTasks))
    .map(({ sheetId, groupTasks }) => {
      const sorted = sortTasks(groupTasks)
      const first = sorted[0]

      return {
        key: `canvas:${sheetId}`,
        label: first?.sheetTitle ?? '',
        sheetId,
        sheetTitle: first?.sheetTitle,
        tasks: sorted,
        stats: taskStats(sorted),
        children: branchGroups(groupTasks, sheetId),
      }
    })
}

function priorityGroups(tasks: TaskItem[]): TaskGroup[] {
  const groups = new Map<number | null, TaskItem[]>()

  for (const task of tasks) {
    const bucket = groups.get(task.priority)
    if (bucket) bucket.push(task)
    else groups.set(task.priority, [task])
  }

  return [...groups.entries()]
    .map(([priority, groupTasks]) => {
      const sorted = sortTasks(groupTasks)

      return {
        key: `priority:${priority ?? 'none'}`,
        label: priority === null ? '' : `P${priority}`,
        priority,
        tasks: sorted,
        stats: taskStats(sorted),
      }
    })
    .sort((left, right) => {
      const leftPriority = left.priority ?? Number.MAX_SAFE_INTEGER
      const rightPriority = right.priority ?? Number.MAX_SAFE_INTEGER
      return leftPriority - rightPriority
    })
}

function statusGroups(tasks: TaskItem[]): TaskGroup[] {
  const statuses: TaskStatus[] = ['todo', 'doing', 'done']

  return statuses
    .map((status) => {
      const groupTasks = sortTasks(tasks.filter((task) => task.status === status))

      return {
        key: `status:${status}`,
        label: status,
        status,
        tasks: groupTasks,
        stats: taskStats(groupTasks),
      }
    })
    .filter((group) => group.tasks.length > 0)
    .sort((left, right) => STATUS_ORDER[left.status] - STATUS_ORDER[right.status])
}

export function buildTaskGroups(tasks: TaskItem[], groupBy: TaskGroupBy): TaskGroup[] {
  if (groupBy === 'none') {
    const sorted = sortTasks(tasks)
    return [
      {
        key: 'all',
        label: '',
        tasks: sorted,
        stats: taskStats(sorted),
      },
    ]
  }

  if (groupBy === 'canvas') return canvasGroups(tasks)
  if (groupBy === 'branch') return branchGroups(tasks)
  if (groupBy === 'priority') return priorityGroups(tasks)
  return statusGroups(tasks)
}
