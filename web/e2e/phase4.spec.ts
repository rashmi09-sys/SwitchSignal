import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const snap = JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'))
const TOKEN = Object.keys(snap.proofPages)[0] as string

// Phase 4: Switchboard, evidence-linked outreach, views and mobile. Captured data only; nothing spends credits.

function watchConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource.*(404|401|403)/.test(m.text())) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('switchboard: headline from data, outcome grouping, node selection highlights one journey', async ({ page }) => {
  const errors = watchConsole(page)
  await page.goto('/switchboard')
  await expect(page.getByTestId('board-headline')).toHaveText('Five prospects. One ready for review.')
  const map = page.getByTestId('switchboard-map')
  // Grouping: two partial companies share one decision node, two skipped share another.
  await expect(map.locator('path[data-company]')).toHaveCount(5)
  await expect(page.getByTestId('decision-partial')).toContainText('Needs more data')
  await expect(page.getByTestId('decision-skipped')).toContainText('No match')
  await expect(page.getByTestId('decision-ready-review')).toContainText('4 drafts ready')

  // Rezora is selected by default: its path is the only active one.
  await expect(page.getByTestId('node-rezora.io')).toHaveAttribute('aria-pressed', 'true')
  await expect(map.locator('path[data-active="true"]')).toHaveCount(1)
  await expect(page.getByTestId('detail-company')).toContainText('Rezora IO')

  // Rejected journey: selecting Opsis moves the highlight and explains the stop.
  await page.getByTestId('node-opsis.app').click()
  await expect(page.getByTestId('node-opsis.app')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('node-rezora.io')).toHaveAttribute('aria-pressed', 'false')
  await expect(map.locator('path[data-active="true"]')).toHaveCount(1)
  await expect(page.getByTestId('detail-company')).toContainText('Why was Opsis skipped?')
  await expect(page.getByTestId('detail-company')).toContainText('Skipped')

  // Decision node: explains what happened and lights up both member paths.
  await page.getByTestId('decision-partial').click()
  await expect(page.getByTestId('detail-node')).toBeVisible()
  await expect(map.locator('path[data-active="true"]')).toHaveCount(2)
  await expect(page.getByTestId('detail-node')).toContainText('Sisyphus Labs')
  await expect(page.getByTestId('detail-node')).toContainText('Luminary')

  await page.getByRole('button', { name: 'Reset selection' }).click()
  await expect(map.locator('path[data-active="true"]')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('switchboard: original benchmark is kept apart from the latest result, replay is labelled', async ({ page }) => {
  await page.goto('/switchboard')
  await page.getByRole('button', { name: /Original benchmark/ }).click()
  await expect(page.getByRole('button', { name: /Original benchmark/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('board-headline')).not.toHaveText('Five prospects. One ready for review.')
  await expect(page.getByTestId('decision-ready-review')).toHaveCount(0)
  await expect(page.getByTestId('decision-waiting')).toBeVisible()
  await page.getByRole('button', { name: /Latest result per company/ }).click()
  await expect(page.getByTestId('decision-ready-review')).toBeVisible()
  await page.getByRole('button', { name: 'Replay research' }).click()
  await expect(page.getByText(/Replay of the recorded run/)).toBeVisible()
})

test('prospects: table and switchboard views switch without losing data', async ({ page }) => {
  await page.goto('/prospects')
  await expect(page.locator('[data-testid^="queue-"]')).toHaveCount(5)
  await expect(page.getByTestId('queue-rezora.io')).toContainText('Verified')
  await expect(page.getByTestId('queue-rezora.io')).toContainText('49')
  await page.getByRole('link', { name: 'Switchboard' }).last().click()
  await expect(page).toHaveURL(/view=switchboard/)
  await expect(page.getByTestId('switchboard-map')).toBeVisible()
  await expect(page.getByTestId('switchboard-map').locator('path[data-company]')).toHaveCount(5)
  await page.getByRole('link', { name: 'Table' }).click()
  await expect(page.locator('[data-testid^="queue-"]')).toHaveCount(5)
  await page.goto('/prospects?view=list')
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await expect(page.locator('tbody tr').filter({ hasText: 'Rezora IO' })).toContainText('4 drafts · unsent')
})

test('outreach: clicking a claim highlights its recorded evidence; edited text loses its mapping', async ({ page }) => {
  await page.goto('/outreach?prospect=rezora.io')
  const claims = page.getByTestId('claim')
  await expect(claims).toHaveCount(6)
  await expect(page.getByText('6 of 6 recorded claims found word for word')).toBeVisible()
  await claims.nth(2).click()
  await expect(claims.nth(2)).toHaveAttribute('aria-pressed', 'true')
  const active = page.locator('[data-testid="evidence-item"][data-active="true"]')
  await expect(active).toHaveCount(1)
  await expect(active).toContainText('5 pages captured; proof has 49 verified sections')
  await expect(page.getByText('Unsent · never sent from SwitchSignal')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Send/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Edit draft' }).click()
  await page.getByLabel('Message').fill('Hi, a sentence nobody recorded evidence for.')
  await page.getByRole('button', { name: 'Done editing' }).click()
  await expect(page.getByTestId('claim')).toHaveCount(0)
  await expect(page.getByText('0 of 6 recorded claims found word for word')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark for review' })).toBeDisabled()
  await page.getByRole('button', { name: 'Reset to generated' }).click()
  await expect(page.getByTestId('claim')).toHaveCount(6)
})

test('captured mode shows no live runs and the dialog never runs research', async ({ page, request }) => {
  await page.goto('/prospects')
  await expect(page.getByText('LIVE', { exact: true })).toHaveCount(0)
  await page.goto('/switchboard')
  await page.getByRole('button', { name: 'New research' }).first().click()
  await expect(page.getByRole('heading', { name: 'What would you like to find?' })).toBeVisible()
  await page.getByRole('radio', { name: /Find new customers/ }).click()
  await page.getByLabel('Your website').fill('olostep.com')
  await expect(page.getByTestId('nr-discover')).toBeDisabled()
  await page.getByRole('button', { name: 'AI voice agent companies serving healthcare and real estate businesses' }).click()
  await page.getByTestId('nr-discover').click()
  await expect(page.getByTestId('nr-results')).toContainText('not a live web search')
  await expect(page.getByTestId('nr-results')).toContainText('(suggested, not identified)')
  await expect(page.getByText(/Nothing was run and nothing was spent/)).toBeVisible()
  await page.getByRole('radio', { name: /Prove value to a prospect/ }).click()
  await page.getByLabel('Prospect website').fill('newco-example.com')
  await expect(page.getByText('Live research is off in this workspace')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Run live research' })).toHaveCount(0)
  expect((await request.post('/api/research', { data: { website: 'newco-example.com', confirmMaxCredits: 8 } })).status()).toBe(403)
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('drawer navigation, vertical journey, no horizontal overflow', async ({ page }) => {
    const errors = watchConsole(page)
    await page.goto('/switchboard')
    await expect(page.getByTestId('switchboard-map')).toBeHidden()
    const list = page.getByTestId('switchboard-list')
    await expect(list).toBeVisible()
    await list.getByRole('button', { name: /Luminary/ }).click()
    await expect(page.getByTestId('detail-company')).toContainText('Why was Luminary stopped?')
    for (const path of ['/switchboard', '/prospects/rezora.io', '/outreach?prospect=rezora.io', '/proof-lab', '/discover', `/preview/${TOKEN}`]) {
      await page.goto(path)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
    await page.goto('/switchboard')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Outreach' }).click()
    await expect(page).toHaveURL(/\/outreach/)
    expect(errors).toEqual([])
  })
})
