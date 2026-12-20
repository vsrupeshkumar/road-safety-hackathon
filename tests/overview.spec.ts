import { expect, test } from '@playwright/test'

test('the landing page explains the project, shows live engine values and opens the demo', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('pothole')
  await expect(page.getByText('Simulation').first()).toBeVisible()
  await expect(page.locator('.ovVerdict')).toContainText('to stop')
  await page.locator('.ovCalc input[type=range]').first().fill('80')
  await page.getByRole('button', { name: 'Wet' }).click()
  await expect(page.locator('.ovVerdict')).toContainText('too long')
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /What was hard/ })).toBeVisible()
  await expect(page.getByText('No emergency service is connected')).toBeVisible()
  await page
    .getByRole('button', { name: /Open the demo/ })
    .first()
    .click()
  await expect(page).toHaveURL(/#ride$/)
  await expect(page.locator('.map canvas')).toBeVisible()
  await expect(page.locator('canvas.street')).toHaveCount(0)
  await page.getByRole('button', { name: 'RoadRelay home' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('pothole')
})

test('the landing page fits a phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(width).toBe(360)
})
