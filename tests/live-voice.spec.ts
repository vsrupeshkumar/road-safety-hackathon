import { expect, type Page, test } from '@playwright/test'
import { location as pin } from '../src/route.ts'

type Said = { text: string; lang: string }
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as { said: { text: string; lang: string }[] }).said) as Promise<Said[]>

/** A phone that records what it would say. `voices` is what the phone offers. */
async function phone(page: Page, voices: { lang: string; localService: boolean }[], mute = false) {
  await page.addInitScript(
    ({ voices, mute }) => {
      const w = window as unknown as Record<string, unknown>
      const list: { text: string; lang: string }[] = []
      w.said = list
      w.buzz = 0
      Object.defineProperty(navigator, 'vibrate', {
        value: () => {
          w.buzz = (w.buzz as number) + 1
          return true
        },
      })
      w.SpeechSynthesisUtterance = class {
        lang = ''
        voice: unknown
        onstart?: () => void
        constructor(public text: string) {}
      }
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          getVoices: () => voices,
          cancel() {},
          speak(u: { text: string; lang: string; onstart?: () => void }) {
            list.push({ text: u.text, lang: u.lang })
            if (!mute) u.onstart?.()
          },
        },
      })
    },
    { voices, mute },
  )
}
const local = (lang: string) => ({ lang, localService: true })
const panel = (page: Page) => page.getByRole('region', { name: 'Spoken warnings' })

test('the test ride speaks the hazard three times, the GPS loss and its return, and sends nothing', async ({
  page,
}) => {
  await phone(page, [local('en-IN')])
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/relay')) sent.push(r.postData() ?? '')
  })
  await page.clock.install()
  await page.goto('/#live')
  await panel(page).getByRole('button', { name: /Hear a test ride/ }).click()
  await expect(page.getByText('Test ride · made-up position and report.')).toBeVisible()
  await expect(panel(page)).toContainText('Ready. Works without data.')
  await expect(page.getByRole('button', { name: 'Share location by SMS or QR' })).toBeDisabled()
  for (let i = 0; i < 70; i++) await page.clock.runFor(1000)
  expect((await said(page)).map((s) => s.text)).toEqual([
    'Voice warnings are on.',
    'Pothole ahead, about 400 metres.',
    'Pothole ahead, about 200 metres.',
    'Pothole ahead, about 100 metres. Slow down.',
    'GPS lost. No warnings until it returns.',
    'GPS is back. Warnings are on.',
  ])
  expect(await page.evaluate(() => (window as unknown as { buzz: number }).buzz)).toBe(3)
  // It ends by itself and leaves no made-up report behind.
  await expect(page.getByRole('button', { name: 'Start GPS' })).toBeVisible()
  await expect(page.locator('.liveAlert')).toHaveCount(0)
  expect(sent).toEqual([])
})

test('a real group report is spoken offline in Tamil from moving phone fixes', async ({
  page,
  context,
}) => {
  await phone(page, [local('en-IN'), local('ta-IN')])
  await page.goto('/#ride')
  await expect(page.getByRole('button', { name: 'Offline ready' })).toBeVisible()
  await context.setOffline(true)
  await page.addInitScript(() => {
    const now = Date.now()
    const entry = { segment: 56, count: 3, oldest: now - 12000, latest: now - 11000 }
    localStorage.setItem(
      'roadrelay:group:1',
      JSON.stringify({
        room: 'c'.repeat(32),
        device: 'd'.repeat(32),
        last: now,
        received: now,
        queue: [],
        entries: [{ kind: 'Pothole', ...entry }],
      }),
    )
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        clearWatch: () => {},
        watchPosition: (success: PositionCallback) => {
          window.addEventListener('fix', (e) => success((e as CustomEvent).detail))
          return 9
        },
      },
    })
  })
  await page.goto('/#live')
  await page.reload()
  await page.getByRole('button', { name: 'Start GPS' }).click()
  await panel(page).getByRole('button', { name: 'தமிழ்' }).click()
  await panel(page).getByRole('button', { name: 'Turn voice on' }).click()
  const now = Date.now()
  await page.clock.setFixedTime(new Date(now))
  const send = async (m: number, second: number) => {
    await page.clock.setFixedTime(new Date(now + second * 1000))
    const [latitude, longitude] = pin(m).split(', ').map(Number)
    await page.evaluate(
      (detail) => {
        window.dispatchEvent(new CustomEvent('fix', { detail }))
      },
      { timestamp: now + second * 1000, coords: { latitude, longitude, accuracy: 8, speed: 11 } },
    )
  }
  for (let i = 0; i <= 8; i++) await send(2560 + i * 11, i)
  await expect.poll(async () => (await said(page)).length).toBe(2)
  const [, warning] = await said(page)
  expect(warning.text).toBe('முன்னால் பள்ளம் உள்ளது, சுமார் 250 மீட்டர்.')
  expect(warning.lang).toBe('ta-IN')
  // Riding: the language is locked, but voice can always be turned off.
  await expect(panel(page).getByRole('button', { name: 'English' })).toBeDisabled()
  await panel(page).getByRole('button', { name: 'Voice on' }).click()
  await expect(panel(page).getByRole('button', { name: 'Turn voice on' })).toBeDisabled()
})

test('the page says so when the phone lacks the language, needs data or stays silent', async ({
  page,
}) => {
  await phone(page, [local('en-IN'), { lang: 'hi-IN', localService: false }], true)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/#live')
  const box = panel(page)
  await box.getByRole('button', { name: 'Turn voice on' }).click()
  await expect(box).toContainText('Join a group first')
  await expect(box).toContainText('The phone did not speak.')
  // A phone that is silent in one language gets a fresh try in another.
  await box.getByRole('button', { name: 'ଓଡ଼ିଆ' }).click()
  await expect(box).toContainText('No ଓଡ଼ିଆ voice on this phone. It speaks English.')
  await box.getByRole('button', { name: 'हिन्दी' }).click()
  await expect(box).toContainText('Needs data to speak.')
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true)
})
