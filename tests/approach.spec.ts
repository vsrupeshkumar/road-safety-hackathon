import { test, expect } from '@playwright/test'
import { location as pin } from '../src/route.ts'

test('offline phone walkthrough uses both directions and abstains on weak GPS', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Offline ready' })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Hazard desk', exact: true }).click()
  await page.getByRole('button', { name: 'Compare warnings' }).click()
  const result = page.locator('.activeResult')
  await expect(result).toContainText('Blind crossing · 175 m ahead')
  await page.getByRole('button', { name: 'Return', exact: true }).click()
  await expect(result).toContainText('Pothole · 75 m ahead')
  await page.getByRole('button', { name: 'Weak GPS' }).click()
  await expect(result).toContainText('Direction uncertain')
  expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
})

test('offline Live ride ranks cached group hazards with real corridor projection and forgets on stop', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Offline ready' })).toBeVisible()
  await context.setOffline(true)
  await page.addInitScript(
    (positions) => {
      const now = Date.now()
      localStorage.setItem(
        'roadrelay:group:1',
        JSON.stringify({
          room: 'a'.repeat(32),
          device: 'b'.repeat(32),
          last: now,
          received: now,
          queue: [],
          entries: ['Pothole', 'Blind crossing'].map((kind, i) => ({
            kind,
            segment: i ? 61 : 56,
            count: 3,
            oldest: now - 60000,
            latest: now - 30000,
          })),
        }),
      )
      let first = true
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          clearWatch: () => {},
          watchPosition: (fn: (v: unknown) => void) => {
            const points = first ? positions : positions.slice(-1)
            first = false
            points.forEach(([latitude, longitude], i) => {
              fn({
                timestamp: now + (i + 1 - points.length) * 1000,
                coords: { latitude, longitude, accuracy: 8, speed: null },
              })
            })
            return 1
          },
        },
      })
    },
    [2828, 2840, 2850, 2862, 2878, 2884, 2904, 2900].map((m) => pin(m).split(', ').map(Number)),
  )
  await page.goto('/#live')
  await page.reload()
  const start = page.getByRole('button', { name: 'Start GPS' })
  await start.click()
  await expect(page.locator('.liveAlert')).toContainText(/Blind crossing · About 1[78]0 m ahead/)
  await page.getByRole('button', { name: 'Stop GPS' }).click()
  await expect(page.locator('.liveAlert')).toHaveCount(0)
  await start.click()
  await expect(page.locator('.liveAlert')).toContainText('Direction uncertain')
  await expect(page.locator('.liveAlert')).toContainText('Pothole')
})
