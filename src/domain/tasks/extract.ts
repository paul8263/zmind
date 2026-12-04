import type { Marker, MindMapWorkbook, TopicNode } from '@/domain/model/types'
import { PRIORITY_VALUES, priorityColor } from '@/domain/markers/catalog'

import type { TaskItem, TaskStats, TaskStatus } from './types'

const PROGRESS_VALUES = new Set([0, 17, 33, 50, 67, 83, 100])

export function taskStatus(progress: number | null): TaskStatus {
  if (progress === null || progress <= 0) return 'todo'
  if (progress >= 100) return 'done'
  return 'doing'
}

function priorityValue(marker: Marker | undefined): number | null {
  if (!marker?.value) return null

  const index = PRIORITY_VALUES.indexOf(marker.value as (typeof PRIORITY_VALUES)[number])
  return index >= 0 ? index + 1 : null
}

function progressValue(marker: Marker | undefined): number | null {
  if (!marker) return null

  const value = Number.parseInt(marker.value ?? '0', 10)
  return PROGRESS_VALUES.has(value) ? value : 0
}

export function collectTasks(workbook: MindMapWorkbook): TaskItem[] {
  const tasks: TaskItem[] = []
  let order = 0

  for (const sheet of workbook.sheets) {
    const walk = (node: TopicNode, depth: number, branch: TopicNode | null, path: string[]) => {
      const currentBranch = depth === 1 ? node : branch
      const currentOrder = order
      order += 1

      const priorityMarker = node.markers?.find((marker) => marker.type === 'priority')
      const progressMarker = node.markers?.find((marker) => marker.type === 'progress')

      if (priorityMarker || progressMarker) {
        const progress = progressValue(progressMarker)

        tasks.push({
          key: `${sheet.id}:${node.id}`,
          sheetId: sheet.id,
          sheetTitle: sheet.title,
          nodeId: node.id,
          title: node.title,
          markers: node.markers ? [...node.markers] : [],
          priority: priorityValue(priorityMarker),
          priorityColor: priorityMarker ? priorityColor(priorityMarker.value) : null,
          progress,
          status: taskStatus(progress),
          branchId: currentBranch?.id ?? null,
          branchTitle: currentBranch?.title ?? '',
          path,
          depth,
          order: currentOrder,
          notes: node.notes ?? '',
        })
      }

      for (const child of node.children) {
        let childPath: string[]

        if (depth === 0 || depth === 1) childPath = []
        else childPath = [...path, node.title]

        walk(child, depth + 1, currentBranch, childPath)
      }
    }

    walk(sheet.root, 0, null, [])
  }

  return tasks
}

const STATUS_ORDER: Record<TaskStatus, number> = {
  todo: 0,
  doing: 1,
  done: 2,
}

export function sortTasks(tasks: TaskItem[]): TaskItem[] {
  return [...tasks].sort((left, right) => {
    const leftPriority = left.priority ?? Number.MAX_SAFE_INTEGER
    const rightPriority = right.priority ?? Number.MAX_SAFE_INTEGER
    if (leftPriority !== rightPriority) return leftPriority - rightPriority

    const statusDiff = STATUS_ORDER[left.status] - STATUS_ORDER[right.status]
    if (statusDiff !== 0) return statusDiff

    return left.order - right.order
  })
}

export function taskStats(tasks: TaskItem[]): TaskStats {
  const total = tasks.length
  const todo = tasks.filter((task) => task.status === 'todo').length
  const doing = tasks.filter((task) => task.status === 'doing').length
  const done = tasks.filter((task) => task.status === 'done').length

  return {
    total,
    todo,
    doing,
    done,
    completion: total === 0 ? 0 : Math.round((done / total) * 100),
  }
}
