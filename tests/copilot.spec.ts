import { expect, test } from '@playwright/test'

test('voice calls, trip score and evidence pack respond to the running replay', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const said: string[] = []
    ;(window as unknown as { said: string[] }).said = said
    ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string
      lang = ''
      constructor(t: string) {
        this.text = t
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel() {},
        speak(u: { text: string }) {
          said.push(u.text)
        },
      },
    })
  })
  await page.goto('/#events')
  const voice = page.getByRole('button', { name: /Voice (on|off)/ })
  await expect(voice).toHaveAttribute('aria-pressed', 'false')
  await voice.click()
  await expect(page.getByRole('button', { name: 'Voice on' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('.copilot .big')).toContainText('100')

  await page.getByRole('button', { name: 'Ride monitor', exact: true }).click()
  await page.getByRole('button', { name: 'Play replay' }).click()
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { said: string[] }).said.length), {
      timeout: 15000,
    })
    .toBeGreaterThan(0)
  const first = await page.evaluate(() => (window as unknown as { said: string[] }).said[0])
  expect(first).toMatch(/Pothole ahead, \d+ metres/)

  await page.getByRole('button', { name: 'Event log', exact: true }).click()
  await expect(page.locator('.copilot .live').first()).toContainText('Last call')
  await page.getByRole('button', { name: 'Build pack now' }).click()
  await expect(page.getByText(/Digest [0-9a-f]{16}/)).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByText('Technical copy for an insurer').click()
  await page.getByRole('button', { name: 'Download JSON' }).click()
  expect((await download).suggestedFilename()).toMatch(/^roadrelay-evidence-[0-9a-f]{8}\.json$/)
})
