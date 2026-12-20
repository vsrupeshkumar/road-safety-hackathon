import { test, expect, type Page } from '@playwright/test'
import { packVote } from '../src/transfer.ts'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const near = { latitude: 20.28775, longitude: 85.81232, accuracy: 12, speed: 0 }
async function mockWatch(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition(success: PositionCallback) {
          window.addEventListener('fix', (e) => success((e as CustomEvent).detail))
          return 17
        },
        clearWatch(id: number) {
          document.body.dataset.cleared = String(id)
        },
      },
    })
  })
  await page.goto('/#live')
  await button(page, 'Start GPS').click()
}
// A parked phone: nine fixes, one a second, ending now. Enough for the 8 s dwell.
const park = (page: Page) =>
  page.evaluate(async (coords) => {
    for (let i = 0; i < 10; i++) {
      window.dispatchEvent(new CustomEvent('fix', { detail: { coords, timestamp: Date.now() } }))
      if (i < 9) await new Promise((r) => setTimeout(r, 1000))
    }
  }, near)
const fix = (page: Page, changes: Partial<typeof near> = {}) =>
  page.evaluate(
    (coords) => {
      window.dispatchEvent(new CustomEvent('fix', { detail: { coords, timestamp: Date.now() } }))
    },
    { ...near, ...changes },
  )

test('unavailable location service does not take down the ride', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition() {
          throw new DOMException('Blocked', 'SecurityError')
        },
      },
    })
  })
  await page.goto('/#live')
  await button(page, 'Start GPS').click()
  await expect(page.getByText(/Location blocked/)).toBeVisible()
  await expect(button(page, 'Start GPS')).toBeEnabled()
  await expect(button(page, 'View all')).toBeEnabled()
})

test('location message is a single expiring fix even while GPS keeps updating', async ({
  page,
}) => {
  await mockWatch(page)
  await fix(page)
  await button(page, 'Share location by SMS or QR').click()
  const msg = page.getByLabel('Location message')
  const original = await msg.inputValue()
  await fix(page, { longitude: 85.85 })
  await expect(page.getByText('20.28775, 85.85000', { exact: true })).toBeAttached()
  await expect(msg).toHaveValue(original)
  await page.clock.setFixedTime(new Date(Date.now() + 35000))
  await fix(page, { longitude: 85.86 })
  await expect(msg).toHaveCount(0)
  await expect(page.getByText('Open SMS draft')).toHaveCount(0)
  await button(page, 'Close').click()
  await button(page, 'Stop GPS').click()
  await expect(page.locator('body')).toHaveAttribute('data-cleared', '17')
  await fix(page)
  await expect(button(page, 'Share location by SMS or QR')).toBeDisabled()
})

test('reject bad coordinates and prevent a report shifting to another segment', async ({
  page,
}) => {
  test.setTimeout(60000)
  await mockWatch(page)
  await button(page, 'Create group').click()
  await button(page, 'Close').click()
  await fix(page, { accuracy: -1 })
  await expect(page.getByText(/Invalid GPS/)).toBeVisible()
  await expect(button(page, 'Share location by SMS or QR')).toBeDisabled()
  await fix(page)
  // One zero-speed fix has no dwell. Reporting stays locked until a stop is confirmed.
  await expect(button(page, 'Report at my location')).toBeDisabled()
  await park(page)
  await button(page, 'Report at my location').click()
  await fix(page, { speed: 12 })
  await expect(button(page, 'Pothole')).toBeDisabled()
  await expect(page.getByRole('dialog')).toContainText('Stop safely')
  await fix(page, { latitude: 20.28875, longitude: 85.81432 })
  await expect(button(page, 'Pothole')).toBeDisabled()
  await expect(page.getByRole('dialog')).toContainText('segment changed')
})

test('received code expires while awaiting approval', async ({ page }) => {
  await page.goto('/#live')
  await button(page, 'Create group').click()
  const room = (await page.getByLabel('Private group link').inputValue()).split('#ride=')[1]
  await button(page, 'Close').click()
  await button(page, 'Receive report').click()
  const code = await packVote(room, 'c'.repeat(32), {
    kind: 'Pothole',
    segment: 56,
    at: Date.now(),
  })
  await page.getByLabel('Received report code').fill(code)
  await expect(button(page, 'Relay to group')).toBeEnabled()
  await page.clock.setFixedTime(new Date(Date.now() + 901000))
  await expect(button(page, 'Relay to group')).toBeDisabled()
})

test('a pasted invite cannot leak another server’s group ID to this relay', async ({ page }) => {
  await page.goto('/#live')
  await button(page, 'Join group').click()
  const code = 'd'.repeat(32)
  const field = page.getByLabel('Group link')
  await field.fill(`https://other.example/#ride=${code}`)
  await expect(button(page, 'Join this group')).toBeDisabled()
  await field.fill(new URL(`/#ride=${code}`, page.url()).href)
  await button(page, 'Join this group').click()
  await expect(button(page, 'Leave group')).toBeVisible()
})

test('offline handoff removes the QR and SMS draft at report expiry', async ({ page, context }) => {
  test.setTimeout(60000)
  await mockWatch(page)
  await park(page)
  await button(page, 'Create group').click()
  await button(page, 'Close').click()
  await context.setOffline(true)
  await button(page, 'Report at my location').click()
  await button(page, 'Pothole').click()
  await button(page, 'Forward offline report').click()
  await page
    .getByRole('dialog')
    .getByText(/Pothole · 2800 m/)
    .click()
  await expect(page.getByLabel('Report code', { exact: true })).toBeVisible()
  await page.clock.setFixedTime(new Date(Date.now() + 901000))
  await expect(page.getByRole('dialog')).toContainText('report expired')
  await expect(page.getByText('Open SMS draft')).toHaveCount(0)
  await expect(page.locator('.shareQR')).toHaveCount(0)
})
