import type { Marker, MarkerColor } from '@/domain/model/types'

export type TaskStatus = 'todo' | 'doing' | 'done'

export type TaskGroupBy = 'canvas' | 'branch' | 'priority' | 'status' | 'none'

export interface TaskItem {
  key: string
  sheetId: string
  sheetTitle: string
  nodeId: string
  title: string
  markers: Marker[]
  priority: number | null
  priorityColor: MarkerColor | null
  progress: number | null
  status: TaskStatus
  branchId: string | null
  branchTitle: string
  path: string[]
  depth: number
  order: number
  notes: string
}

export interface TaskStats {
  total: number
  todo: number
  doing: number
  done: number
  completion: number
}

export interface TaskGroup {
  key: string
  label: string
  sheetId?: string
  sheetTitle?: string
  branchId?: string | null
  branchTitle?: string
  priority?: number | null
  status?: TaskStatus
  tasks: TaskItem[]
  stats: TaskStats
  children?: TaskGroup[]
}
