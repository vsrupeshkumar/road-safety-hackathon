import { test, expect, type Page } from '@playwright/test'

function control(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

test('hospital fit keeps every link reachable above the player and away from controls', async ({
  page,
}) => {
  await page.goto('/#ride')
  await control(page, 'Hospitals').click()
  const pins = page.locator('a.resource')
  await expect(pins).toHaveCount(10)
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [560, 680],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          pins.evaluateAll((links) => {
            const boxes = links.map((link) => link.getBoundingClientRect())
            return links
              .filter((link, i) => {
                const { left, top, width, height } = boxes[i]
                const centerX = left + width / 2
                const centerY = top + height / 2
                return (
                  !link.contains(document.elementFromPoint(centerX, centerY)) ||
                  boxes.some(
                    (other, j) => j !== i && Math.hypot(left - other.left, top - other.top) < width,
                  )
                )
              })
              .map((link) => link.getAttribute('title'))
          }),
        { message: `Hospital markers at ${width}px` },
      )
      .toEqual([])
  }
  await control(page, 'Zoom in').click()
  await control(page, 'Fit route').click()
  await expect(control(page, 'Hospitals')).toHaveAttribute('aria-pressed', 'true')
})

test('map keyboard navigation, full-screen focus and layer dismissal', async ({ page }) => {
  await page.goto('/#ride')
  await control(page, 'Route').click()
  const canvas = page.locator('.map canvas')
  await canvas.press('ArrowLeft')
  await expect(control(page, 'Fit route')).toBeVisible()
  await canvas.press('Home')
  await expect(control(page, 'Route')).toBeVisible()
  await control(page, 'Expand map').click()
  await control(page, 'Map layers').click()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Road hazards')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(control(page, 'Map layers')).toBeFocused()
  await expect(page.locator('.layerBox')).toHaveCount(0)
  await expect(control(page, 'Close full map')).toBeVisible()
  await expect(page.locator('.player')).toHaveJSProperty('inert', true)
  await page.keyboard.press('Escape')
  await expect(control(page, 'Expand map')).toBeFocused()
  await expect(page.locator('.player')).toHaveJSProperty('inert', false)
  await control(page, 'Map layers').click()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Road hazards')).toBeFocused()
  await page.getByLabel('Mapped hospitals').check()
  await expect(page.getByLabel('Road hazards')).not.toBeChecked()
  await page.getByLabel('Road hazards').check()
  await expect(page.getByLabel('Mapped hospitals')).not.toBeChecked()
  await canvas.click({ position: { x: 15, y: 210 } })
  await expect(page.locator('.layerBox')).toHaveCount(0)
})

test('replay at either endpoint keeps the rider off the place label', async ({ page }) => {
  await page.goto('/#ride')
  await control(page, 'Route').click()
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    const seek = page.getByRole('slider', { name: 'Route distance' })
    await expect
      .poll(() => seek.evaluate((el) => el.getBoundingClientRect().height))
      .toBeGreaterThanOrEqual(24)
    for (const key of ['Home', 'End']) {
      await seek.press(key)
      await expect
        .poll(() =>
          page.evaluate(() => {
            const rider = document.querySelector('.rider')?.getBoundingClientRect()
            if (!rider) return false
            return Array.from(document.querySelectorAll('.origin span, .end span')).every(
              (label) => {
                const rect = label.getBoundingClientRect()
                return (
                  rect.bottom <= rider.top ||
                  rect.top >= rider.bottom ||
                  rect.left >= rider.right ||
                  rect.right <= rider.left
                )
              },
            )
          }),
        )
        .toBe(true)
    }
  }
})
