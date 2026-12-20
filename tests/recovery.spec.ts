import { expect, test, type Page } from '@playwright/test'
import { initial, type Ride } from '../src/engine.ts'
import { randomUUID } from 'node:crypto'

const key = 'roadrelay:ride:1'
const packet = (age: number) => ({
  id: randomUUID(),
  at: Date.now() - age,
  g: 4,
  lean: 75,
  m: 1234,
})
async function load(page: Page, state: unknown) {
  await page.addInitScript(
    ({ key, state }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state))
    },
    { key, state },
  )
  await page.goto('/#ride')
}
const saved = (page: Page): Promise<Ride> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), key)

test('reload repairs malformed records and persists an overdue check before the next click', async ({
  page,
}) => {
  const check = packet(15000)
  const ride = initial(Date.now())
  await load(page, {
    ...ride,
    offline: true,
    check,
    logs: [null, ...ride.logs],
    cases: [{}, null],
    reports: [null, ...ride.reports],
  })
  await expect(page.getByRole('dialog')).toContainText('Queued offline')
  const restored = await saved(page)
  expect(restored.check).toBeNull()
  expect(restored.cases).toEqual([{ packet: check, received: false }])
  expect(restored.reports).toEqual(ride.reports)
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Queued offline')
  expect((await saved(page)).cases).toHaveLength(1)
})

test('permanent rejection and wrong receipt cannot block newer handoffs or lose the originals', async ({
  page,
}) => {
  const packets = [packet(16000), packet(18000), packet(20000)]
  const attempts: string[] = []
  let recover = false
  await page.route('**/api/drills', async (route) => {
    const { id } = route.request().postDataJSON()
    attempts.push(id)
    if (!recover && id === packets[2].id)
      return route.fulfill({ status: 409, json: { error: 'Conflict' } })
    const receipt = !recover && id === packets[1].id ? packets[2].id : id
    await route.fulfill({ json: { id: receipt, received: true } })
  })
  await load(page, {
    ...initial(Date.now()),
    cases: packets.map((packet) => ({ packet, received: false })),
  })
  const statuses = async () => (await saved(page)).cases.map((c) => c.received)
  await expect.poll(statuses).toEqual([true, false, false])
  expect(attempts).toEqual(packets.map((p) => p.id).reverse())
  await page.getByRole('button', { name: 'Offline ready' }).click()
  await expect(page.getByRole('dialog')).toContainText('1 rejected')
  recover = true
  await page.getByRole('button', { name: 'Retry pending handoffs' }).click()
  await expect.poll(statuses).toEqual([true, true, true])
  expect(attempts).toHaveLength(5)
  await expect(page.getByRole('button', { name: 'Retry pending handoffs' })).toHaveCount(0)
})

test('a tyre hold opens inspection and repeated speed comparisons preserve the ride', async ({
  page,
}) => {
  await page.goto('/#ride')
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  await button('Trip forecast').click()
  await button('Simulate a slow leak').click()
  await button('Stop for inspection').click()
  await button('Close').click()
  await button('Inspect tyre').click()
  await button('Simulate inspection & repair').click()
  const slider = page.getByLabel('Comparison speed')
  await expect(slider).toBeVisible()
  await slider.fill('23')
  await button(/Simulate 23 km/).click()
  await slider.fill('15')
  await button(/Simulate 15 km/).click()
  await expect(slider).toHaveCount(0)
  expect((await saved(page)).logs.map((l) => l.title)).toContain('Inspection complete')
})
