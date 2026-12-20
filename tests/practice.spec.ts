import { expect, test, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test('offline helmet and practice work with Space, preserving route, speed and surface', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('Shader Error')) errors.push(m.text())
  })
  await page.setViewportSize({ width: 1024, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=3d#ride')
  await expect(button(page, 'Offline ready')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.loadingStreet')).toHaveCount(0)
  await button(page, 'Change camera').click()
  await button(page, 'Play replay').click()
  await button(page, 'Brake practice').click()
  const distance = await page.getByLabel('Route distance').inputValue()
  const drill = page.getByRole('dialog')
  await expect(drill).toHaveAccessibleName('Brake practice')
  await button(page, 'Wet').click()
  await button(page, '30 km/h').click()
  await button(page, 'Start practice').click()
  await page.getByText('Brake now', { exact: true }).waitFor({ timeout: 8500 })
  await page.keyboard.press('Space')
  await expect(drill).toContainText('Reaction time')
  await expect(drill.locator('canvas')).toHaveAccessibleName(
    'Overhead comparison of stopping positions',
  )
  await expect(drill.locator('.runPlot b')).toHaveText(['30 km/h', '48 km/h'])
  const [a, b] = (await drill.locator('.runPlot strong').allTextContents()).map(Number.parseFloat)
  await expect(drill).toContainText(`cuts ${Math.abs(a - b).toFixed(1)} m`)
  await button(page, 'Change setup').click()
  await expect(button(page, 'Wet')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(button(page, 'Brake practice')).toBeFocused()
  await expect(button(page, 'Play replay')).toBeVisible()
  await expect(page.getByLabel('Route distance')).toHaveValue(distance)
  await expect(page.locator('.roadScene')).toHaveAttribute('data-wet', 'false')
  await expect(page.locator('.dial b')).toHaveText('48')
  expect(errors).toEqual([])
})
test('practice at phone widths handles early and missed taps and a lost graphics context', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=3d#ride')
  await button(page, 'Brake practice').click()
  await expect(button(page, 'Start practice')).toBeEnabled()
  const drill = page.getByRole('dialog')
  await drill.locator('canvas').dispatchEvent('webglcontextlost')
  await expect(drill).toContainText('Text mode')
  for (const width of [320, 375, 390, 768, 881, 1280]) {
    await page.setViewportSize({ width, height: 700 })
    expect(await drill.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Start practice').click()
  await page.locator('.brakePad').click()
  await expect(drill).toContainText('Too soon')
  await button(page, 'Try again').click()
  await expect(drill).toContainText('Crossing reached', { timeout: 10500 })
  await button(page, 'Try again').click()
  await page.getByText('Brake now', { exact: true }).waitFor({ timeout: 8000 })
  await page.locator('.brakePad').click()
  await expect(drill).toContainText('Reaction time')
  await button(page, 'Close practice').click()
  await expect(drill).toHaveCount(0)
})
