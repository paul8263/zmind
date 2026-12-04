import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('zmind.ui.onboarded', '1')
    localStorage.setItem('zmind.ui.locale', 'zh')
    localStorage.setItem('zmind.ui.inspector', '0')
    localStorage.setItem('zmind.ui.outline', '0')
  })
  await page.goto('/')
})

test('aggregates priority and progress markers into a task view', async ({ page }) => {
  const node = page.locator('[data-node-id][data-depth="2"]').first()
  await node.click()

  await page.locator('[data-toggle-inspector]').click()
  await page.locator('[data-inspector-tab="markers"]').click()

  const panel = page.locator('[data-marker-panel]')
  await panel.locator('[data-marker-option="priority|red|1"]').click()
  await panel.locator('[data-marker-option="progress||50"]').click()

  await page.locator('[data-toggle-tasks]').click()

  await expect(page.locator('[data-task-view]')).toBeVisible()
  await expect(page.locator('[data-task-row]')).toHaveCount(1)

  const row = page.locator('[data-task-row]').first()
  await row.locator('[data-task-done]').check()
  await expect(row.locator('[data-task-progress]')).toHaveValue('100')

  await page.locator('[data-task-view-board]').click()
  await expect(page.locator('[data-task-column]')).toHaveCount(3)
  await expect(page.locator('[data-task-column="done"] [data-task-card]')).toHaveCount(1)

  await page.locator('[data-task-column="done"] [data-task-title]').click()
  await expect(page.locator('[data-task-view]')).toHaveCount(0)
  await expect(page.locator('[data-mindmap-canvas]')).toBeVisible()
})

test('moves a task between board columns by dragging', async ({ page }) => {
  const node = page.locator('[data-node-id][data-depth="2"]').first()
  await node.click()

  await page.locator('[data-toggle-inspector]').click()
  await page.locator('[data-inspector-tab="markers"]').click()
  await page.locator('[data-marker-option="priority|red|1"]').click()

  await page.locator('[data-toggle-tasks]').click()
  await page.locator('[data-task-view-board]').click()

  const todoCard = page.locator('[data-task-column="todo"] [data-task-card]')
  await expect(todoCard).toHaveCount(1)

  await todoCard.dragTo(page.locator('[data-task-column="doing"]'))

  await expect(page.locator('[data-task-column="doing"] [data-task-card]')).toHaveCount(1)
  await expect(page.locator('[data-task-column="todo"] [data-task-card]')).toHaveCount(0)
})
