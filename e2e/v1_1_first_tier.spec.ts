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

test('creates one brace summary for adjacent topics', async ({ page }) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="summary"]').click()

  await expect(page.locator('[data-summary-id]')).toHaveCount(1)
  await expect(page.locator('[data-summary-path]')).toHaveCount(1)
  await expect(page.locator('[data-summary-path]')).toHaveAttribute('d', /Q/)
})

test('creates separate summaries for non-adjacent topics', async ({ page }) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(2).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="summary"]').click()

  await expect(page.locator('[data-summary-id]')).toHaveCount(2)
  await expect(page.locator('[data-summary-path]')).toHaveCount(2)
})

test('keeps a summary group adjacent after switching to mind-map and releases it after deletion', async ({
  page,
}) => {
  const branches = page.locator('[data-node-id][data-depth="1"]')

  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="summary"]').click()
  await expect(page.locator('[data-summary-id]')).toHaveCount(1)

  await page.locator('[data-structure-select]').selectOption('mind-map')
  await expect(page.locator('[data-summary-id]')).toHaveCount(1)
  await expect(page.locator('[data-summary-path]')).toHaveAttribute('d', /Q/)

  const rootBox = await page
    .locator('[data-node-id][data-depth="0"]')
    .boundingBox()
  const firstBox = await branches.nth(0).boundingBox()
  const secondBox = await branches.nth(1).boundingBox()
  if (!rootBox || !firstBox || !secondBox) throw new Error('missing node bounds')

  const rootCenter = rootBox.x + rootBox.width / 2
  const firstRight = firstBox.x + firstBox.width / 2 >= rootCenter
  const secondRight = secondBox.x + secondBox.width / 2 >= rootCenter
  expect(firstRight).toBe(secondRight)

  await page.locator('[data-entity-delete]').click()
  await expect(page.locator('[data-summary-id]')).toHaveCount(0)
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

  const path = page.locator('[data-relationship-path]')
  await expect(path).toHaveAttribute('marker-end', /zmind-arrow-end-/)
  await expect(path).not.toHaveAttribute('marker-start', /./)

  await page.locator('[data-entity-arrow]').selectOption('both')
  await expect(path).toHaveAttribute('marker-start', /zmind-arrow-start-/)
  await expect(path).toHaveAttribute('marker-end', /zmind-arrow-end-/)

  const startMarker = page.locator('marker[id^="zmind-arrow-start-"]')
  const endMarker = page.locator('marker[id^="zmind-arrow-end-"]')
  await expect(startMarker).toHaveAttribute('orient', /^-?\d+(\.\d+)?$/)
  await expect(startMarker).toHaveAttribute('markerWidth', '9')
  await expect(startMarker).toHaveAttribute('refX', '7')
  await expect(startMarker).toHaveAttribute('markerUnits', 'userSpaceOnUse')
  await expect(endMarker).toHaveAttribute('orient', /^-?\d+(\.\d+)?$/)
  await expect(endMarker).toHaveAttribute('markerWidth', '9')
  await expect(endMarker).toHaveAttribute('refX', '7')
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
  await page.locator('[data-inspector-tab="content"]').click()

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

  await image.dblclick()
  await expect(page.locator('[data-image-preview-dialog]')).toBeVisible()
  const preview = page.locator('[data-image-preview-image]')
  await expect(preview).toBeVisible()

  const initialTransform = await preview.evaluate((element) => getComputedStyle(element).transform)
  await preview.hover()
  await page.mouse.wheel(0, -300)
  const zoomedTransform = await preview.evaluate((element) => getComputedStyle(element).transform)
  expect(zoomedTransform).not.toBe(initialTransform)

  const previewBox = await preview.boundingBox()
  expect(previewBox).not.toBeNull()
  if (!previewBox) throw new Error('missing preview image box')
  await page.mouse.move(
    previewBox.x + previewBox.width / 2,
    previewBox.y + previewBox.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(
    previewBox.x + previewBox.width / 2 + 60,
    previewBox.y + previewBox.height / 2 + 40,
    { steps: 5 },
  )
  await page.mouse.up()
  const pannedTransform = await preview.evaluate((element) => getComputedStyle(element).transform)
  expect(pannedTransform).not.toBe(zoomedTransform)

  await page.keyboard.press('Escape')
  await expect(page.locator('[data-image-preview-dialog]')).toBeHidden()

  await image.hover()
  await page.locator('[data-node-image-zoom]').click()
  await expect(page.locator('[data-image-preview-dialog]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-image-preview-dialog]')).toBeHidden()
})

