import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Ice Edition home workspace, caller test, queue and New Research. Captured data only; nothing spends credits.
const snap = JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'))
const rezora = snap.opportunities.find((e: { runId: string }) => e.runId === 'rezora-customer-site').opportunity
const demo = rezora.proof.agentDemo

function watchConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource.*(404|401|403)/.test(m.text())) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('home: hero from data, queue selection updates the inspector without a reload', async ({ page }) => {
  const errors = watchConsole(page)
  await page.goto('/prospects')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One proof is ready.')
  await expect(page.getByText(/Olostep\s+\/\s+5 reviewed/)).toBeVisible()
  await expect(page.getByTestId('inspector-name')).toHaveText('Rezora IO')
  await expect(page.getByTestId('inspector')).toContainText('49 sections')
  await expect(page.getByTestId('inspector')).toContainText('5 pages')
  await expect(page.getByTestId('inspector')).toContainText('No buying signal')

  await page.evaluate(() => ((window as unknown as { __marker: number }).__marker = 1))
  await page.getByTestId('queue-meetluminary.ai').click()
  await expect(page.getByTestId('queue-meetluminary.ai')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('inspector-name')).toHaveText('Luminary')
  await expect(page.getByTestId('inspector-stopped')).toContainText('1 of 3 required sections verified')
  await expect(page.getByTestId('inspector')).toContainText('Outreach blocked')
  await page.getByText('Why? · What would help').click()
  await expect(page.getByTestId('inspector-stopped')).toContainText('Needs:')
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker), 'no full page reload').toBe(1)

  await page.getByTestId('queue-opsis.app').click()
  await expect(page.getByTestId('inspector-stopped')).toContainText('No supported use case')

  await page.getByRole('button', { name: 'Review Rezora' }).click()
  await expect(page.getByTestId('inspector-name')).toHaveText('Rezora IO')
  expect(errors).toEqual([])
})

test('home: all six caller questions, evidence expansion, refusal and own question', async ({ page }) => {
  await page.goto('/prospects')
  const labels = ['Areas', 'Repairs', 'Military', 'Office', 'Hours', 'Fees']
  const saved = [...demo.answers, demo.unsupported]
  for (const [i, label] of labels.entries()) {
    await page.getByRole('option', { name: label }).click()
    await expect(page.getByRole('option', { name: label })).toHaveAttribute('aria-selected', 'true')
    const panel = page.getByTestId('caller-answer')
    await expect(panel.getByRole('heading')).toHaveText(saved[i].question)
    if (saved[i].answered) {
      await panel.getByText('View evidence').click()
      await expect(panel.getByRole('link', { name: /Original page/ }).first()).toHaveAttribute('href', saved[i].citations[0].sourceUrl)
      await expect(panel).toContainText(saved[i].citations[0].section)
    } else {
      await expect(panel.getByTestId('declined')).toHaveText('Declined · no verified answer')
      await expect(panel.getByText('View evidence')).toHaveCount(0)
    }
  }
  await page.getByLabel('Ask your own question').fill('Do you do home staging?')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByTestId('caller-answer')).toContainText(/Home Staging/i)
})

test('home: queue search, status filter, sorting, history and CSV export', async ({ page }) => {
  await page.goto('/prospects')
  const rows = page.locator('[data-testid^="queue-"]')
  await page.getByPlaceholder('Find company…').fill('lum')
  await expect(rows).toHaveCount(1)
  await page.getByPlaceholder('Find company…').fill('')
  await page.getByLabel('Filter by status').selectOption('partial')
  await expect(rows).toHaveCount(2)
  await page.getByLabel('Filter by status').selectOption('all')
  await page.getByRole('button', { name: 'Company' }).click()
  await expect(rows.first()).toContainText('Luminary')
  await page.getByRole('button', { name: 'Show original benchmark' }).click()
  await expect(page.getByText(/Original benchmark · 12 Dec/)).toBeVisible()
  await expect(page.getByTestId('queue-rezora.io')).toContainText('Needs input')
  await page.getByRole('button', { name: 'Show latest result per company' }).click()
  await expect(page.getByTestId('queue-rezora.io')).toContainText('Verified')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()])
  const csv = readFileSync((await dl.path())!, 'utf8')
  expect(csv.split('\n')[0]).toBe('company,domain,proof,sections,status,run')
  expect(csv.split('\n')).toHaveLength(6)
  expect(csv).not.toMatch(/^"?[=+@-]/m)
})

test('new research: captured candidates, several domains and a CSV, never runs in captured mode', async ({ page }) => {
  await page.goto('/prospects')
  await page.getByRole('button', { name: 'New research' }).first().click()
  await page.getByRole('radio', { name: /Find new customers/ }).click()
  await page.getByLabel('Your website').fill('olostep.com')
  await page.getByLabel('Who are your ideal customers?').fill('AI voice agent companies serving healthcare businesses')
  await page.getByRole('button', { name: '10', exact: true }).click()
  await page.getByTestId('nr-discover').click()
  const items = page.getByRole('list', { name: 'ICP matches' }).locator('li')
  await expect(items.first()).toBeVisible()
  expect(await items.count()).toBeLessThanOrEqual(10)
  await expect(page.getByText(/new$/).first()).toBeVisible()
  await page.getByRole('radio', { name: /Prove value to a prospect/ }).click()
  await page.getByLabel('Prospect websites').fill('rezora.io\nnewco-example.com\nhttps://www.other-example.org/x\n=cmd()')
  await expect(page.getByText('3 websites · 1 already researched')).toBeVisible()
  await expect(page.getByText('2 new')).toBeVisible()
  await page.getByLabel('Upload CSV').setInputFiles({ name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('domain\nalpha-example.com\nbeta-example.com\nalpha-example.com\n') })
  await expect(page.getByLabel('Prospect websites')).toHaveValue('alpha-example.com\nbeta-example.com')
  await expect(page.getByText('Live research is off in this workspace')).toBeVisible()
  await expect(page.getByRole('button', { name: /Run live research/ })).toHaveCount(0)
})
