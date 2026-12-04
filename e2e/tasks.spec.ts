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
  await panel.locator('[data-marker-option="star|red|"]').click()

  await page.locator('[data-toggle-tasks]').click()

  await expect(page.locator('[data-task-view]')).toBeVisible()
  await expect(page.locator('[data-task-row]')).toHaveCount(1)

  const row = page.locator('[data-task-row]').first()
  await expect(row.locator('[data-task-markers] [data-marker-icon]')).toHaveCount(1)
  await row.locator('[data-task-done]').check()
  await expect(row.locator('[data-task-progress]')).toHaveValue('100')

  await page.locator('[data-task-view-board]').click()
  await expect(page.locator('[data-task-column]')).toHaveCount(3)
  await expect(page.locator('[data-task-column="done"] [data-task-card]')).toHaveCount(1)
  await expect(
    page.locator('[data-task-column="done"] [data-task-card] [data-task-markers]'),
  ).toBeVisible()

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

  const handle = page.locator('[data-task-column="todo"] [data-task-drag-handle]').first()
  const target = page.locator('[data-task-column="doing"]')
  const handleBox = await handle.boundingBox()
  const targetBox = await target.boundingBox()
  if (!handleBox || !targetBox) throw new Error('missing drag bounds')

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, {
    steps: 12,
  })

  await expect(page.locator('[data-task-drag-ghost]')).toBeVisible()
  await expect(target).toHaveClass(/ring-2/)

  await page.mouse.up()

  await expect(page.locator('[data-task-drag-ghost]')).toHaveCount(0)
  await expect(page.locator('[data-task-column="doing"] [data-task-card]')).toHaveCount(1)
  await expect(page.locator('[data-task-column="todo"] [data-task-card]')).toHaveCount(0)
})

test('opens the task view from the marker panel', async ({ page }) => {
  const node = page.locator('[data-node-id][data-depth="2"]').first()
  await node.click()

  await page.locator('[data-toggle-inspector]').click()
  await page.locator('[data-inspector-tab="markers"]').click()

  await expect(page.locator('[data-marker-task-attributes]')).toBeVisible()
  await page.locator('[data-marker-open-tasks]').click()

  await expect(page.locator('[data-task-view]')).toBeVisible()
})

test('groups board columns by priority and hides the status grouping option', async ({ page }) => {
  const nodes = page.locator('[data-node-id][data-depth="2"]')

  await nodes.nth(0).click()
  await page.locator('[data-toggle-inspector]').click()
  await page.locator('[data-inspector-tab="markers"]').click()
  await page.locator('[data-marker-option="priority|red|1"]').click()

  await nodes.nth(1).click()
  await page.locator('[data-marker-option="priority|orange|2"]').click()

  await page.locator('[data-toggle-tasks]').click()
  await page.locator('[data-task-view-board]').click()

  await expect(page.locator('[data-task-group-by] option[value="status"]')).toHaveCount(0)

  await page.locator('[data-task-group-by]').selectOption('priority')

  await expect(page.locator('[data-task-board-grouping]')).toContainText('按优先级')
  await expect(page.locator('[data-task-board-group-header]')).toHaveCount(2)
  await expect(
    page.locator('[data-task-board-group-header]').filter({ hasText: 'P1' }),
  ).toHaveCount(1)
  await expect(
    page.locator('[data-task-board-group-header]').filter({ hasText: 'P2' }),
  ).toHaveCount(1)
})