async function createRelationship(page: import('@playwright/test').Page) {
  const branches = page.locator('[data-node-id][data-depth="1"]')
  await branches.nth(0).click()
  await branches.nth(1).click({ modifiers: ['Control'] })
  await branches.nth(0).click({ button: 'right' })
  await page.locator('[data-context-item="relationship"]').click()
  await expect(page.locator('[data-relationship-id]')).toHaveCount(1)
  return branches
}

test('switches relationship line types and keeps orthogonal segments axis aligned', async ({
  page,
}) => {
  await createRelationship(page)
  const path = page.locator('[data-relationship-path]')
  const line = page.locator('[data-entity-line]')

  await line.selectOption('bezier')
  await expect(path).toHaveAttribute('d', /C/)
  await expect(page.locator('[data-relationship-control]')).toHaveCount(2)

  await line.selectOption('polyline')
  await expect(path).toHaveAttribute('d', /L/)
  await expect(page.locator('[data-relationship-control]')).toHaveCount(2)

  await line.selectOption('straight')
  await expect(page.locator('[data-relationship-control]')).toHaveCount(0)

  await line.selectOption('orthogonal')
  await expect(page.locator('[data-relationship-control]')).toHaveCount(2)
  await expect(path).not.toHaveAttribute('d', /L/)
  await expect
    .poll(async () => ((await path.getAttribute('d'))?.match(/[HV]/g) ?? []).length)
    .toBe(3)
})

test('changes relationship color with the shared color picker', async ({ page }) => {
  await createRelationship(page)
  const path = page.locator('[data-relationship-path]')
  const trigger = page.locator('[data-color-trigger="relationshipColor"]')

  await trigger.click()
  await expect(page.locator('[data-color-popover="relationshipColor"]')).toBeVisible()
  await page.locator('[data-color-swatch="#3b82f6"]').click()
  await expect(path).toHaveAttribute('stroke', '#3b82f6')
  await expect(page.locator('[data-color-popover="relationshipColor"]')).toHaveCount(0)
})

test('edits a relationship label by double-clicking the line', async ({ page }) => {
  await createRelationship(page)

  const point = await page.locator('[data-relationship-hit]').first().evaluate((element) => {
    const path = element as SVGPathElement
    const position = path.getPointAtLength(path.getTotalLength() / 2)
    const matrix = path.getScreenCTM()
    if (!matrix) return null
    const screen = new DOMPoint(position.x, position.y).matrixTransform(matrix)
    return { x: screen.x, y: screen.y }
  })
  if (!point) throw new Error('missing relationship hit point')

  await page.mouse.dblclick(point.x, point.y)
  const editor = page.locator('[data-relationship-label-editor]')
  await expect(editor).toBeVisible()
  await editor.fill('重要关系')
  await editor.press('Enter')

  await expect(page.locator('[data-relationship-id] text')).toHaveText('重要关系')
  await expect(editor).toHaveCount(0)

  await page.mouse.dblclick(point.x, point.y)
  await expect(editor).toBeVisible()
  await editor.fill('不要保存')
  await editor.press('Escape')
  await expect(page.locator('[data-relationship-id] text')).toHaveText('重要关系')
})

test('shows relationship handles only after selection and highlights on hover', async ({
  page,
}) => {
  await createRelationship(page)
  const view = canvas(page)

  await view.click({ position: { x: 20, y: 20 } })
  await expect(page.locator('[data-relationship-glow]')).toHaveCount(0)
  await expect(page.locator('[data-relationship-anchor]')).toHaveCount(0)
  await expect(page.locator('[data-relationship-control]')).toHaveCount(0)

  const point = await page.locator('[data-relationship-hit]').first().evaluate((element) => {
    const path = element as SVGPathElement
    const position = path.getPointAtLength(path.getTotalLength() / 2)
    const matrix = path.getScreenCTM()
    if (!matrix) return null
    const screen = new DOMPoint(position.x, position.y).matrixTransform(matrix)
    return { x: screen.x, y: screen.y }
  })
  if (!point) throw new Error('missing relationship hit point')

  await page.mouse.move(point.x, point.y)
  await expect(page.locator('[data-relationship-glow]')).toHaveCount(1)
  await expect(page.locator('[data-relationship-anchor]')).toHaveCount(0)

  await page.mouse.down()
  await page.mouse.up()
  await expect(page.locator('[data-relationship-glow]')).toHaveCount(1)
  await expect(page.locator('[data-relationship-anchor]')).toHaveCount(2)
  await expect(page.locator('[data-relationship-control]')).toHaveCount(2)

  await page.mouse.move(30, 30)
  await expect(page.locator('[data-relationship-glow]')).toHaveCount(1)

  await view.click({ position: { x: 20, y: 20 } })
  await expect(page.locator('[data-relationship-glow]')).toHaveCount(0)
  await expect(page.locator('[data-relationship-anchor]')).toHaveCount(0)
})

