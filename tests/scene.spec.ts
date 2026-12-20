import { expect, test } from '@playwright/test'

test('3D replay moves offline, changes perspective and keeps distance across map switches', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?view=3d#ride')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Offline ready')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  const scene = page.locator('canvas.street')
  await expect(scene).toBeVisible()
  await expect(page.locator('.loadingStreet')).toHaveCount(0)
  const view = await scene.screenshot()
  await button('Change camera').click()
  await expect.poll(async () => view.equals(await scene.screenshot())).toBe(false)
  const distance = page.getByLabel('Route distance')
  const m = Number(await distance.inputValue())
  await button('Play replay').click()
  await expect.poll(async () => Number(await distance.inputValue())).toBeGreaterThan(m)
  await button('Pause replay').click()
  const paused = await distance.inputValue()
  await button('Route').click()
  await expect(page.locator('.map canvas')).toBeVisible()
  await expect(distance).toHaveValue(paused)
  await button('3D ride').click()
  await expect(page.locator('.loadingStreet')).toHaveCount(0)
  await expect(scene).toBeVisible()
  await expect(distance).toHaveValue(paused)
  await button('Jump to next hazard').click()
  const marker = page.locator('.streetWarning')
  await expect(marker).toContainText('Braking point in 66 m')
  await button('Trip forecast').click()
  await button('Wet road').click()
  await button('Close').click()
  await expect(marker).toContainText('Braking point in 51 m')
  await marker.click()
  await expect(page.getByRole('dialog')).toContainText('Confirmed by riders')
  expect(errors).toEqual([])
})

test('a lost WebGL context falls back to the working route with controls intact', async ({
  page,
}) => {
  await page.goto('/?view=3d#ride')
  await expect(page.locator('.loadingStreet')).toHaveCount(0)
  await page.locator('.street').dispatchEvent('webglcontextlost')
  await expect(page.getByRole('status')).toContainText('3D unavailable')
  await page.getByRole('button', { name: 'Jump to next hazard' }).click()
  await expect(page.locator('.advisory')).toContainText('Slow down')
  await expect(page.locator('.map canvas')).toBeVisible()
})

test('short phone layouts keep both ride actions clear of bottom navigation', async ({ page }) => {
  await page.goto('/?view=3d#ride')
  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [390, 740],
    [412, 780],
  ]) {
    await page.setViewportSize({ width, height })
    const layout = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      actions: document.querySelector('.sideFoot .actions')?.getBoundingClientRect().bottom,
      nav: document.querySelector('nav')?.getBoundingClientRect().top,
    }))
    expect(layout.width).toBe(width)
    expect(layout.actions).toBeLessThanOrEqual(layout.nav ?? 0)
  }
})

test('offline film can seek and exit without changing distance and respects reduced motion', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?view=3d#ride')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('Offline ready')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  const distance = page.getByLabel('Route distance')
  const before = await distance.inputValue()
  await button('Play film').click()
  await expect(button('Resume film')).toBeVisible()
  const slider = page.getByLabel('Film time')
  await expect(slider).toHaveValue('0')
  await slider.fill('11.5')
  await expect(page.locator('.trackingShot canvas')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.trackingText b')).toHaveText('494 m')
  await slider.fill('16')
  await expect(page.locator('.endCard')).toContainText('QR')
  await button('Replay film').click()
  await expect(button('Pause film')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(distance).toHaveValue(before)
  await expect(button('Play film')).toBeFocused()
})

test('the dock clears playback and offline controls on small and large desktops', async ({
  page,
}) => {
  await page.goto('/?view=3d#ride')
  await expect(page.getByRole('button', { name: 'Offline ready' })).toBeVisible()
  for (const width of [881, 900, 1000, 1001, 1024, 1221, 1366, 1440]) {
    await page.setViewportSize({ width, height: 720 })
    const [player, nav, offline] = await page.evaluate(() =>
      ['.player', 'nav', 'footer button'].map((s) => {
        const box = document.querySelector(s)?.getBoundingClientRect()
        if (!box) throw new Error(`Missing control ${s}`)
        return { left: box.left, right: box.right }
      }),
    )
    expect(player.right).toBeLessThan(nav.left)
    expect(nav.right).toBeLessThan(offline.left)
  }
})
