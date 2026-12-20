import { type Page, expect, test } from '@playwright/test'

const say = async (page: Page, text: string) => {
  await page.getByLabel('Message', { exact: true }).fill(text)
  await page.getByRole('button', { name: 'Send' }).click()
}

test('two riders talk in one room, joining by the invite link', async ({ browser }) => {
  const a = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const b = await browser.newContext()
  const asha = await a.newPage()
  const ravi = await b.newPage()
  // The share sheet is stood in for so the invite link can be read back.
  await asha.addInitScript(() => {
    ;(navigator as unknown as { share: (d: { text: string }) => Promise<void> }).share = async (
      d,
    ) => {
      ;(window as unknown as { sent: string }).sent = d.text
    }
  })
  await asha.goto('/#rooms')
  await asha.getByLabel('Name of the room').fill('Morning ride group')
  await asha.getByLabel('Your name in the room').fill('Asha')
  await asha.getByRole('button', { name: 'Create room' }).click()
  await expect(asha.getByRole('region', { name: 'Morning ride group' })).toBeVisible()
  await say(asha, 'Pothole near Nayapalli flyover')
  await expect(asha.getByRole('list', { name: 'Messages' })).toContainText('Pothole near Nayapalli')

  await asha.getByRole('button', { name: /Invite someone/ }).click()
  const link = (await asha.evaluate(() => (window as unknown as { sent: string }).sent)).match(
    /https?:\/\/\S+/,
  )?.[0]
  expect(link).toMatch(/#rooms=[a-f0-9]{32}$/)

  await ravi.goto(link as string)
  await expect(ravi.getByRole('heading', { name: /invited to a room/ })).toBeVisible()
  await ravi
    .getByRole('region', { name: 'Invitation' })
    .getByLabel('Your name in the room')
    .fill('Ravi')
  await ravi.getByRole('button', { name: 'Join the room' }).click()
  await expect(ravi.getByRole('list', { name: 'Messages' })).toContainText('Pothole near Nayapalli')
  await say(ravi, 'Seen it too. Slow down there.')
  await expect(asha.getByRole('list', { name: 'Messages' })).toContainText('Slow down there', {
    timeout: 10000,
  })
  await a.close()
  await b.close()
})

test('a case room names the hazard and labels who is writing, as self-declared', async ({
  page,
}) => {
  await page.goto('/#rooms')
  await page.getByRole('button', { name: 'Case room' }).click()
  const pick = page.getByLabel('Which hazard')
  const options = await pick.locator('option').allInnerTexts()
  await pick.selectOption({ index: options.length > 1 ? 1 : 0 })
  await page.getByLabel('Your name in the room').fill('Meera')
  await page.getByRole('button', { name: 'Create room' }).click()
  await expect(page.getByText(/Roles are what people say they are/)).toBeVisible()
  await page.getByRole('button', { name: 'Civic officer' }).click()
  await say(page, 'Logged with the ward office.')
  await expect(page.getByRole('list', { name: 'Messages' })).toContainText('Civic officer')
})

test('an unknown or expired invite says so instead of failing quietly', async ({ page }) => {
  await page.goto(`/#rooms=${'c'.repeat(32)}`)
  await page.getByRole('button', { name: 'Join the room' }).click()
  await expect(page.getByRole('alert')).toContainText(/does not exist or has expired/)
})

for (const width of [320, 390, 1280]) {
  test(`rooms fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/#rooms')
    await page
      .getByLabel('Name of the room')
      .fill('A very long room name that goes on and on for a while')
    await page.getByRole('button', { name: 'Create room' }).click()
    await say(page, 'A_very_long_unbroken_message_'.repeat(8))
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}
