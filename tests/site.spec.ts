import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
async function begin(p: Page) {
  await p.goto('/#ride')
  await expect(button(p, 'Offline ready')).toBeVisible()
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}
async function simulate(p: Page, pattern: RegExp) {
  await button(p, 'Simulate event').click()
  await button(p, pattern).click()
}
test('network disabled, offline reload mid-check, single sync on return', async ({
  page,
  context,
}) => {
  const responses: number[] = []
  page.on('response', (r) => {
    if (r.url().endsWith('/api/drills')) responses.push(r.status())
  })
  await begin(page)
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Route').click()
  await expect(page.locator('.brand img')).toHaveJSProperty('complete', true)
  await expect(page.locator('.instrument .dial svg')).toBeVisible()
  await expect(page.locator('.instrument .stats')).toContainText('48 km/h')
  await expect(page.locator('.advisory')).toContainText('Pothole ahead')
  await expect
    .poll(() => page.evaluate(() => document.querySelector('canvas')?.width))
    .toBeGreaterThan(1000)
  await simulate(page, /Rider fall/)
  await expect(page.getByRole('dialog')).toContainText('Are you OK?')
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Queued offline', { timeout: 16000 })
  await expect(page.locator('.qr svg').first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('No help dispatched')
  expect(responses).toHaveLength(0)
  await context.setOffline(false)
  await expect(page.getByRole('dialog')).toContainText('Acknowledged')
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Acknowledged')
  expect(responses).toEqual([201])
})
test('cancel a fall, ignore parked drops and merge, clear and restore local evidence', async ({
  page,
}) => {
  await begin(page)
  await simulate(page, /Rider fall/)
  await button(page, 'I’m OK').click()
  await expect(page.locator('.feed')).toContainText('Rider confirmed OK')
  await simulate(page, /Parked bike drop/)
  await expect(page.locator('.feed')).toContainText('Parked drop dismissed')
  await simulate(page, /Pothole hit/)
  await expect(button(page, /2810 m from start/)).toContainText('Pending')
  await button(page, /2810 m from start/).click()
  await button(page, 'Simulate another rider').click()
  await button(page, 'Simulate another rider').click()
  await expect(page.getByRole('dialog')).toContainText('Confirmed by riders')
  await button(page, 'Close').click()
  await button(page, 'Exchange reports').click()
  const download = page.waitForEvent('download')
  await button(page, 'Save report file').click()
  const path = await (await download).path()
  await button(page, 'Close').click()
  await button(page, /2810 m from start/).click()
  await button(page, 'Mark cleared locally').click()
  await expect(button(page, /2810 m from start/)).toHaveCount(0)
  await button(page, 'Exchange reports').click()
  await page.getByLabel('Import reports').setInputFiles(path)
  await expect(page.getByRole('status')).toContainText('3 new reports')
  await button(page, 'Close').click()
  await expect(button(page, /2810 m from start/)).toContainText('Confirmed')
})
test('surface, speed, replay, offline toggle, leak, inspection and repair', async ({ page }) => {
  await begin(page)
  await button(page, 'Online').click()
  await button(page, 'Enable offline mode').click()
  await page.reload()
  await expect(button(page, 'Offline')).toBeVisible()
  await button(page, 'Trip forecast').click()
  await button(page, 'Wet road').click()
  await expect(page.getByRole('dialog')).toContainText('55 m')
  await button(page, /Simulate 30/).click()
  await button(page, 'Close').click()
  await button(page, 'Play replay').click()
  await expect(page.locator('.advisory')).not.toContainText('520 m')
  await button(page, 'Pause replay').click()
  await simulate(page, /Slow tyre leak/)
  await button(page, 'Stop for inspection').click()
  await button(page, 'Simulate inspection & repair').click()
  await expect(page.locator('.samples')).toContainText('32.0')
  await button(page, 'Close').click()
  await expect(page.locator('.stats')).toContainText('30 km/h')
})
test('map and forecast fit phones and desktops', async ({ page }) => {
  await begin(page)
  await button(page, 'Route').click()
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(page.locator('canvas')).toBeVisible()
    await button(page, 'Locate rider').click()
    await button(page, 'Zoom out').click()
    await button(page, 'Trip forecast').click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
    await button(page, 'Close').click()
  }
})

test('map framing keeps both endpoints clear of controls and follows a drag without drifting', async ({
  page,
}) => {
  await begin(page)
  await button(page, 'Route').click()
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const { start, end, player, tools } = await page.evaluate(() => {
      const rect = (s: string) => {
        const el = document.querySelector(s)
        if (!el) throw Error(`Missing element ${s}`)
        return el.getBoundingClientRect().toJSON()
      }
      return {
        start: rect('.origin span'),
        end: rect('.end span'),
        player: rect('.player'),
        tools: rect('.mapTools'),
      }
    })
    expect(start.bottom).toBeLessThan(player.top)
    expect(end.top).toBeGreaterThan(tools.bottom)
    expect(player.x).toBeGreaterThanOrEqual(0)
    expect(player.right).toBeLessThanOrEqual(width)
  }
  const dot = page.locator('.rider')
  const first = await dot.boundingBox()
  const map = await page.locator('canvas').boundingBox()
  if (!map || !first) throw Error('Map unavailable')
  const x = map.x + map.width * 0.3,
    y = map.y + map.height * 0.43
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 53, y + 29, { steps: 9 })
  await page.mouse.up()
  const end = await dot.boundingBox()
  expect(Math.abs((end?.x ?? 0) - first.x - 53)).toBeLessThan(2)
  expect(Math.abs((end?.y ?? 0) - first.y - 29)).toBeLessThan(2)
  await button(page, 'Fit route').click()
  await expect(button(page, 'Hospitals')).toBeVisible()
})
test('mobile ride controls and GPS setup fit the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await begin(page)
  const bottom = async (selector: string) =>
    page.locator(selector).evaluate((e) => e.getBoundingClientRect().bottom)
  const nav = await page.locator('nav').evaluate((e) => e.getBoundingClientRect().top)
  expect(await bottom('.advisory')).toBeLessThan(nav)
  expect(await bottom('.actions')).toBeLessThan(nav)
  await button(page, 'Road ahead').click()
  await button(page, 'Replay approach to Pothole').click()
  await expect(page.locator('.advisory')).toContainText('Slow down')
  await button(page, 'Live ride').click()
  await expect(page.locator('.instrument')).toHaveCount(0)
  expect(await bottom('.equal')).toBeLessThan(nav)
  await button(page, 'Start GPS').click()
  await expect(page.getByText(/Location blocked/)).toBeVisible()
})
