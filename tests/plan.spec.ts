import { type Page, expect, test } from '@playwright/test'

const danger = async (page: Page, n: number) =>
  Number(await page.locator('.variant').nth(n).locator('.big b').innerText())

test('what if: repairing the worst hazards lowers the danger, and the safest variant is named', async ({
  page,
}) => {
  await page.goto('/#plan')
  await expect(page.getByRole('heading', { name: 'What if', exact: true })).toBeVisible()
  await expect(page.locator('.variant')).toHaveCount(3)
  const asIs = await danger(page, 0)
  const fixed = await danger(page, 1)
  expect(asIs).toBeGreaterThan(0)
  expect(fixed).toBeLessThan(asIs)
  await expect(page.locator('.variant[data-best="true"]')).toHaveCount(1)
  await expect(
    page.locator('.variant[data-best="true"]').getByLabel(/Name of variant/),
  ).toHaveValue('Fix the 3 worst first')
  await expect(page.locator('.variant').nth(1)).toContainText(/vs the first/)
})

test('what if: night and rain raise the danger, and the plan is remembered', async ({ page }) => {
  await page.goto('/#plan')
  const card = page.locator('.variant').first()
  await card.getByRole('button', { name: 'Day', exact: true }).click()
  const day = await danger(page, 0)
  await card.getByRole('button', { name: 'Night', exact: true }).click()
  await card.getByRole('button', { name: 'Wet', exact: true }).click()
  expect(await danger(page, 0)).toBeGreaterThan(day)
  await page.reload()
  await expect(
    page.locator('.variant').first().getByRole('button', { name: 'Wet' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('what if: variants can be added up to four, removed, renamed and shared', async ({ page }) => {
  await page.addInitScript(() => {
    ;(navigator as unknown as { share: (d: { text: string }) => Promise<void> }).share = async (
      d,
    ) => {
      ;(window as unknown as { sent: string }).sent = d.text
    }
  })
  await page.goto('/#plan')
  await page.getByRole('button', { name: /Add a variant/ }).click()
  await expect(page.locator('.variant')).toHaveCount(4)
  await expect(page.getByRole('button', { name: /Add a variant/ })).toHaveCount(0)
  await page.getByLabel('Name of variant 4').fill('Rainy commute')
  await page.getByRole('button', { name: 'Remove Variant 4' }).count()
  await page.getByRole('button', { name: 'Remove Rainy commute' }).click()
  await expect(page.locator('.variant')).toHaveCount(3)
  await page.getByRole('button', { name: /Share this comparison/ }).click()
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent)
  expect(sent).toMatch(/not a crash forecast/)
  expect(sent).toContain('Fix the 3 worst first')
})

test('phones get a bottom tab bar, wide screens a top bar, and SOS is always there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#plan')
  const tabs = page.getByRole('navigation', { name: 'Tabs' })
  await expect(tabs).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'More pages' })).toBeHidden()
  await expect(tabs.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page')
  await tabs.getByRole('link', { name: 'Alerts' }).click()
  await expect(page.getByRole('heading', { name: 'Road notices' })).toBeVisible()
  await page.getByRole('link', { name: 'Emergency steps' }).click()
  await expect(page.getByRole('heading', { name: /step by step/ })).toBeVisible()
  await tabs.getByRole('button', { name: 'Ride' }).click()
  await expect(page.locator('.dock')).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#plan')
  await expect(page.getByRole('navigation', { name: 'Tabs' })).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'More pages' })).toBeVisible()
})