test('drags a relationship anchor onto another border and undoes it', async ({ page }) => {
  const branches = await createRelationship(page)
  const sourceBox = await branches.nth(0).boundingBox()
  const anchor = page.locator('[data-relationship-anchor="from"]')
  if (!sourceBox) throw new Error('missing source node bounds')

  const anchorBox = await anchor.boundingBox()
  if (!anchorBox) throw new Error('missing anchor handle')

  await page.mouse.move(
    anchorBox.x + anchorBox.width / 2,
    anchorBox.y + anchorBox.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y - 18,
    { steps: 12 },
  )
  await page.mouse.up()

  await expect
    .poll(async () => {
      const box = await anchor.boundingBox()
      return box ? Math.abs(box.y + box.height / 2 - sourceBox.y) : 999
    })
    .toBeLessThan(4)

  await page.keyboard.press('Control+z')

  await expect
    .poll(async () => {
      const box = await anchor.boundingBox()
      return box
        ? Math.abs(box.x + box.width / 2 - (sourceBox.x + sourceBox.width))
        : 999
    })
    .toBeLessThan(4)
})

test('drags a relationship control point and resets the path', async ({ page }) => {
  await createRelationship(page)
  await page.locator('[data-entity-line]').selectOption('bezier')

  const path = page.locator('[data-relationship-path]')
  const before = await path.getAttribute('d')
  const control = page.locator('[data-relationship-control="from"]')
  const controlBox = await control.boundingBox()
  if (!controlBox) throw new Error('missing control handle')

  await page.mouse.move(
    controlBox.x + controlBox.width / 2,
    controlBox.y + controlBox.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(controlBox.x + 90, controlBox.y + 110, { steps: 12 })
  await page.mouse.up()

  await expect.poll(async () => path.getAttribute('d')).not.toBe(before)

  await page.locator('[data-entity-reset-path]').click()
  await expect(page.locator('[data-relationship-control]')).toHaveCount(2)
})

test('drags an orthogonal control point and keeps three segments', async ({ page }) => {
  await createRelationship(page)
  const path = page.locator('[data-relationship-path]')
  const before = await path.getAttribute('d')
  const control = page.locator('[data-relationship-control="from"]')
  const controlBox = await control.boundingBox()
  if (!controlBox) throw new Error('missing orthogonal control handle')

  await page.mouse.move(
    controlBox.x + controlBox.width / 2,
    controlBox.y + controlBox.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(controlBox.x + 90, controlBox.y + 50, { steps: 12 })
  await page.mouse.up()

  await expect.poll(async () => path.getAttribute('d')).not.toBe(before)
  await expect
    .poll(async () => ((await path.getAttribute('d'))?.match(/[HV]/g) ?? []).length)
    .toBe(3)

  const fromBox = await page.locator('[data-relationship-control="from"]').boundingBox()
  const toBox = await page.locator('[data-relationship-control="to"]').boundingBox()
  expect(fromBox).not.toBeNull()
  expect(toBox).not.toBeNull()
  expect(
    Math.abs(
      fromBox!.x +
        fromBox!.width / 2 -
        (toBox!.x + toBox!.width / 2),
    ),
  ).toBeLessThan(2)
})

test('renders the relationship layer above topic nodes', async ({ page }) => {
  await createRelationship(page)

  const relationshipAboveNodes = await page.evaluate(() => {
    const node = document.querySelector('[data-node-id]')
    const relationship = document.querySelector('[data-relationship-id]')
    if (!node || !relationship) return false
    return Boolean(
      node.compareDocumentPosition(relationship) & Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  expect(relationshipAboveNodes).toBe(true)
})

