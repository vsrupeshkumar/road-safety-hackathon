import { type Page, expect, test } from '@playwright/test'
import { location as pin } from '../src/route.ts'

const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })

// Some headless builds have no motion sensor API at all. Real phones do. Give those
// builds a stand-in so the test exercises the app's detection, not the browser.
const motionStandIn = () => {
  if (!('DeviceMotionEvent' in window)) {
    class Stand extends Event {
      accelerationIncludingGravity: unknown
      constructor(type: string, init?: { accelerationIncludingGravity?: unknown }) {
        super(type)
        this.accelerationIncludingGravity = init?.accelerationIncludingGravity ?? null
      }
    }
    Object.defineProperty(window, 'DeviceMotionEvent', { value: Stand, configurable: true })
  }
  // Newer builds (and iOS) ask the person before any motion data flows. A headless
  // browser has nobody to ask and refuses, so answer the way a rider tapping Allow would.
  const Motion = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>
  }
  Motion.requestPermission = async () => 'granted'
}

test('a phone feels a bump while moving, then files it from the parked inbox to the group', async ({
  page,
}) => {
  test.setTimeout(60000)
  const [lat, lon] = pin(2800).split(', ').map(Number)
  await page.addInitScript(motionStandIn)
  await page.addInitScript(
    ([latitude, longitude]) => {
      const w = window as unknown as { speed: number }
      w.speed = 8 // m/s, about 29 km/h
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          clearWatch: () => {},
          watchPosition: (fn: (p: unknown) => void) => {
            const send = () =>
              fn({
                timestamp: Date.now(),
                coords: { latitude, longitude, accuracy: 8, speed: w.speed },
              })
            send()
            setInterval(send, 400)
            return 1
          },
        },
      })
    },
    [lat, lon],
  )
  await page.goto('/#live')
  await button(page, 'Create group').click()
  await button(page, 'Close').click()
  await button(page, 'Start GPS').click()
  await expect(page.getByText(/Nayapalli · /)).toBeVisible()
  await button(page, 'Detect bumps').click()
  await expect(page.getByLabel('Bump detection')).toHaveAttribute('data-status', 'listening')
  await expect(page.getByText(/Listening\. Road noise/)).toBeVisible()

  // A smooth ride for two seconds, one hard jolt, then smooth again.
  await page.evaluate(async () => {
    const started = performance.now()
    while (performance.now() - started < 3200) {
      const t = performance.now() - started
      const spike = t > 2400 && t < 2430 ? 10 : 0
      window.dispatchEvent(
        new DeviceMotionEvent('devicemotion', {
          accelerationIncludingGravity: {
            x: 0.2 * Math.sin(t / 40),
            y: 0.2 * Math.sin(t / 55),
            z: 9.81 + 0.3 * Math.sin(t / 37) + spike,
          },
        }),
      )
      await new Promise((r) => setTimeout(r, 10))
    }
  })
  const item = page.locator('.joltList li')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText(/Nayapalli · 28\d\d m · 29 km\/h/)
  // Moving: nothing can be filed.
  await expect(button(page, 'File as pothole')).toBeDisabled()
  await expect(page.getByText(/Stop safely/).last()).toBeVisible()

  await page.evaluate(() => {
    ;(window as unknown as { speed: number }).speed = 0
  })
  // The stop must hold for the 8 s dwell before the parked inbox can file.
  await expect(button(page, 'File as pothole')).toBeEnabled({ timeout: 15000 })
  await button(page, 'File as pothole').click()
  await expect(item).toHaveCount(0)
  await expect(page.getByText(/1 queued|Pothole/).first()).toBeVisible()
})

test('walking pace never makes a suggestion', async ({ page }) => {
  const [lat, lon] = pin(2800).split(', ').map(Number)
  await page.addInitScript(motionStandIn)
  await page.addInitScript(
    ([latitude, longitude]) => {
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          clearWatch: () => {},
          watchPosition: (fn: (p: unknown) => void) => {
            const send = () =>
              fn({
                timestamp: Date.now(),
                coords: { latitude, longitude, accuracy: 8, speed: 1.2 },
              })
            send()
            setInterval(send, 400)
            return 1
          },
        },
      })
    },
    [lat, lon],
  )
  await page.goto('/#live')
  await button(page, 'Start GPS').click()
  await button(page, 'Detect bumps').click()
  await page.evaluate(async () => {
    const started = performance.now()
    while (performance.now() - started < 2800) {
      const t = performance.now() - started
      window.dispatchEvent(
        new DeviceMotionEvent('devicemotion', {
          accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 + (t > 2200 && t < 2230 ? 12 : 0) },
        }),
      )
      await new Promise((r) => setTimeout(r, 10))
    }
  })
  await expect(page.locator('.joltList li')).toHaveCount(0)
})

