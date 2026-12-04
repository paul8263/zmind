import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import type { TaskGroupBy, TaskItem } from '@/domain/tasks/types'

import TaskBoard from './TaskBoard.vue'

function task(overrides: Partial<TaskItem> & { key: string }): TaskItem {
  return {
    sheetId: 'sheet-1',
    sheetTitle: 'Canvas 1',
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

function mountBoard(tasks: TaskItem[], groupBy: TaskGroupBy) {
  const pinia = createPinia()
  setActivePinia(pinia)

  return mount(TaskBoard, {
    props: { tasks, groupBy },
    global: { plugins: [pinia] },
  })
}

describe('TaskBoard grouping', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('groups cards by priority inside each status column', () => {
    const wrapper = mountBoard(
      [
        task({ key: 'p1', priority: 1, priorityColor: 'red' }),
        task({ key: 'p2', priority: 2, priorityColor: 'orange' }),
      ],
      'priority',
    )

    const headers = wrapper.findAll('[data-task-board-group-header]')
    expect(headers).toHaveLength(2)
    expect(headers[0].text()).toContain('P1')
    expect(headers[1].text()).toContain('P2')
  })

  it('hides group headers when a column has only one group', () => {
    const wrapper = mountBoard(
      [
        task({ key: 'a', priority: 1, priorityColor: 'red' }),
        task({ key: 'b', priority: 1, priorityColor: 'red' }),
      ],
      'priority',
    )

    expect(wrapper.findAll('[data-task-board-group-header]')).toHaveLength(0)
    expect(wrapper.findAll('[data-task-card]')).toHaveLength(2)
  })

  it('groups cards by canvas inside each status column', () => {
    const wrapper = mountBoard(
      [
        task({ key: 'a', sheetId: 'sheet-1', sheetTitle: 'Canvas 1' }),
        task({ key: 'b', sheetId: 'sheet-2', sheetTitle: 'Canvas 2' }),
      ],
      'canvas',
    )

    const headers = wrapper.findAll('[data-task-board-group-header]')
    expect(headers).toHaveLength(2)
    expect(headers[0].text()).toContain('Canvas 1')
    expect(headers[1].text()).toContain('Canvas 2')
  })

  it('ignores status grouping because the board already uses status columns', () => {
    const wrapper = mountBoard(
      [task({ key: 'a', status: 'todo' }), task({ key: 'b', status: 'doing' })],
      'status',
    )

    expect(wrapper.findAll('[data-task-board-group-header]')).toHaveLength(0)
  })
})
