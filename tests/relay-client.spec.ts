import { test, expect, type Page } from '@playwright/test'
import { packVote } from '../src/transfer.ts'

const room = 'a'.repeat(32)
const device = 'b'.repeat(32)
const source = 'c'.repeat(32)
const spot = { segment: 56, kind: 'Pothole' } as const

async function seed(page: Page, queue: unknown[], entries: unknown[] = []) {
  await page.addInitScript(
    (group) => localStorage.setItem('roadrelay:group:1', JSON.stringify(group)),
    { room, device, queue, entries, last: Date.now() },
  )
}
const pending = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('roadrelay:group:1') ?? 'null')?.queue)

test('restore keeps valid reports alongside damaged or stale local records', async ({ page }) => {
  const at = Date.now() - 1000
  const vote = { ...spot, at }
  await seed(
    page,
    [null, vote, { ...vote, segment: -1 }, { ...vote, source: 1 }, { ...vote, at: at - 900000 }],
    [null, { ...spot, count: 99, oldest: at, latest: at - 1 }],
  )
  await page.route('**/api/relay', (route) => route.abort())
  await page.goto('/#live')
  await expect(page.getByText(/1 queued/)).toBeVisible()
  await expect.poll(() => pending(page)).toEqual([vote])
  await expect(page.locator('.liveBottom')).not.toContainText('99 reports')
})

test('incomplete receipt keeps the report for retry, a matching receipt clears it', async ({
  page,
}) => {
  const at = Date.now() - 1000
  const vote = { ...spot, at, source }
  await seed(page, [vote])
  let healthy = false
  await page.route('**/api/relay', (route) => {
    const body = route.request().postDataJSON()
    if (body.report) expect(body.device).toBe(source)
    return route.fulfill({
      json: {
        now: Date.now(),
        ack: body.report?.at ?? null,
        // The sender ran ten seconds fast when this report first reached the server.
        groups: healthy ? [{ ...spot, oldest: at - 10000, latest: at - 10000, count: 1 }] : [],
      },
    })
  })
  await page.goto('/#live')
  await expect(page.getByText('Reconnecting', { exact: true })).toBeVisible()
  expect(await pending(page)).toEqual([vote])
  healthy = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText(/0 queued/)).toBeVisible()
  await expect(page.locator('.liveBottom')).toContainText('1 report')
})

test('receiving an updated SMS keeps the newest report per source and spot', async ({ page }) => {
  const at = Date.now() - 1000
  const vote = { ...spot, at, source }
  await seed(page, [{ ...vote, at: at - 10000 }])
  await page.route('**/api/relay', (route) => route.abort())
  await page.goto('/#live')
  await page.getByRole('button', { name: 'Receive report' }).click()
  await page.getByLabel('Received report code').fill(await packVote(room, source, vote))
  await page.getByRole('button', { name: 'Relay to group' }).click()
  await expect.poll(() => pending(page)).toEqual([vote])
})

test('cached reports age from the relay clock when the receiving phone runs slow', async ({
  page,
  context,
}) => {
  await seed(page, [])
  await page.route('**/api/relay', (route) => {
    const now = Date.now() + 60000
    return route.fulfill({
      json: { now, ack: null, groups: [{ ...spot, count: 3, latest: now, oldest: now - 897500 }] },
    })
  })
  await page.goto('/#live')
  const panel = page.locator('.liveBottom')
  await expect(panel).toContainText('3 reports')
  await context.setOffline(true)
  await expect(panel).not.toContainText('3 reports')
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('roadrelay:group:1') ?? 'null')?.entries),
    )
    .toEqual([])
})

test('only a definitive relay rejection advances to the next queued report', async ({ page }) => {
  const at = Date.now() - 1000
  const first = { ...spot, at }
  const next = { ...spot, segment: 57, at }
  await seed(page, [first, next])
  let definitive = false
  await page.route('**/api/relay', (route) => {
    const { report } = route.request().postDataJSON()
    if (report?.segment === first.segment) {
      return route.fulfill({
        status: 410,
        json: { error: definitive ? 'Report expired' : 'Temporary failure' },
      })
    }
    return route.abort()
  })
  await page.goto('/#live')
  await expect(page.getByText('Reconnecting', { exact: true })).toBeVisible()
  expect(await pending(page)).toEqual([first, next])
  definitive = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => pending(page)).toEqual([next])
})
