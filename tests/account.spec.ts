import { type Page, expect, test } from '@playwright/test'

const password = 'river bus mango lantern'
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
const fresh = () => `rider-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.in`

async function createAccount(page: Page, email: string) {
  await page.goto('/#account')
  await expect(page.getByRole('heading', { name: 'Sign in to keep your history' })).toBeVisible()
  const form = page.getByRole('form', { name: 'Create account' })
  await page
    .getByRole('group', { name: 'Choose' })
    .getByRole('button', { name: 'Create account' })
    .click()
  await form.getByLabel('Your name').fill('Asha Kumar')
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password', { exact: true }).fill(password)
  const submit = form.getByRole('button', { name: 'Create account' }).last()
  // The button stays off until the notice is accepted.
  await expect(submit).toBeDisabled()
  await form.getByLabel('I have read this and agree to it').check()
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
}

async function signIn(page: Page, email: string, secret = password) {
  await page.goto('/#account')
  const form = page.getByRole('form', { name: 'Sign in' })
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password', { exact: true }).fill(secret)
  await form.getByRole('button', { name: 'Sign in' }).last().click()
}

test('history follows a rider to a second phone, can be exported, and is erased with the account', async ({
  browser,
}) => {
  test.setTimeout(90000)
  const email = fresh()
  const phone = await browser.newContext()
  const page = await phone.newPage()
  await createAccount(page, email)

  // Ride the replay fast past a hazard so there is a trip to keep.
  await page.goto('/#ride')
  for (let i = 0; i < 3; i++) await button(page, /Replay speed/).click()
  await button(page, 'Play replay').click()
  await page.goto('/#events')
  const keepTrip = button(page, 'Save this trip')
  await expect(keepTrip).toBeEnabled({ timeout: 40000 })
  await keepTrip.click()
  await expect(page.getByText('Saved to your history.')).toBeVisible()
  await button(page, 'Build pack now').click()
  await button(page, 'Save digest to history').click()
  await expect(page.getByText('Saved to your history.')).toHaveCount(2)

  await page.goto('/#procedure')
  const crash = page.getByRole('article', { name: 'You see or have a crash' })
  await crash.getByLabel('Make the place safe before you help').check()
  await crash.getByLabel(/Call 112/).check()
  await button(page, 'Save this review').click()
  await expect(page.getByText('Saved to your history.')).toBeVisible()

  await page.goto('/#account')
  const list = page.getByRole('region', { name: 'Saved history' })
  await expect(list.getByText(/Trip score \d+\/100/)).toBeVisible()
  await expect(list.getByText(/Evidence pack [0-9a-f]{8}/)).toBeVisible()
  await expect(list.getByText('You see or have a crash: 2 of 6 steps')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await button(page, 'Sign out').click()
  await expect(page.getByRole('heading', { name: 'Sign in to keep your history' })).toBeVisible()

  // A different phone: nothing on it yet, and a wrong password gets in nowhere.
  const other = await browser.newContext()
  const second = await other.newPage()
  await signIn(second, email, 'not the right password at all')
  await expect(second.getByRole('alert')).toContainText('Email or password is not right.')
  await signIn(second, email)
  const there = second.getByRole('region', { name: 'Saved history' })
  await expect(there.getByRole('listitem')).toHaveCount(3)

  await there.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Evidence' }).click()
  await expect(there.getByRole('listitem')).toHaveCount(1)
  await there.getByRole('button', { name: /^Delete Evidence pack/ }).click()
  await expect(there.getByRole('listitem')).toHaveCount(0)
  await second.reload()
  await there.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'All' }).click()
  await expect(there.getByRole('listitem')).toHaveCount(2)

  const download = second.waitForEvent('download')
  await second.getByText('Your data and privacy').click()
  await button(second, /Get a copy of my data/).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('roadrelay-my-data.json')
  const text = await (await import('node:fs/promises')).readFile(
    (await file.path()) as string,
    'utf8',
  )
  const data = JSON.parse(text)
  expect(data.account.email).toBe(email)
  expect(data.history).toHaveLength(2)
  expect(text).not.toContain('scrypt')

  await button(second, 'Delete account…').click()
  await second.getByLabel('Password, to confirm').fill('wrong wrong wrong wrong')
  await button(second, 'Delete account and all history').click()
  await expect(second.getByRole('alert')).toContainText('password is not right')
  await second.getByLabel('Password, to confirm').fill(password)
  await button(second, 'Delete account and all history').click()
  await expect(second.getByRole('heading', { name: 'Sign in to keep your history' })).toBeVisible()
  await signIn(page, email)
  await expect(page.getByRole('alert')).toContainText('Email or password is not right.')
  await phone.close()
  await other.close()
})

test('a save made offline waits on the phone and goes up when the connection returns', async ({
  browser,
}) => {
  test.setTimeout(60000)
  const email = fresh()
  const context = await browser.newContext()
  const page = await context.newPage()
  await createAccount(page, email)
  await page.goto('/#events')
  await button(page, 'Build pack now').click()
  await context.setOffline(true)
  await button(page, 'Save digest to history').click()
  await expect(page.getByText('Offline. It will upload when you reconnect.')).toBeVisible()
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect
    .poll(
      async () => {
        await page.goto('/#account')
        return page
          .getByRole('region', { name: 'Saved history' })
          .getByText(/Evidence pack/)
          .count()
      },
      { timeout: 15000 },
    )
    .toBe(1)
  await context.close()
})

test('signed-out riders are never asked to sign in to ride, and saving says what to do', async ({
  page,
}) => {
  await page.goto('/#events')
  await expect(page.getByText('Not signed in. History is optional.').first()).toBeVisible()
  await button(page, 'Build pack now').click()
  await button(page, 'Save digest to history').click()
  await expect(page.getByText('Sign in on the Account page to keep it.')).toBeVisible()
  await page.goto('/#ride')
  await expect(button(page, 'Play replay')).toBeEnabled()
  await button(page, 'Account').click()
  await expect(page).toHaveURL(/#account$/)
})

test('the procedure page checks off steps, keeps them, finds the rider and cites its sources', async ({
  browser,
}) => {
  const context = await browser.newContext({
    geolocation: { latitude: 20.2961, longitude: 85.8245, accuracy: 12 },
    permissions: ['geolocation'],
  })
  const page = await context.newPage()
  await page.goto('/#procedure')
  await expect(page.getByRole('link', { name: '112', exact: true })).toHaveAttribute(
    'href',
    'tel:112',
  )
  await expect(page.getByRole('link', { name: '1033', exact: true })).toHaveAttribute(
    'href',
    'tel:1033',
  )

  const crash = page.getByRole('article', { name: 'You see or have a crash' })
  await crash.getByLabel(/Say exactly where/).check()
  await expect(crash.getByText('1 of 6 steps checked')).toBeVisible()
  await button(page, 'Show my position').click()
  await expect(page.getByText(/20\.29610, 85\.82450 \(within 12 m\)/)).toBeVisible()
  await page.reload()
  await expect(
    page
      .getByRole('article', { name: 'You see or have a crash' })
      .getByText('1 of 6 steps checked'),
  ).toBeVisible()

  // Every source link goes to an https page, and steps with no source say so.
  const links = page.getByRole('region', { name: 'Sources' }).getByRole('link')
  expect(await links.count()).toBeGreaterThanOrEqual(10)
  for (const href of await links.evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href)))
    expect(href).toMatch(/^https:\/\//)
  await expect(crash.getByText('Our own design choice. No outside source.')).toBeVisible()
  await context.close()
})
