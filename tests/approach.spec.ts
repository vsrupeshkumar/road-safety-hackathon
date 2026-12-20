import { test, expect } from '@playwright/test'
import { location as pin } from '../src/route.ts'

test('offline phone walkthrough uses both directions and abstains on weak GPS', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/#ride')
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
  await page.getByRole('button', { name: 'U-turn', exact: true }).click()
  await expect(result).toContainText('Pothole · 75 m ahead')
  await page.getByRole('button', { name: 'GPS lost' }).click()
  await expect(result).toContainText('Warnings paused')
  await page.getByRole('button', { name: 'GPS back' }).click()
  await expect(result).toContainText('Blind crossing · 175 m ahead')
  expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
})

test('offline Live ride ranks cached group hazards with real corridor projection and forgets on stop', async ({
  page,
  context,
}) => {
  await page.goto('/#ride')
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

test('transient receiver error hides warnings and the first fresh fix restores them offline', async ({
  page,
  context,
}) => {
  await page.goto('/#ride')
  await expect(page.getByRole('button', { name: 'Offline ready' })).toBeVisible()
  await context.setOffline(true)
  await page.addInitScript(() => {
    const now = Date.now()
    localStorage.setItem(
      'roadrelay:group:1',
      JSON.stringify({
        room: 'c'.repeat(32),
        device: 'd'.repeat(32),
        last: now,
        received: now,
        queue: [],
        entries: [
          { kind: 'Pothole', segment: 56, count: 3, oldest: now - 12000, latest: now - 11000 },
          {
            kind: 'Blind crossing',
            segment: 61,
            count: 3,
            oldest: now - 12000,
            latest: now - 11000,
          },
        ],
      }),
    )
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        clearWatch: () => {},
        watchPosition: (success: PositionCallback, error: PositionErrorCallback) => {
          window.addEventListener('fix', (e) => success((e as CustomEvent).detail))
          window.addEventListener('lost', () => error({ code: 2 } as GeolocationPositionError))
          return 9
        },
      },
    })
  })
  await page.goto('/#live')
  await page.reload()
  const now = Date.now()
  await page.clock.setFixedTime(new Date(now))
  await page.getByRole('button', { name: 'Start GPS' }).click()
  const fix = async (m: number, t: number) => {
    const [latitude, longitude] = pin(m).split(', ').map(Number)
    await page.evaluate(
      (p) => {
        window.dispatchEvent(new CustomEvent('fix', { detail: p }))
      },
      { timestamp: now + t, coords: { latitude, longitude, accuracy: 8, speed: null } },
    )
  }
  await fix(2780, -3000)
  await fix(2792, -2000)
  await fix(2804, -1000)
  await fix(2816, 0)
  const alert = page.locator('.liveAlert')
  await expect(alert).toContainText('Blind crossing')
  await page.clock.setFixedTime(new Date(now + 6000))
  await expect(page.getByText(/GPS delayed/)).toBeVisible()
  await expect(alert).toHaveCount(0)
  await page.getByRole('button', { name: 'Report at my location' }).click()
  await expect(page.getByText(/still parked in this segment/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pothole', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('lost'))
  })
  await expect(page.getByText(/Waiting for a GPS fix/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Report at my location' })).toBeDisabled()
  await page.clock.setFixedTime(new Date(now + 7000))
  await fix(2900, 7000)
  await expect(alert).toContainText(/Blind crossing · About 1[78]0 m ahead/)
  await page.clock.setFixedTime(new Date(now + 18000))
  await fix(2925, 18000)
  await expect(alert).toContainText('Direction uncertain')
})
