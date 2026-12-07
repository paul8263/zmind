import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('zmind.ui.onboarded', '1')
    localStorage.setItem('zmind.ui.locale', 'zh')
    localStorage.setItem('zmind.ui.inspector', '0')
    localStorage.setItem('zmind.ui.outline', '0')
  })
  await page.goto('/')
})

async function revealHud(page: Page) {
  await page.mouse.move(8, 8)
}

test('presents branch by branch with focus following, laser and exit', async ({ page }) => {
  const canvas = page.locator('[data-mindmap-canvas]')
  await expect(canvas).toHaveAttribute('data-total-nodes', '13')

  await page.locator('[data-start-presentation]').click()
  await expect(page.locator('[data-presentation="true"]')).toBeVisible()
  await expect(page.locator('header')).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-total-nodes', '1')
  await expect(page.locator('[data-presentation-step="0"]')).toBeVisible()
  await expect(page.locator('[data-presentation-total="13"]')).toBeVisible()

  await revealHud(page)
  await page.locator('[data-presentation-next]').click()
  await expect(canvas).toHaveAttribute('data-total-nodes', '4')

  const before = await page.locator('[data-canvas-transform]').getAttribute('style')
  await page.locator('[data-presentation-next]').click()
  await expect(canvas).toHaveAttribute('data-total-nodes', '7')
  await page.waitForTimeout(450)
  const after = await page.locator('[data-canvas-transform]').getAttribute('style')
  expect(after).not.toBe(before)

  const activeBefore = await canvas.getAttribute('data-presentation-active-node')
  await page.keyboard.press('ArrowDown')
  await expect
    .poll(() => canvas.getAttribute('data-presentation-active-node'))
    .not.toBe(activeBefore)

  await page.keyboard.press('ArrowLeft')
  await expect(canvas).toHaveAttribute('data-total-nodes', '7')

  await page.keyboard.press('ArrowLeft')
  await expect(canvas).toHaveAttribute('data-total-nodes', '4')

  await page.keyboard.press('ArrowRight')
  await expect(canvas).toHaveAttribute('data-total-nodes', '7')

  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(canvas).toHaveAttribute('data-total-nodes', '7')

  await page.keyboard.press('Home')
  await expect(canvas).toHaveAttribute('data-total-nodes', '1')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowDown')

  await revealHud(page)
  await page.locator('[data-presentation-keep-expanded]').click()
  await page.keyboard.press('ArrowRight')
  await expect(canvas).toHaveAttribute('data-total-nodes', '10')

  await page.keyboard.press('l')
  await expect(page.locator('[data-laser-pointer]')).toBeVisible()
  await page.mouse.move(320, 240)
  await expect(page.locator('[data-laser-pointer]')).toBeVisible()

  await page.keyboard.press('l')
  await expect(page.locator('[data-laser-pointer]')).toHaveCount(0)

  await revealHud(page)
  await page.locator('[data-presentation-exit]').click()
  await expect(page.locator('header')).toBeVisible()
  await expect(canvas).toHaveAttribute('data-total-nodes', '13')
})

test('offers a presentation outline export entry', async ({ page }) => {
  await page.locator('[data-export-toggle]').click()
  await expect(page.locator('[data-export-presentation-outline]')).toBeVisible()
})
