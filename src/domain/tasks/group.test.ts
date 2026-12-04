import { describe, expect, it } from 'vitest'

import type { TaskItem } from './types'

import { buildTaskGroups } from './group'

function task(overrides: Partial<TaskItem> & { key: string }): TaskItem {
  return {
    sheetId: 'sheet-1',
    sheetTitle: '画布 1',
    nodeId: overrides.key,
    title: overrides.key,
    markers: [],
    priority: null,
    priorityColor: null,
    progress: null,
    status: 'todo',
    branchId: null,
    branchTitle: '',
    path: [],
    depth: 1,
    order: 0,
    notes: '',
    ...overrides,
    key: overrides.key,
  }
}

const tasks = [
  task({
    key: 'a1',
    branchId: 'b1',
    branchTitle: '分支 1',
    priority: 2,
    progress: 0,
    status: 'todo',
    order: 1,
  }),
  task({
    key: 'a2',
    branchId: 'b1',
    branchTitle: '分支 1',
    priority: 1,
    progress: 50,
    status: 'doing',
    order: 2,
  }),
  task({
    key: 'b1',
    branchId: 'b2',
    branchTitle: '分支 2',
    progress: 100,
    status: 'done',
    order: 3,
  }),
  task({
    key: 'c1',
    sheetId: 'sheet-2',
    sheetTitle: '画布 2',
    branchId: 'b3',
    branchTitle: '分支 1',
    priority: 3,
    progress: 0,
    status: 'todo',
    order: 4,
  }),
]

describe('task grouping', () => {
  it('groups by canvas and then branch', () => {
    const groups = buildTaskGroups(tasks, 'canvas')

    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({
      key: 'canvas:sheet-1',
      label: '画布 1',
      stats: { total: 3, todo: 1, doing: 1, done: 1 },
    })
    expect(groups[0].children?.map((group) => group.label)).toEqual(['分支 1', '分支 2'])
    expect(groups[0].children?.[0].tasks.map((item) => item.key)).toEqual(['a2', 'a1'])
    expect(groups[1].key).toBe('canvas:sheet-2')
  })

  it('groups by branch across canvases without mixing duplicate names', () => {
    const groups = buildTaskGroups(tasks, 'branch')

    expect(groups.map((group) => group.key)).toEqual(['sheet-1:b1', 'sheet-1:b2', 'sheet-2:b3'])
    expect(groups.map((group) => group.label)).toEqual(['分支 1', '分支 2', '分支 1'])
    expect(groups[2].sheetTitle).toBe('画布 2')
  })

  it('groups by priority with unprioritized tasks last', () => {
    const groups = buildTaskGroups(tasks, 'priority')

    expect(groups.map((group) => group.priority)).toEqual([1, 2, 3, null])
    expect(groups.map((group) => group.label)).toEqual(['P1', 'P2', 'P3', ''])
  })

  it('groups by status in workflow order', () => {
    const groups = buildTaskGroups(tasks, 'status')

    expect(groups.map((group) => group.status)).toEqual(['todo', 'doing', 'done'])
    expect(groups.map((group) => group.tasks.length)).toEqual([2, 1, 1])
  })

  it('returns a single group when grouping is disabled', () => {
    const groups = buildTaskGroups(tasks, 'none')

    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe('all')
    expect(groups[0].tasks.map((item) => item.key)).toEqual(['a2', 'a1', 'c1', 'b1'])
  })

  it('keeps identical node ids from duplicated sheets in separate groups', () => {
    const duplicated = [
      task({
        key: 'sheet-1:node-1',
        sheetId: 'sheet-1',
        sheetTitle: '画布 1',
        branchId: 'branch-1',
        branchTitle: '分支',
        order: 1,
      }),
      task({
        key: 'sheet-2:node-1',
        sheetId: 'sheet-2',
        sheetTitle: '画布 2',
        branchId: 'branch-1',
        branchTitle: '分支',
        order: 2,
      }),
    ]

    const groups = buildTaskGroups(duplicated, 'branch')

    expect(groups.map((group) => group.key)).toEqual(['sheet-1:branch-1', 'sheet-2:branch-1'])
    expect(groups.map((group) => group.sheetTitle)).toEqual(['画布 1', '画布 2'])
  })
})
