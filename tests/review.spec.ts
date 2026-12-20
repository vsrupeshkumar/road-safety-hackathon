import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('offline comparison shares the wet surface and holds the replay at the selected distance', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('Shader Error')) errors.push(m.text())
  })
  await page.setViewportSize({ width: 1280, height: 835 })
  await page.goto('/?view=3d#ride')
  await expect(button(page, 'Offline ready')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.loadingStreet')).toHaveCount(0)
  await button(page, 'Switch simulation to wet road').click()
  await expect(page.locator('.roadScene')).toHaveAttribute('data-wet', 'true')
  await button(page, 'Play replay').click()
  await button(page, 'Trip forecast').click()
  const before = await page.getByLabel('Route distance').inputValue()
  await expect(button(page, 'Wet road')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.testLane strong')).toHaveText(['55 m', '26 m'])
  await button(page, 'Run test').click()
  await expect(button(page, 'Pause')).toBeVisible()
  await button(page, 'Pause').click()
  const slider = page.getByLabel('Brake test time')
  await slider.fill('1.5')
  await expect(page.locator('.testLane strong')).toHaveText(['20 m', '12 m'])
  await expect(page.locator('.testLane').first()).toContainText('Reacting')
  await slider.fill('5')
  await expect(page.locator('.testLane').first()).toContainText('Braking')
  await expect(page.locator('.testLane').last()).toContainText('Stopped')
  await button(page, 'Dry road').click()
  await expect(page.locator('.testLane strong')).toHaveText(['40 m', '21 m'])
  await button(page, 'Close').click()
  await expect(page.getByLabel('Route distance')).toHaveValue(before)
  await expect(button(page, 'Play replay')).toBeVisible()
  await expect(page.locator('.roadScene')).toHaveAttribute('data-wet', 'false')
  expect(errors).toEqual([])
})

test('route overview, desk filters and map pin lead to the same offline replay', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/?view=3d#ride')
  await expect(button(page, 'Offline ready')).toBeVisible()
  await context.setOffline(true)
  await button(page, 'Open route map near Nayapalli').click()
  await expect(page.locator('.map canvas')).toBeVisible()
  await button(page, 'Hazard desk').click()
  await page.setViewportSize({ width: 320, height: 640 })
  const pins = page.locator('.reportMap .spot')
  await expect(pins).toHaveCount(4)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const markers = document.querySelectorAll('.reportMap .marker')
        const boxes = Array.from(markers, (node) => node.getBoundingClientRect())
        return boxes.every((a, i) =>
          boxes
            .slice(i + 1)
            .every(
              (b) =>
                Math.hypot(
                  a.x + a.width / 2 - b.x - b.width / 2,
                  a.y + a.height / 2 - b.y - b.height / 2,
                ) >=
                (a.width + b.width) / 2,
            ),
        )
      }),
    )
    .toBe(true)
  await page.getByRole('button', { name: /^Pending 1/ }).click()
  await expect(pins).toHaveCount(1)
  await expect(page.locator('.reportRow')).toHaveCount(1)
  await page.getByRole('button', { name: /^Confirmed 3/ }).click()
  await expect(pins).toHaveCount(3)
  await button(page, 'Pothole at 3330 m').click()
  await button(page, 'Review approach in 3D').click()
  await expect(page.locator('.streetWarning')).toContainText('Braking point in 66 m')
  await expect(page.getByLabel('Route distance')).toHaveValue('3224')
  await button(page, 'Event log').click()
  await page.getByLabel('Search events').fill('pothole')
  await expect(page.locator('.feed .event')).toHaveCount(1)
  await page.getByLabel('Search events').fill('missing')
  await button(page, 'Clear filters').click()
  await expect(page.locator('.feed .event')).toHaveCount(4)
})
