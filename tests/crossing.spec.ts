import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { crossingCase, expectation, pollEdges, replay, type CrossingCase } from '../src/evaluate/crossing.ts'
import { presets } from '../src/presets.ts'
import trial from '../src/data/crossing-evaluation.json' with { type: 'json' }
import people from '../src/data/second-look.json' with { type: 'json' }
import { storeKey } from '../src/crossingPack.ts'

// Expected times come from the same evaluator the page uses, run here in Node. None of
// them is typed in by hand.
const exact = (ms: number) => `${(ms / 1000).toFixed(3)} s`
const edge = pollEdges(crossingCase('test', 'test'))[0]

const answer = (page: Page) => page.locator('.cxAnswer')
const phone = (page: Page) => page.locator('.cxFollow .cxPhone')
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
async function open(page: Page) {
  await page.goto('/#lab=crossing')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/first rider be warned/)
}
async function install(page: Page) {
  await button(page, 'Save draft').click()
  await expect(page.getByRole('heading', { name: 'Draft, not installed' })).toBeVisible()
  await button(page, 'Mark reviewed and install').click()
  await expect(page.locator('.cxRecord[data-status="valid"]')).toBeVisible()
}
async function noWarning(page: Page) {
  await expect(answer(page)).toContainText('No confirmed community warning')
  await expect(answer(page)).toContainText('2 of 3 profiles')
}
async function save(page: Page, name: string) {
  const waiting = page.waitForEvent('download')
  await button(page, name).click()
  return readFileSync((await (await waiting).path()) as string, 'utf8')
}
const upload = (page: Page, label: string, text: string) =>
  page.getByLabel(label).setInputFiles({ name: 'file.json', mimeType: 'application/json', buffer: Buffer.from(text) })

