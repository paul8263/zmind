import { describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'

import { collectTasks, sortTasks, taskStats, taskStatus } from './extract'

function workbookWithTasks() {
  const first = createBlankSheet('画布 1', '根主题')
  const branchA = createTopic('分支 A')
  const taskA1 = createTopic('任务 A1')
  taskA1.markers = [
    { type: 'priority', color: 'red', value: '1' },
    { type: 'progress', value: '50' },
  ]
  const taskA2 = createTopic('任务 A2')
  taskA2.markers = [{ type: 'progress', value: '100' }]
  taskA1.children.push(taskA2)
  branchA.children.push(taskA1)

  const branchB = createTopic('分支 B')
  const taskB1 = createTopic('任务 B1')
  taskB1.markers = [
    { type: 'priority', color: 'blue', value: '2' },
    { type: 'flag', color: 'red' },
  ]
  branchB.children.push(taskB1)

  first.root.markers = [{ type: 'progress', value: '17' }]
  first.root.children = [branchA, branchB]

  const second = createBlankSheet('画布 2', '根主题 2')
  const branchC = createTopic('分支 C')
  const taskC1 = createTopic('任务 C1')
  taskC1.markers = [{ type: 'progress', value: '0' }]
  branchC.children.push(taskC1)
  second.root.children = [branchC]

  const workbook = createWorkbookFromSheet(first, '工作簿')
  workbook.sheets.push(second)

  return workbook
}

describe('task extraction', () => {
  it('maps progress values to task statuses', () => {
    expect(taskStatus(null)).toBe('todo')
    expect(taskStatus(0)).toBe('todo')
    expect(taskStatus(17)).toBe('doing')
    expect(taskStatus(50)).toBe('doing')
    expect(taskStatus(83)).toBe('doing')
    expect(taskStatus(100)).toBe('done')
  })

  it('collects priority and progress markers across sheets', () => {
    const tasks = collectTasks(workbookWithTasks())

    expect(tasks.map((task) => task.title)).toEqual([
      '根主题',
      '任务 A1',
      '任务 A2',
      '任务 B1',
      '任务 C1',
    ])

    const taskA1 = tasks.find((task) => task.title === '任务 A1')
    expect(taskA1).toMatchObject({
      sheetId: expect.any(String),
      sheetTitle: '画布 1',
      priority: 1,
      priorityColor: 'red',
      progress: 50,
      status: 'doing',
      branchTitle: '分支 A',
      path: [],
    })

    const taskA2 = tasks.find((task) => task.title === '任务 A2')
    expect(taskA2).toMatchObject({
      progress: 100,
      status: 'done',
      branchTitle: '分支 A',
      path: ['任务 A1'],
    })

    const taskB1 = tasks.find((task) => task.title === '任务 B1')
    expect(taskB1).toMatchObject({
      priority: 2,
      priorityColor: 'orange',
      progress: null,
      status: 'todo',
      branchTitle: '分支 B',
      markers: [
        { type: 'priority', color: 'blue', value: '2' },
        { type: 'flag', color: 'red' },
      ],
    })

    const rootTask = tasks.find((task) => task.title === '根主题')
    expect(rootTask).toMatchObject({
      branchId: null,
      branchTitle: '',
      status: 'doing',
    })

    const taskC1 = tasks.find((task) => task.title === '任务 C1')
    expect(taskC1).toMatchObject({
      sheetTitle: '画布 2',
      progress: 0,
      status: 'todo',
    })
  })

  it('keeps document order across sheets', () => {
    const tasks = collectTasks(workbookWithTasks())
    expect(tasks.map((task) => task.order)).toEqual([0, 2, 3, 5, 8])
  })

  it('sorts by priority, status and document order', () => {
    const tasks = collectTasks(workbookWithTasks())
    const sorted = sortTasks(tasks)

    expect(sorted.map((task) => task.title)).toEqual([
      '任务 A1',
      '任务 B1',
      '任务 C1',
      '根主题',
      '任务 A2',
    ])
  })

  it('summarizes tasks', () => {
    const tasks = collectTasks(workbookWithTasks())
    expect(taskStats(tasks)).toEqual({
      total: 5,
      todo: 2,
      doing: 2,
      done: 1,
      completion: 20,
    })
  })

  it('treats an invalid progress value as zero', () => {
    const sheet = createBlankSheet()
    const node = createTopic('Task')
    node.markers = [{ type: 'progress', value: '99' }]
    sheet.root.children.push(node)
    const workbook = createWorkbookFromSheet(sheet)

    const task = collectTasks(workbook)[0]
    expect(task.progress).toBe(0)
    expect(task.status).toBe('todo')
  })
})
