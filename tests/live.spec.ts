import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const near = { latitude: 20.28775, longitude: 85.81232, accuracy: 12 }
async function start(p: Page) {
  await button(p, 'Start GPS').click()
  await expect(p.getByText('20.28775, 85.81232')).toBeVisible()
}
async function report(p: Page) {
  // The labelled test-parked mode feeds one fix a second; the 8 s dwell must pass.
  await expect(button(p, 'Report at my location')).toBeEnabled({ timeout: 15000 })
  await button(p, 'Report at my location').click()
  await button(p, 'Pothole').click()
}
test('three separate phones, offline relay, no double vote on reconnect', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120000)
  const phones = await Promise.all(
    [390, 412, 375].map((width) =>
      browser.newContext({
        baseURL,
        viewport: { width, height: 844 },
        permissions: ['geolocation'],
        geolocation: near,
      }),
    ),
  )
  const [a, b, c] = await Promise.all(phones.map((ctx) => ctx.newPage()))
  const payloads: string[] = []
  try {
    for (const p of [a, b, c])
      p.on('request', (r) => {
        if (r.url().endsWith('/api/relay')) payloads.push(r.postData() ?? '')
      })
    await a.goto('/?gps=test-parked#live')
    await expect(a.getByText(/Test location · simulated parked phone/)).toBeVisible()
    await expect(button(a, 'Offline ready')).toBeVisible()
    await button(a, 'Create group').click()
    const link = await a.getByLabel('Private group link').inputValue()
    await button(a, 'Close').click()
    for (const p of [b, c]) {
      await p.goto(`/?gps=test-parked${new URL(link).hash}`)
      await button(p, 'Join this group').click()
      await expect(p.getByText('Connected', { exact: true })).toBeVisible()
    }
    await start(a)
    await phones[0].setOffline(true)
    await report(a)
    await expect(a.getByText(/1 queued/)).toBeVisible()
    await a.reload()
    await button(a, 'Forward offline report').click()
    await a
      .getByRole('dialog')
      .getByText(/Pothole · 2800 m/)
      .click()
    const code = await a.getByLabel('Report code', { exact: true }).inputValue()
    expect(code.length).toBeLessThan(160)
    expect(code).not.toContain(link.split('#ride=')[1])
    const draft = await a.getByText('Open SMS draft').getAttribute('href')
    expect(draft).toBe(`sms:?body=${encodeURIComponent(code)}`)
    await button(a, 'Close').click()
    await button(b, 'Receive report').click()
    await b.getByLabel('Received report code').fill(code)
    await button(b, 'Relay to group').click()
    await expect(b.locator('.liveBottom')).toContainText('1 report')
    await start(b)
    await report(b)
    await expect(b.locator('.liveBottom')).toContainText('2 reports')
    await start(c)
    await report(c)
    await expect(c.locator('.liveBottom')).toContainText('3 reports')
    await phones[0].setOffline(false)
    await expect(a.getByText(/0 queued/)).toBeVisible()
    await expect(a.locator('.liveBottom')).toContainText('3 reports')
    await expect(b.locator('.liveBottom')).toContainText('3 reports', { timeout: 9000 })
    expect(payloads.length).toBeGreaterThan(5)
    for (const body of payloads) {
      expect(body).not.toMatch(/20\.28775|85\.81232|latitude|longitude/)
      const data = JSON.parse(body)
      if (data.report) expect(data.report.segment).toBe(56)
    }
    await button(b, 'Leave group').click()
    await button(b, 'Leave and clear').click()
    await expect(button(b, 'Join group')).toBeVisible()
  } finally {
    await Promise.all(phones.map((ctx) => ctx.close()))
  }
})
test('location consent, poor fixes, outside pilot, SMS draft, stale fix and stopping GPS', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ ...near, accuracy: 125 })
  await page.goto('/#live')
  await button(page, 'Create group').click()
  await button(page, 'Close').click()
  await start(page)
  const send = button(page, 'Report at my location')
  await expect(send).toBeDisabled()
  await expect(page.getByText(/Low accuracy/)).toBeVisible()
  await context.setGeolocation({ latitude: 19.07, longitude: 72.88, accuracy: 20 })
  await expect(page.getByText(/Outside the NH/)).toBeVisible()
  await expect(send).toBeDisabled()
  await expect(page.locator('.marker.rider')).toHaveCount(0)
  await button(page, 'Share location by SMS or QR').click()
  expect(
    decodeURIComponent((await page.getByText('Open SMS draft').getAttribute('href')) ?? ''),
  ).toContain('19.07000,72.88000')
  await button(page, 'Close').click()
  await context.setGeolocation(near)
  // Browser emulation gives no speed and one fix. Unknown speed never unlocks a report.
  await expect(page.getByText(/20\.28775, 85\.81232/)).toBeVisible()
  await expect(send).toBeDisabled()
  await expect(page.getByText(/Speed unavailable/).first()).toBeVisible()
  await page.clock.setFixedTime(new Date(Date.now() + 45000))
  await expect(page.getByText(/GPS reading expired/)).toBeVisible()
  await expect(send).toBeDisabled()
  await button(page, 'Stop GPS').click()
  await expect(button(page, 'Share location by SMS or QR')).toBeDisabled()
})
test('denied location still allows reading and the hospital map', async ({ page }) => {
  await page.goto('/#live')
  await button(page, 'Start GPS').click()
  await expect(page.getByText(/Location blocked/)).toBeVisible()
  await button(page, 'Hospitals').click()
  await expect(page.locator('.marker.resource')).toHaveCount(10)
  await button(page, 'View all').click()
  await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(10)
})
test('saved weather, theme, local language and braking comparison work offline', async ({
  page,
  context,
}) => {
  await page.route('**/api/weather', (r) =>
    r.fulfill({ json: { at: Date.now(), temp: 27.2, rain: 0.5, wind: 4, code: 51 } }),
  )
  await page.goto('/#ride')
  await expect(button(page, 'Offline ready')).toBeVisible()
  await button(page, '27°C').click()
  await expect(page.getByRole('dialog')).toContainText('0.5 mm')
  await button(page, 'Close').click()
  await button(page, 'Night mode').click()
  await context.setOffline(true)
  await page.reload()
  await expect(button(page, 'Day mode')).toBeVisible()
  await expect(button(page, '27°C · Saved')).toBeVisible()
  await button(page, 'Jump to next hazard').click()
  await expect(page.locator('.advisory')).toContainText('Slow down')
  await button(page, 'Rider view').click()
  await button(page, 'ଓଡ଼ିଆ').click()
  await expect(page.getByRole('dialog')).toContainText('ଆଗରେ ଖାଲ ଅଛି')
  await button(page, 'हिन्दी').click()
  await expect(page.getByRole('dialog')).toContainText('आगे गड्ढा है')
  await button(page, 'Close').click()
  await button(page, 'Trip forecast').click()
  await page.getByLabel('Comparison speed').press('ArrowLeft')
  await page.getByRole('button', { name: /Simulate 29/ }).click()
  await button(page, 'Close').click()
  await expect(page.locator('.stats')).toContainText('29 km/h')
})

test('direct city refresh works if host cannot reach the weather service', async ({ page }) => {
  await page.route('**/api/weather', (r) => r.fulfill({ status: 503 }))
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        current: {
          time: '2025-02-02T16:00',
          temperature_2m: 28,
          precipitation: 1.2,
          weather_code: 61,
          wind_speed_10m: 4,
        },
      },
    }),
  )
  await page.goto('/#live')
  await button(page, 'Weather').click()
  await button(page, 'Refresh from Open-Meteo').click()
  await expect(page.getByRole('dialog')).toContainText('1.2 mm')
  await expect(page.getByRole('dialog')).toContainText('16:00 IST')
})