test('fix-first list: rank, send, repair claim, three riders verify, warning stops, feed downloads', async ({
  page,
}) => {
  await page.goto('/#hazards')
  await button(page, 'Fix-first').click()
  const row = page.getByRole('article', { name: /^Pothole Nayapalli/ })
  await expect(row).toContainText('#1')
  await expect(row).toContainText(/High|Medium/)
  await expect(row).toContainText(/severity/)
  await expect(
    page.getByRole('group', { name: 'Agency scorecard' }).or(page.locator('.fixCard')),
  ).toContainText('Open')

  // Open feed: both files download with the hazard and its status.
  await page.getByText("For the city's data team").click()
  const [geo] = await Promise.all([page.waitForEvent('download'), button(page, /GeoJSON/).click()])
  expect(geo.suggestedFilename()).toBe('roadrelay-hazards.geojson')
  const feed = JSON.parse(
    await (await import('node:fs/promises')).readFile((await geo.path()) ?? '', 'utf8'),
  )
  expect(feed.features.length).toBeGreaterThan(0)
  expect(feed.features[0].properties.status).toBe('Open')
  expect(feed.properties.source).toMatch(/simulation/i)
  const [csv] = await Promise.all([page.waitForEvent('download'), button(page, /CSV/).click()])
  expect(csv.suggestedFilename()).toBe('roadrelay-hazards.csv')

  // Send: the person sends it themselves, the app only records that they did.
  await row.getByRole('button', { name: /Send to the agency/ }).click()
  await expect(page.getByLabel('Message to the agency')).toContainText(/simulated data/)
  await expect(page.getByRole('link', { name: 'Open WhatsApp' })).toHaveAttribute(
    'href',
    /wa\.me\/\?text=/,
  )
  await row.getByRole('button', { name: 'I sent it' }).click()
  await expect(row).toContainText('Sent')
  await expect(row).toContainText(/Due /)

  // Escalation appears after the deadline.
  // The band depends on the time of day (night raises the score): High is due in
  // 7 days, Medium in 14. One 8-day skip is late for High and still on time for Medium.
  const high = /High ·/.test((await row.textContent()) ?? '')
  await button(page, /Demo: skip 8 days/).click()
  if (!high) {
    await expect(row).toContainText('On time')
    await button(page, /Demo: skip 8 days/).click()
  }
  await expect(row).toContainText(/Overdue/)
  await expect(page.locator('.fixCard')).toContainText('Overdue')

  await row.getByRole('button', { name: /Record the agency’s repair claim/ }).click()
  await expect(row).toContainText('Repair claimed, not proven: 0 of 3')
  await row.getByRole('button', { name: 'Simulate another rider passing cleanly' }).click()
  await row.getByRole('button', { name: 'Simulate another rider passing cleanly' }).click()
  await expect(row).toContainText('2 of 3')
  await row.getByRole('button', { name: 'Simulate another rider passing cleanly' }).click()

  // Closed by riders. The hazard stops warning and the case stays as a record.
  await expect(page.getByRole('article', { name: 'Closed Pothole' })).toContainText(
    'Verified fixed',
  )
  await expect(page.locator('.fixCard')).toContainText('1')
  await button(page, 'Reports').click()
  await expect(page.locator('.reportRow', { hasText: 'Pothole' }).first()).not.toContainText(
    'Confirmed',
  )
})

test('the replay rider riding past a repaired hazard counts as one clean pass', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.goto('/#hazards')
  await button(page, 'Fix-first').click()
  const row = page.getByRole('article', { name: /^Pothole Nayapalli/ })
  await row.getByRole('button', { name: /Send to the agency/ }).click()
  await row.getByRole('button', { name: 'I sent it' }).click()
  await row.getByRole('button', { name: /Record the agency’s repair claim/ }).click()
  await expect(row).toContainText('0 of 3')
  await button(page, 'Ride monitor').click()
  for (let i = 0; i < 3; i++) await button(page, /Replay speed/).click()
  await button(page, 'Play replay').click()
  // Check the desk every few seconds until the replay has ridden past the pothole.
  await expect
    .poll(
      async () => {
        await button(page, 'Hazard desk').click()
        await button(page, 'Fix-first').click()
        const text = (await row.textContent()) ?? ''
        await button(page, 'Ride monitor').click()
        return text.includes('1 of 3')
      },
      { timeout: 70000, intervals: [3000] },
    )
    .toBe(true)
  await button(page, 'Hazard desk').click()
  await button(page, 'Fix-first').click()
  await expect(row).toContainText('Rider 7 passed cleanly')
})