test('one action from the home page shows the two-report miss without any permission request', async ({ page }) => {
  await page.addInitScript(() => {
    const asked: string[] = []
    Object.assign(window, { asked })
    navigator.geolocation.getCurrentPosition = () => asked.push('position')
    navigator.geolocation.watchPosition = () => asked.push('position')
    navigator.mediaDevices.getUserMedia = async () => {
      asked.push('media')
      throw Error('Not allowed')
    }
    Notification.requestPermission = async () => {
      asked.push('notification')
      return 'denied'
    }
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Test a blind crossing' }).click()
  await expect(page).toHaveURL(/#lab=crossing$/)
  await expect(page.locator('#cxTitle')).toBeFocused()
  await expect(page.getByText('Simulation. Not a surveyed location.')).toBeInViewport()
  await noWarning(page)
  await expect(answer(page).locator('.cxAnswerHead')).toBeInViewport()
  await expect(phone(page)).toContainText('No confirmed community warning')
  await expect(phone(page)).toContainText('No warning does not mean the road is safe.')
  expect(await page.evaluate(() => (window as unknown as { asked: string[] }).asked)).toEqual([])
})

test('deep links open the named preset and an unknown one falls back safely', async ({ page }) => {
  await page.goto('/#lab=p06-no-peer')
  await expect(page.getByRole('combobox')).toHaveValue('p06-no-peer')
  await expect(page.getByRole('heading', { name: 'Pick a scenario' })).toBeFocused()
  await page.goto('/#lab=<img src=x onerror=alert(1)>')
  await expect(page.locator('#cxTitle')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('combobox')).toHaveValue(presets[0].id)
  await noWarning(page)
})

test('an installed review survives a real network cut and reload, and warns a disconnected rider without adding votes', async ({
  page,
  context,
}) => {
  await open(page)
  await install(page)
  await expect(page.locator('.cxDevice')).toContainText('This page is stored here')
  await context.setOffline(true)
  // A reload in the same instant can win the race against the emulated cut.
  await expect(page.locator('.cxDevice')).toContainText('network off')
  const answered: string[] = []
  // A response is fine only when the offline copy gave it.
  page.on('response', (r) => {
    if (!r.fromServiceWorker() && r.url().startsWith('http')) answered.push(r.url())
  })
  await page.reload()
  await expect(page.locator('.cxDevice')).toContainText('network off')
  await expect(page.locator('.cxRecord[data-status="valid"]')).toBeVisible()
  await button(page, 'Disconnect the rider').click()
  const run = replay(
    crossingCase('test', 'test', {
      reports: 2, recipientOfflineFromMs: 240000,
      sites: JSON.parse((await page.evaluate((k) => localStorage.getItem(k), storeKey)) as string).records,
    }),
  )
  expect(run.any.outcome).toBe('timely')
  await expect(answer(page)).toContainText(`${((run.any.marginMs as number) / 1000).toFixed(1)} s before braking`)
  await expect(answer(page)).toContainText('2 of 3 profiles')
  await expect(phone(page)).toContainText('No data')
  await expect(phone(page)).toContainText('Blind crossing ahead. View may be blocked.')
  await expect(phone(page)).toContainText('Offline site review · simulation')
  await expect(phone(page)).toContainText('2 of 3 profiles')
  await expect(page.locator('.cxFollow .cxMoments')).toContainText(exact(run.any.firstAheadMs as number))
  expect(await page.evaluate(() => fetch('/api/health', { cache: 'no-store' }).then((r) => r.ok, () => false))).toBe(false)
  expect(answered).toEqual([])
  await context.setOffline(false)
})

test('a draft warns no one', async ({ page }) => {
  await open(page)
  await button(page, 'Save draft').click()
  await expect(answer(page)).toContainText('Drafts never warn anyone')
  await expect(answer(page)).toContainText('No confirmed community warning')
  await page.getByLabel('To (metres)').fill('3940')
  await expect(button(page, 'Mark reviewed and install')).toBeDisabled()
})

test('expiry, reversal and stale GPS each remove the advisory, and starting over is exact', async ({ page }) => {
  await open(page)
  await expect(button(page, 'Expire the review')).toBeDisabled()
  await install(page)
  await expect(answer(page)).toContainText('Yes')
  const start = await answer(page).innerText()

  await button(page, 'Expire the review').click()
  await noWarning(page)
  await expect(answer(page)).toContainText('Review expired')
  await expect(phone(page)).toContainText('Review expired')
  await expect(page.locator('.cxRecord[data-status="expired"]')).toBeVisible()
  await button(page, 'Expire the review').click()
  await expect(answer(page)).toContainText('Yes')

  await page.getByText('More inputs').click()
  await page.getByLabel('Reverse the approach').check()
  await noWarning(page)
  await expect(answer(page)).toContainText('covers the other approach direction')
  await page.getByLabel('Reverse the approach').uncheck()

  await page.getByLabel('Lose GPS on the way').check()
  await noWarning(page)
  await expect(answer(page)).toContainText('GPS position is stale')
  await expect(page.locator('.cxChanged')).toContainText('GPS stops at 255 s')

  await button(page, 'Remove the third report').click()
  await expect(answer(page)).toContainText('No directional warning in time')
  await button(page, 'Start over').click()
  expect(await answer(page).innerText()).toBe(start)
})

test('an old pack cannot undo a withdrawal, and a restore is a newer revision', async ({ page }) => {
  await open(page)
  await install(page)
  const old = await save(page, 'Export pack')
  await button(page, 'Withdraw on this phone').click()
  await expect(page.locator('.cxRecord[data-status="withdrawn"]')).toBeVisible()
  await expect(answer(page)).toContainText('withdrawn on this phone')
  await upload(page, 'Import pack', old)
  await expect(page.locator('.cxNoteBox')).toHaveAttribute('data-ok', 'false')
  await expect(page.locator('.cxNoteBox')).toContainText('already has a newer revision')
  await expect(page.locator('.cxRecord[data-status="withdrawn"]')).toBeVisible()
  await page.reload()
  await expect(page.locator('.cxRecord[data-status="withdrawn"]')).toBeVisible()
  await expect(page.getByText('An offline phone cannot learn about a withdrawal it has not received.')).toBeVisible()
  await button(page, 'Restore as revision 3').click()
  await expect(page.locator('.cxRecord[data-status="valid"]')).toContainText('3')
  await expect(answer(page)).toContainText('Yes')
  await upload(page, 'Import pack', old.replace('3900', '3901'))
  await expect(page.locator('.cxNoteBox')).toContainText('checksum does not match')
  await expect(answer(page)).toContainText('Yes')
  await button(page, 'Clear rehearsal data').click()
  await expect(page.getByText('No review yet.')).toBeVisible()
  await noWarning(page)
})

test('the form says in words what is wrong, next to the field', async ({ page }) => {
  await open(page)
  await page.getByLabel('To (metres)').fill('3800')
  await page.getByLabel('Expires on').fill('2026-12-01')
  await button(page, 'Save draft').click()
  await expect(page.getByLabel('To (metres)')).toBeFocused()
  await expect(page.getByLabel('To (metres)')).toHaveAccessibleDescription(/end must be farther/)
  await expect(page.getByLabel('Expires on')).toHaveAccessibleDescription(/after the review date/)
  await expect(page.locator('.cxNoteBox')).toContainText('Not done.')
  await expect(page.locator('.cxRecord')).toHaveCount(0)
  await page.getByLabel('From (metres)').fill('')
  await page.getByLabel('Reviewed on').fill('2027-01-05')
  await button(page, 'Save draft').click()
  await expect(page.getByLabel('From (metres)')).toHaveAccessibleDescription(/Enter a number/)
  await expect(page.getByLabel('Reviewed on')).toHaveAccessibleDescription(/later than the rehearsal clock/)
})

test('one millisecond around the poll changes the result, at any poll phase', async ({ page }) => {
  await open(page)
  const panel = page.locator('.cxPollPanel')
  const check = async (e: typeof edge) => {
    const on = e.onTime.replay
    const off = e.oneMsLater.replay
    await expect(panel.locator('.cxVerdict')).toContainText(`Warned ${exact(on.community.marginMs as number)}`)
    await expect(panel.locator('.cxMoments')).toContainText(exact(on.serverQuorumMs as number))
    await panel.getByRole('button', { name: 'Move receipt past the poll' }).click()
    await expect(panel.locator('.cxVerdict')).toContainText('No warning in time')
    await expect(panel.locator('.cxVerdict')).toContainText('1 ms after the phone asked')
    const list = panel.locator('.cxMoments')
    await expect(list).toContainText(exact(e.pollMs))
    await expect(list).toContainText(exact(off.serverQuorumMs as number))
    await expect(list).toContainText(exact(e.pollMs + 5000))
    await expect(list).toContainText(exact(off.community.brakeAtMs as number))
  }
  expect(edge.oneMsLater.uploadMs - edge.onTime.uploadMs).toBe(1)
  await check(edge)
  await button(page, 'Later step').click()
  await expect(panel.locator('.cxMoments [aria-current="step"]')).toContainText('braking')
  await button(page, 'Skip to the decision').click()
  await expect(panel.locator('.cxPhone')).toContainText('2 of 3 profiles')
  await expect(panel.locator('.cxTable')).toContainText('2,000 ms')

  const phase = 700
  const moved = pollEdges(crossingCase('test', 'test', { pollPhaseMs: phase }))[0]
  expect(moved.pollMs).not.toBe(edge.pollMs)
  await panel.getByLabel(/When the phone asks/).fill(String(phase))
  await button(page, 'Go to the edge').click()
  await expect(panel.getByLabel('Third report’s delay (ms)')).toHaveValue(String(moved.onTime.uploadMs))
  await check(moved)
  await panel.getByLabel('Third report’s delay (ms)').fill('1.5')
  await expect(panel.getByLabel('Third report’s delay (ms)')).toHaveAccessibleDescription(/whole milliseconds/)
})

test('a second browser recomputes an exported replay, and a changed answer names the first difference', async ({
  page,
  browser,
}) => {
  await open(page)
  await install(page)
  await button(page, 'Disconnect the rider').click()
  const file = await save(page, 'Export replay file')
  const parsed = JSON.parse(file) as CrossingCase
  expect(parsed.expected).toEqual(expectation(replay(parsed)))
  expect(file).not.toMatch(/invite|email|token/i)

  const other = await browser.newContext()
  const fresh = await other.newPage()
  await open(fresh)
  await noWarning(fresh)
  await upload(fresh, 'Import replay file', file)
  const result = fresh.locator('.cxChecked')
  await expect(result).toHaveAttribute('data-result', 'match')
  await expect(result).toContainText(exact(parsed.expected?.siteFirstAheadMs as number))
  // Opening a file installs nothing.
  await noWarning(fresh)

  const steps = parsed.expected?.steps ?? []
  const step = steps[1]
  step.communityCount = 3
  parsed.title = '<img src=x onerror="document.title=1">'
  await upload(fresh, 'Import replay file', JSON.stringify(parsed))
  await expect(result).toHaveAttribute('data-result', 'different')
  await expect(result).toContainText(exact(step.atMs))
  await expect(result).toContainText('communityCount')
  await expect(result.locator('img')).toHaveCount(0)
  await upload(fresh, 'Import replay file', '{"schema":')
  await expect(result).toHaveAttribute('data-result', 'refused')
  await other.close()
})

test('a failed save never looks like success', async ({ page }) => {
  await page.addInitScript((key) => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.startsWith(key)) throw new DOMException('Full', 'QuotaExceededError')
      set.call(this, k, v)
    }
  }, storeKey)
  await open(page)
  await button(page, 'Save draft').click()
  await expect(page.locator('.cxNoteBox')).toHaveAttribute('data-ok', 'false')
  await expect(page.locator('.cxNoteBox')).toContainText('could not save')
  await expect(page.locator('.cxRecord')).toHaveCount(0)
  await expect(button(page, 'Mark reviewed and install')).toBeDisabled()
  await noWarning(page)
})

