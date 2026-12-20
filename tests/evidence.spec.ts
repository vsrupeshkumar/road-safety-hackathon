import { expect, test } from '@playwright/test'

test('evidence page shows official Tamil Nadu and Chennai numbers with their source', async ({
  page,
}) => {
  await page.goto('/#evidence')
  await expect(page.getByRole('heading', { name: 'Road safety evidence' })).toBeVisible()
  await expect(page.getByText('Official historical data').first()).toBeVisible()
  const tn = page.getByRole('region', { name: 'Tamil Nadu, 2020 to 2024' })
  await expect(tn.getByRole('row', { name: /2024.*67,526.*18,449/ })).toBeVisible()
  await expect(
    page.getByText(/Chennai recorded 3,762 accidents, 542 deaths and 3,970 injuries/),
  ).toBeVisible()
  await expect(page.getByText(/Two-wheeler riders and passengers were 46.2%/)).toBeVisible()
  await page.getByRole('button', { name: 'Accidents', exact: true }).click()
  await expect(page.getByRole('list', { name: /Top 10 states by accidents/ })).toContainText(
    'Tamil Nadu',
  )
})

test('data sources page lists the checks, the licence position and what was not used', async ({
  page,
}) => {
  await page.goto('/#sources')
  await expect(page.getByRole('heading', { name: 'Data sources' })).toBeVisible()
  await expect(
    page.getByText('State accidents sum to the published All-India total, per year'),
  ).toBeVisible()
  await expect(page.getByText(/not redistributed/)).toBeVisible()
  await expect(page.getByText(/could not\s+be fetched by a script/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the source' }).first()).toHaveAttribute(
    'href',
    /morth\.gov\.in/,
  )
})
