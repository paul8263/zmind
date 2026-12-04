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

function canvas(page: import('@playwright/test').Page) {
  return page.locator('[data-mindmap-canvas]')
}

test('copies a subtree and pastes it into another sheet', async ({ page }) => {
  const view = canvas(page)
  const source = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '快速记录' })

  await source.click()
  await page.keyboard.press('Control+c')

  await page.locator('[data-sheet-add]').click()
  await expect(view).toHaveAttribute('data-total-nodes', '1')

  await page.keyboard.press('Control+v')

  await expect(view).toHaveAttribute('data-total-nodes', '5')
  await expect(view.locator('[data-node-content]').getByText('快速记录')).toBeVisible()
})

test('cuts a subtree, undoes it, and creates a duplicate', async ({ page }) => {
  const view = canvas(page)
  const branch = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '自动布局' })

  await branch.click()
  await page.keyboard.press('Control+x')
  await expect(view).toHaveAttribute('data-total-nodes', '9')

  await page.keyboard.press('Control+z')
  await expect(view).toHaveAttribute('data-total-nodes', '13')

  const restored = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '自动布局' })
  await restored.click()
  await page.keyboard.press('Control+d')

  await expect(view).toHaveAttribute('data-total-nodes', '17')
  await expect(
    page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '自动布局' }),
  ).toHaveCount(2)
})

test('searches a collapsed branch and expands it on jump', async ({ page }) => {
  const view = canvas(page)
  const branch = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '自动布局' })

  await branch.click()
  await page.keyboard.press('Space')
  await expect(view).toHaveAttribute('data-total-nodes', '10')

  await page.keyboard.press('Control+f')
  const input = page.locator('[data-search-input]')
  await expect(input).toBeVisible()
  await input.fill('节点自动排布')
  await expect(page.locator('[data-search-result]')).toHaveCount(1)

  await input.press('Enter')

  await expect(view).toHaveAttribute('data-total-nodes', '13')
  await expect(page.locator('[data-node-id][data-search-state="active"]')).toHaveCount(1)
})

test('searches notes and replaces titles', async ({ page }) => {
  const view = canvas(page)
  const branch = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '快速记录' })

  await page.locator('[data-toggle-inspector]').click()
  await branch.click()
  await page.locator('[data-inspector-tab="content"]').click()
  await page.locator('[data-notes-input]').fill('a friendly reminder')
  await page.locator('[data-notes-preview-toggle]').click()
  await expect(branch.locator('[data-node-indicator="notes"]')).toBeVisible()

  await page.keyboard.press('Control+f')
  const input = page.locator('[data-search-input]')
  await input.fill('friendly')
  await expect(page.locator('[data-search-result]')).toHaveCount(1)
  await expect(page.locator('[data-search-field="notes"]')).toBeVisible()

  await page.keyboard.press('Control+h')
  await input.fill('快速记录')
  await page.locator('[data-search-replacement]').fill('Quick capture')
  await page.locator('[data-search-replace-all]').click()

  await expect(view.locator('[data-node-content]').getByText('Quick capture')).toBeVisible()
  await expect(view.locator('[data-node-content]').getByText('快速记录')).toHaveCount(0)

  await page.locator('[data-search-close]').click()
  await page.keyboard.press('Control+z')
  await expect(view.locator('[data-node-content]').getByText('快速记录')).toBeVisible()
})

test('edits notes, previews markdown and links to another topic', async ({ page }) => {
  await page.locator('[data-toggle-inspector]').click()
  const branch = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '快速记录' })
  await branch.click()
  await page.locator('[data-inspector-tab="content"]').click()

  await page.locator('[data-notes-input]').fill('Hello **world**')
  await page.locator('[data-notes-preview-toggle]').click()

  await expect(page.locator('[data-notes-preview] strong')).toHaveText('world')
  await expect(branch.locator('[data-node-indicator="notes"]')).toBeVisible()

  await page.locator('[data-notes-pick-link]').click()
  await expect(page.locator('[data-node-picker]')).toBeVisible()
  await page.locator('[data-node-picker-item]').nth(1).click()

  await expect(page.locator('[data-notes-link-node]')).toBeVisible()
  await expect(branch.locator('[data-node-indicator="link"]')).toBeVisible()
})

test('keeps a hyperlink after the node loses focus and is reselected', async ({ page }) => {
  await page.locator('[data-toggle-inspector]').click()
  const branch = page.locator('[data-node-id][data-depth="1"]').filter({ hasText: '快速记录' })
  await branch.click()
  await page.locator('[data-inspector-tab="content"]').click()

  const input = page.locator('[data-notes-link-input]')
  await input.fill('example.com')

  await page.locator('[data-mindmap-canvas]').click({ position: { x: 8, y: 8 } })
  await branch.click()

  await expect(branch.locator('[data-node-indicator="link"]')).toBeVisible()
  await expect(page.locator('[data-notes-link-input]')).toHaveValue('https://example.com')
})

test('alt-drags a node to copy it', async ({ page }) => {
  const view = canvas(page)
  const before = Number(await view.getAttribute('data-total-nodes'))
  const source = page.locator('[data-node-id][data-depth="2"]').nth(0)
  const target = page.locator('[data-node-id][data-depth="2"]').nth(1)
  const sourceId = await source.getAttribute('data-node-id')
  const sourceBox = await source.boundingBox()
  const targetBox = await target.boundingBox()
  if (!sourceId || !sourceBox || !targetBox) throw new Error('missing drag bounds')

  await page.keyboard.down('Alt')
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2 + 10,
    sourceBox.y + sourceBox.height / 2,
    { steps: 3 },
  )
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, {
    steps: 8,
  })

  await expect(page.locator('[data-drag-ghost]')).toHaveAttribute('data-drag-copy', 'true')
  await page.mouse.up()
  await page.keyboard.up('Alt')

  await expect(view).toHaveAttribute('data-total-nodes', String(before + 1))
  await expect(page.locator(`[data-node-id="${sourceId}"]`)).toHaveCount(1)
})