test('blocked storage and damaged data are named, not hidden', async ({ page, context }) => {
  await open(page)
  await install(page)
  await page.evaluate((k) => localStorage.setItem(k, '{"broken'), storeKey)
  await page.reload()
  await expect(page.locator('.cxStorage')).toContainText('backup copy')
  await expect(answer(page)).toContainText('Yes')
  await page.evaluate((k) => {
    localStorage.setItem(k, '{"broken')
    localStorage.setItem(`${k}:mirror`, 'also broken')
  }, storeKey)
  await page.reload()
  await expect(page.locator('.cxStorage')).toContainText('could not be read')
  await noWarning(page)

  const denied = await context.newPage()
  await denied.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Denied', 'SecurityError')
      },
    })
  })
  await open(denied)
  await expect(denied.locator('.cxStorage')).toContainText('blocks storage')
  await button(denied, 'Save draft').click()
  await expect(denied.locator('.cxNoteBox')).toHaveAttribute('data-ok', 'false')
  await button(denied, 'Clear rehearsal data').click()
  await expect(denied.locator('.cxNoteBox')).toHaveAttribute('data-ok', 'false')
  await noWarning(denied)
})

test('the whole path works with a keyboard alone', async ({ page }) => {
  await page.goto('/')
  const reach = async (name: string) => {
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press('Tab')
      const text = await page.evaluate(() => {
        const e = document.activeElement as HTMLInputElement | null
        return e && e !== document.body ? (e.labels?.[0]?.textContent ?? e.textContent ?? '') : ''
      })
      if (text.includes(name)) return
    }
    throw Error(`No tab stop for ${name}`)
  }
  await reach('Test a blind crossing')
  await page.keyboard.press('Enter')
  await expect(page.locator('#cxTitle')).toBeFocused()
  await reach('Now check the site while parked')
  await page.keyboard.press('Enter')
  await expect(page.locator('#cxSiteTitle')).toBeFocused()
  await reach('Save draft')
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle)
  expect(ring).toBe('solid')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Mark reviewed and install')).toBeEnabled()
  // Saving keeps the keyboard where it was.
  await expect(button(page, 'Save draft')).toBeFocused()
  await reach('Mark reviewed and install')
  await page.keyboard.press('Space')
  await expect(page.locator('.cxRecord[data-status="valid"]')).toBeVisible()
  await reach('See the answer')
  await page.keyboard.press('Enter')
  await expect(page.locator('#cxAnswer')).toBeFocused()
  await expect(answer(page)).toContainText('Yes')
  await reach('Remove the third report')
  await reach('Disconnect the rider')
  await page.keyboard.press('Space')
  await expect(button(page, 'Disconnect the rider')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Disconnect the rider')).toBeFocused()
})

