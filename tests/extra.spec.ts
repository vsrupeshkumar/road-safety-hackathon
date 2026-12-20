import { type Page, expect, test } from '@playwright/test'

const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
// Phones share through a sheet. The test stands in for it and keeps what was sent.
const sheet = async (page: Page) =>
  page.addInitScript(() => {
    ;(navigator as unknown as { share: (d: { text: string }) => Promise<void> }).share = async (
      d,
    ) => {
      ;(window as unknown as { sent: string }).sent = d.text
    }
  })
const sent = (page: Page) =>
  page.evaluate(() => (window as unknown as { sent?: string }).sent ?? '')

test('before you ride: a thicker fog lowers the cap, wet lowers it more, and the message can be shared', async ({
  page,
}) => {
  await sheet(page)
  await page.goto('/#preride')
  await expect(page.getByRole('heading', { name: 'Before you ride' })).toBeVisible()
  const cap = async () => Number((await page.locator('.cap b').innerText()).replace(/\D/g, ''))
  const clear = await cap()
  await page.getByLabel(/Fog\. I can see about two bus lengths/).check()
  const fog = await cap()
  expect(fog).toBeLessThan(clear)
  await expect(page.getByRole('region', { name: 'Result' })).toContainText(
    /Dangerous|think about waiting/i,
  )
  await button(page, 'Wet road').click()
  expect(await cap()).toBeLessThanOrEqual(fog)
  await expect(page.getByText(/If you can wait, wait/)).toBeVisible()
  await button(page, 'Share with my group').click()
  expect(await sent(page)).toMatch(/Ride check: .* Keep under \d+ km\/h/)
})

test('before you ride: the warning is read aloud in the chosen language', async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: { text: string; lang: string }[] = []
    ;(window as unknown as { spoken: typeof spoken }).spoken = spoken
    ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string
      lang = ''
      constructor(text: string) {
        this.text = text
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel() {},
        speak(u: { text: string; lang: string }) {
          spoken.push(u)
        },
      },
    })
  })
  await page.goto('/#preride')
  await page.getByLabel(/Mist\./).check()
  await button(page, 'हिन्दी').click()
  await button(page, /Say it aloud/).click()
  const said = await page.evaluate(
    () => (window as unknown as { spoken: { text: string; lang: string }[] }).spoken,
  )
  expect(said.at(-1)?.lang).toBe('hi-IN')
  expect(said.at(-1)?.text).toMatch(/किलोमीटर/)
})

test('notices: a pasted closure is read, expires on its last day, and then disappears', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-20T06:30:00Z') }) // 12:00 IST
  await sheet(page)
  await page.goto('/#notices')
  await page
    .getByLabel('Notice text')
    .fill(
      'The Riverside underpass at Lakeview Chowk will remain closed from 7 December to 21 December 2026 for drainage repair. Riders should use the service road via Mill Road instead.',
    )
  await button(page, 'Read notice').click()
  const list = page.getByRole('region', { name: 'Saved notices' })
  await expect(list).toContainText('Underpass closed')
  await expect(list).toContainText(/In force\. Ends in 1 d/)
  await expect(list).toContainText('7 Dec to 21 Dec')
  await button(page, 'Share').click()
  expect(await sent(page)).toMatch(/Underpass closed.*7 Dec to 21 Dec/)

  // Two days on, it is over but still shown for a day, then it goes.
  await page.clock.fastForward('48:00:00')
  await expect(list).toContainText('Ended')
  await page.clock.fastForward('48:00:00')
  await expect(list.getByText('Nothing here yet')).toBeVisible()
})

test('notices: text with no readable dates is shown but never used to warn', async ({ page }) => {
  await page.goto('/#notices')
  await page
    .getByLabel('Notice text')
    .fill('Traffic may be slow near the old market this week because of a festival event.')
  await button(page, 'Read notice').click()
  await expect(page.getByRole('region', { name: 'Saved notices' })).toContainText(
    /Dates not clear\. Not used for warnings/,
  )
  await button(page, /Remove/).click()
  await expect(page.getByText('Nothing here yet')).toBeVisible()
})

for (const width of [320, 390, 1280]) {
  test(`the pages beside the ride fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const hash of [
      'plan',
      'rooms',
      'preride',
      'notices',
      'procedure',
      'account',
      'evidence',
      'sources',
    ]) {
      await page.goto(`/#${hash}`)
      await expect(page.locator('.extraMain h1').first()).toBeVisible()
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(over, hash).toBeLessThanOrEqual(0)
    }
  })
}

test('guests are told a diary needs an account, and nothing offers a file as the main action', async ({
  page,
}) => {
  await page.goto('/#account')
  await expect(page.getByRole('heading', { name: /Sign in/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /JSON|CSV|GeoJSON/ })).toHaveCount(0)
})
