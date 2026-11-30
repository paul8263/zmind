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

test('selects multiple topics and deletes them together', async ({ page }) => {
  const view = canvas(page)
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })

  await expect(page.locator('[data-node-id][data-selected="true"]')).toHaveCount(2)

  await page.keyboard.press('Delete')

  await expect(view).toHaveAttribute('data-total-nodes', '5')
})

test('selects topics with a shift marquee', async ({ page }) => {
  const view = canvas(page)
  const box = await view.boundingBox()
  if (!box) throw new Error('missing canvas bounds')

  await page.keyboard.down('Shift')
  await page.mouse.move(box.x + 12, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 12, box.y + box.height - 12, { steps: 10 })
  await page.mouse.up()
  await page.keyboard.up('Shift')

  const selected = await page.locator('[data-node-id][data-selected="true"]').count()
  expect(selected).toBeGreaterThan(1)
})

test('collapses and expands the whole map from the canvas menu', async ({ page }) => {
  const view = canvas(page)

  await view.click({ position: { x: 10, y: 10 }, button: 'right' })
  await page.locator('[data-context-item="collapse-all"]').click()
  await expect(view).toHaveAttribute('data-total-nodes', '1')

  await view.click({ position: { x: 10, y: 10 }, button: 'right' })
  await page.locator('[data-context-item="expand-all"]').click()
  await expect(view).toHaveAttribute('data-total-nodes', '13')
})

test('switches to the new layout structures', async ({ page }) => {
  const view = canvas(page)
  const select = page.locator('[data-structure-select]')

  for (const structure of ['mind-map', 'fishbone', 'timeline', 'bracket']) {
    await select.selectOption(structure)
    await expect(view).toHaveAttribute('data-total-nodes', '13')
  }
})

test('creates a relationship, a boundary and a summary', async ({ page }) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="relationship"]').click()

  await expect(page.locator('[data-relationship-id]')).toHaveCount(1)
  await expect(page.locator('[data-entity-panel]')).toBeVisible()

  await page.locator('[data-entity-delete]').click()
  await expect(page.locator('[data-relationship-id]')).toHaveCount(0)

  await branches.nth(0).click()
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="boundary"]').click()
  await expect(page.locator('[data-boundary-id]')).toHaveCount(1)

  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="summary"]').click()
  await expect(page.locator('[data-summary-id]')).toHaveCount(1)
})

test('renders independent start and end arrows for relationships', async ({ page }) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="relationship"]').click()

  const path = page.locator('[data-relationship-id] path')
  await expect(path).toHaveAttribute('marker-end', /zmind-arrow-end-/)
  await expect(path).not.toHaveAttribute('marker-start', /./)

  await page.locator('[data-entity-arrow]').selectOption('both')
  await expect(path).toHaveAttribute('marker-start', /zmind-arrow-start-/)
  await expect(path).toHaveAttribute('marker-end', /zmind-arrow-end-/)

  const startMarker = page.locator('marker[id^="zmind-arrow-start-"]')
  const endMarker = page.locator('marker[id^="zmind-arrow-end-"]')
  await expect(startMarker).toHaveAttribute('orient', 'auto-start-reverse')
  await expect(startMarker).toHaveAttribute('markerWidth', '8')
  await expect(startMarker).toHaveAttribute('markerUnits', 'userSpaceOnUse')
  await expect(endMarker).toHaveAttribute('orient', 'auto')
  await expect(endMarker).toHaveAttribute('markerWidth', '8')
})

test('searches inside the outline and jumps to a match', async ({ page }) => {
  await page.locator('[data-toggle-outline]').click()
  await page.locator('[data-outline-search-toggle]').click()

  const input = page.locator('[data-outline-search]')
  await input.fill('自动布局')
  await expect(page.locator('[data-outline-match="true"]')).toHaveCount(1)

  await input.press('Enter')

  await expect(
    page.locator('[data-node-id][data-selected="true"]').filter({ hasText: '自动布局' }),
  ).toHaveCount(1)
})

test('applies a style to every selected topic', async ({ page }) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await page.locator('[data-toggle-inspector]').click()
  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await page.locator('[data-inspector-tab="style"]').click()
  await page.locator('[data-shape="rect"]').click()

  await expect(branches.nth(0)).toHaveCSS('border-radius', '0px')
  await expect(branches.nth(1)).toHaveCSS('border-radius', '0px')
})

test('inserts an image into a topic without squeezing the title', async ({ page }) => {
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAYAAABxLb1rAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAMrSURBVHhe7dQxAQAgDMCwqUMYmvAHPxaaI08FdNY+F6Bo/gBQYYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYBAlkGCGQZIJBlgECWAQJZBghkGSCQZYBAlgECWQYIZBkgkGWAQJYD56yT5kpd2uNAAAAAASUVORK5CYII='
  const branch = page.locator('[data-node-id][data-depth="1"]').first()

  await page.locator('[data-toggle-inspector]').click()
  await branch.click()
  await page.locator('[data-inspector-tab="image"]').click()

  const chooserPromise = page.waitForEvent('filechooser')
  await page.locator('[data-image-insert]').click()
  const chooser = await chooserPromise
  await chooser.setFiles({
    name: 'large.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })

  await expect(page.locator('[data-image-preview]')).toBeVisible()
  const image = branch.locator('[data-node-image] img')
  await expect(image).toBeVisible()
  await expect(image).toHaveCSS('max-width', '160px')

  const imageBox = await image.boundingBox()
  expect(imageBox).not.toBeNull()
  expect(imageBox?.width ?? 0).toBeLessThanOrEqual(161)

  const titleBox = await branch.locator('[data-node-content] > span').boundingBox()
  expect(titleBox).not.toBeNull()
  expect(titleBox?.width ?? 0).toBeGreaterThan(100)
})