test('events, scrubber and play move one shared time, and only the answer is announced', async ({ page }) => {
  await open(page)
  await install(page)
  const clock = page.locator('.cxFollow .cxClock')
  const status = page.locator('.crossingCheck [role="status"]')
  const spoken = await status.innerText()
  await expect(page.locator('.crossingCheck [aria-live="polite"], .crossingCheck [role="status"], .crossingCheck [role="alert"]')).toHaveCount(1)
  await button(page, 'To the start').click()
  await expect(clock).toHaveText('240 s')
  await expect(phone(page)).toContainText('No confirmed community warning')
  await button(page, 'Next event').click()
  await expect(clock).toHaveText('271 s')
  await expect(phone(page)).toContainText('Blind crossing ahead')
  await button(page, 'Previous event').click()
  await expect(clock).toHaveText('240 s')
  await page.getByLabel('Time in the approach').focus()
  await page.keyboard.press('ArrowRight')
  await expect(clock).toHaveText('241 s')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(clock).not.toHaveText('241 s')
  await button(page, 'Pause').click()
  expect(await status.innerText()).toBe(spoken)
  // What only a reviewer may know never reaches the phone.
  await expect(phone(page)).not.toContainText(/3,920|321\.8|braking/i)
})

for (const width of [320, 360])
  test(`fits ${width} px in both themes with large targets`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    await open(page)
    await page.getByText('More inputs').click()
    await install(page)
    for (const theme of ['Night mode', 'Day mode']) {
      await button(page, theme).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    const small = await page.locator('.crossingCheck').evaluate((root) =>
      [...root.querySelectorAll('button, summary, .cxFile, .cxTick, .cxChoice label, .cxField input, .cxRange')]
        .filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.9)
        .map((e) => e.textContent),
    )
    expect(small).toEqual([])
  })

