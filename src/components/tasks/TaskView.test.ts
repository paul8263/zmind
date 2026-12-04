import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { createBlankSheet, createTopic, createWorkbookFromSheet } from '@/domain/model/document'
import { findNode } from '@/domain/model/tree'
import { useDocumentStore } from '@/stores/document'
import { useUiStore } from '@/stores/ui'

import TaskView from './TaskView.vue'

function buildWorkbook() {
  const first = createBlankSheet('画布 1', '根主题')
  const branch = createTopic('分支')
  const task = createTopic('任务 1')
  task.markers = [
    { type: 'priority', color: 'red', value: '1' },
    { type: 'progress', value: '50' },
    { type: 'flag', color: 'red' },
  ]
  branch.children.push(task)
  first.root.children.push(branch)

  const second = createBlankSheet('画布 2', '根主题 2')
  const branch2 = createTopic('分支 2')
  const task2 = createTopic('任务 2')
  task2.markers = [{ type: 'progress', value: '100' }]
  branch2.children.push(task2)
  second.root.children.push(branch2)

  const workbook = createWorkbookFromSheet(first, '工作簿')
  workbook.sheets.push(second)

  return { workbook, first, second, task, task2 }
}

describe('TaskView', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)

    const uiStore = useUiStore()
    uiStore.setTaskViewMode('list')
    uiStore.setTaskGroupBy('canvas')
    uiStore.openTaskView()
  })

  function mountView() {
    const docStore = useDocumentStore()
    const data = buildWorkbook()
    docStore.loadWorkbook(data.workbook)

    const wrapper = mount(TaskView, { global: { plugins: [pinia] } })
    return { wrapper, docStore, ...data }
  }

  it('renders tasks grouped by canvas and branch', () => {
    const { wrapper, first, second, task } = mountView()

    expect(wrapper.findAll('[data-task-row]')).toHaveLength(2)
    expect(wrapper.find(`[data-task-group="canvas:${first.id}"]`).exists()).toBe(true)
    expect(wrapper.find(`[data-task-group="canvas:${second.id}"]`).exists()).toBe(true)
    expect(
      wrapper.find(`[data-task-group="${first.id}:${first.root.children[0].id}"]`).exists(),
    ).toBe(true)

    const row = wrapper.find(`[data-task-row="${first.id}:${task.id}"]`)
    expect(row.find('[data-task-markers] [data-marker-icon]').exists()).toBe(true)
  })

  it('toggles a task to done from the list', async () => {
    const { wrapper, docStore, first, task } = mountView()
    const row = wrapper.find(`[data-task-row="${first.id}:${task.id}"]`)

    await row.find('[data-task-done]').setValue(true)

    expect(findNode(docStore.doc.root, task.id)?.markers).toContainEqual({
      type: 'progress',
      value: '100',
    })
  })

  it('switches to the board and changes status from a card', async () => {
    const { wrapper, docStore, first, task } = mountView()

    await wrapper.find('[data-task-view-board]').trigger('click')
    expect(wrapper.findAll('[data-task-column]')).toHaveLength(3)

    const card = wrapper.find(`[data-task-card="${first.id}:${task.id}"]`)
    expect(card.find('[data-task-markers] [data-marker-icon]').exists()).toBe(true)

    await card.find('[data-task-status-select]').setValue('done')

    expect(findNode(docStore.doc.root, task.id)?.markers).toContainEqual({
      type: 'progress',
      value: '100',
    })
  })

  it('shows a filtered empty state', async () => {
    const { wrapper } = mountView()

    await wrapper.find('[data-task-search]').setValue('不存在的任务')

    expect(wrapper.find('[data-task-filtered-empty]').exists()).toBe(true)
    expect(wrapper.findAll('[data-task-row]')).toHaveLength(0)
  })

  it('drops status grouping when switching to the board', async () => {
    const uiStore = useUiStore()
    uiStore.setTaskGroupBy('status')
    const { wrapper } = mountView()

    expect(wrapper.find('[data-task-group-by] option[value="status"]').exists()).toBe(true)

    await wrapper.find('[data-task-view-board]').trigger('click')

    expect(uiStore.taskGroupBy).toBe('none')
    expect(wrapper.find('[data-task-group-by] option[value="status"]').exists()).toBe(false)
    expect(wrapper.find('[data-task-board-grouping]').exists()).toBe(false)
  })

  it('shows the active grouping in board mode', async () => {
    const { wrapper } = mountView()

    await wrapper.find('[data-task-view-board]').trigger('click')

    expect(wrapper.find('[data-task-board-grouping]').exists()).toBe(true)
  })

  it('jumps to the task sheet and closes the view', async () => {
    const { wrapper, docStore, second, task2 } = mountView()
    const uiStore = useUiStore()

    await wrapper
      .find(`[data-task-row="${second.id}:${task2.id}"] [data-task-title]`)
      .trigger('click')
    await flushPromises()

    expect(uiStore.taskViewOpen).toBe(false)
    expect(docStore.activeSheetId).toBe(second.id)
    expect(docStore.selectedNodeId).toBe(task2.id)
  })

  it('shows an empty state when the workbook has no tasks', () => {
    const docStore = useDocumentStore()
    docStore.loadWorkbook(createWorkbookFromSheet(createBlankSheet()))

    const wrapper = mount(TaskView, { global: { plugins: [pinia] } })
    expect(wrapper.find('[data-task-empty]').exists()).toBe(true)
  })

  it('labels root-level task groups as the central topic', () => {
    const docStore = useDocumentStore()
    const sheet = createBlankSheet('画布 1', '根主题')
    sheet.root.markers = [{ type: 'progress', value: '50' }]
    docStore.loadWorkbook(createWorkbookFromSheet(sheet))

    const uiStore = useUiStore()
    uiStore.setLocale('zh')
    uiStore.setTaskGroupBy('branch')

    const wrapper = mount(TaskView, { global: { plugins: [pinia] } })
    expect(wrapper.find('[data-task-group-header]').text()).toContain('中心主题')
  })
})