test('the trial shows wrong alerts beside the gain, and says that its own gate failed', async ({ page }) => {
  await open(page)
  const run = trial.comparisons.find((c) => c.id === 'connected-100') as (typeof trial.comparisons)[number]
  const cut = trial.comparisons.find((c) => c.id === 'disconnected-100') as (typeof trial.comparisons)[number]
  const section = page.locator('[aria-labelledby="cxTrialTitle"]')
  const row = section.locator('[data-arm="reviews"]')
  const n = (x: number) => x.toLocaleString('en-IN')
  const timely = run.timing.blindCrossings as unknown as Record<string, { timely: number; eligible: number }>
  const later = cut.timing.blindCrossings as unknown as Record<string, { timely: number; eligible: number }>
  const alerts = run.alerts as unknown as Record<string, { falseAlerts: number }>
  await expect(row).toContainText(`${n(timely.E.timely)} of ${n(timely.E.eligible)}`)
  await expect(row).toContainText(`${n(alerts.E.falseAlerts)} alerts`)
  await expect(section).toContainText('It failed our own test.')
  await section.getByRole('button', { name: 'Cut every rider’s data' }).click()
  await expect(row).toContainText(`${n(later.E2.timely)} of ${n(later.E2.eligible)}`)
})

const second = async (page: Page, look: { direction: string; from: string; to: string } | null, who = 'second') => {
  await button(page, `Ask a ${who} person`).click()
  await expect(page.locator('.cxLook h3')).toBeFocused()
  // The first answer must not be on the form or on the card beside it.
  await expect(page.locator('.cxRecord')).toHaveCount(0)
  await expect(page.locator('.cxLook input:checked')).toHaveCount(0)
  if (look) {
    await page.getByLabel('Blocked for some riders').check()
    await expect(page.locator('.cxLook input[name="lookDirection"]:checked')).toHaveCount(0)
    await expect(page.getByLabel('Starts at (metres)')).toHaveValue('')
    await page.getByRole('group', { name: 'Blocked for riders coming from' }).getByText(`${look.direction} toward`).click()
    await page.getByLabel('Starts at (metres)').fill(look.from)
    await page.getByLabel('Ends at (metres)').fill(look.to)
  } else await page.getByLabel('Clear from both sides').check()
  await button(page, 'Save my answer').click()
}

test('a second person answers without seeing the first, and the record says that two agreed', async ({ page }) => {
  await open(page)
  await expect(button(page, 'Ask a second person')).toBeDisabled()
  await button(page, 'Save draft').click()
  await button(page, 'Ask a second person').click()
  await button(page, 'Save my answer').click()
  await expect(page.locator('.cxLook .cxError')).toContainText('blocked or clear')
  await button(page, 'Stop without answering').click()
  await second(page, { direction: 'Baramunda', from: '3905', to: '3950' })
  await expect(page.locator('.cxNoteBox')).toContainText('Two people agree')
  await noWarning(page)
  await button(page, 'Mark reviewed and install').click()
  await expect(page.locator('.cxRecord[data-status="valid"]')).toContainText('Two people, separately')
  await expect(answer(page)).toContainText('Yes')
  await page.reload()
  await expect(page.locator('.cxRecord[data-status="valid"]')).toContainText('Two people, separately')
})

test('two people who differ block the installation until a third settles it', async ({ page }) => {
  await open(page)
  await page.getByRole('group', { name: 'Riders coming from', exact: true }).getByText('Vani Vihar toward').click()
  await button(page, 'Save draft').click()
  await second(page, { direction: 'Baramunda', from: '3900', to: '3940' })
  await expect(page.locator('.cxNoteBox')).toContainText('different approaches')
  await expect(button(page, 'Mark reviewed and install')).toBeDisabled()
  await page.reload()
  await expect(button(page, 'Mark reviewed and install')).toBeDisabled()
  await second(page, { direction: 'Baramunda', from: '3910', to: '3950' }, 'third')
  await expect(page.locator('.cxNoteBox')).toContainText('the first was different')
  await button(page, 'Mark reviewed and install').click()
  await expect(page.locator('.cxRecord[data-status="valid"]')).toContainText('Baramunda toward')
  await expect(answer(page)).toContainText('Yes')
})

test('two clear views install nothing', async ({ page }) => {
  await open(page)
  await button(page, 'Save draft').click()
  await second(page, null)
  await second(page, null, 'third')
  await expect(page.locator('.cxNoteBox')).toContainText('nothing to install')
  await expect(button(page, 'Mark reviewed and install')).toBeDisabled()
  await expect(button(page, /Ask a (second|third) person/)).toBeDisabled()
  await noWarning(page)
})

test('the second trial panel shows the cost and the failed tests beside the gain', async ({ page }) => {
  await open(page)
  const section = page.locator('#cxPeople')
  for (const arm of ['D', 'E1', 'E3', 'E3-copy0'] as const) {
    const row = section.locator(`[data-arm="${arm}"]`)
    const { timing, alerts } = people.results[arm]
    await expect(row).toContainText(`${timing.timely.toLocaleString('en-IN')} of ${timing.eligible.toLocaleString('en-IN')}`)
    await expect(row).toContainText(alerts.falsePer100Traversals.toFixed(1))
  }
  const failed = Object.values(people.gates).filter((g) => typeof g === 'object' && !g.pass).length
  expect(failed).toBe(2)
  await expect(section).toContainText('Two of our four tests still fail.')
})
