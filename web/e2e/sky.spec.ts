import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Sky home: the agent search. Saved mode only; nothing here can spend credits.
const snap = JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'))

function watchConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource.*(404|401|403)/.test(m.text())) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('sky: saved search covers the whole directory, paginates, labels its source and finds nothing honestly', async ({ page }) => {
  const errors = watchConsole(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prove it before you pitch it.')
  await expect(page.getByTestId('workflow').getByRole('button')).toHaveCount(6)
  await page.getByRole('button', { name: 'Browse companies' }).click()
  await expect(page.getByTestId('sky-hit')).toHaveCount(10)
  await expect(page.getByText(`1–10 of ${snap.directory.rows.length}`)).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText(`11–20 of ${snap.directory.rows.length}`)).toBeVisible()
  await expect(page.getByText(/Saved list · .* · not a live web search/)).toBeVisible()

  await page.getByLabel('Search companies by name, website or service').fill('voice')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  const voice = snap.directory.rows.filter((r: { name: string; website: string | null; oneLiner: string | null }) => `${r.name} ${r.website ?? ''} ${r.oneLiner ?? ''}`.toLowerCase().includes('voice')).length
  expect(voice).toBeGreaterThan(5)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(`${voice} matches`)).toBeVisible()
  await expect(page.getByTestId('live-off')).toBeVisible()

  await page.getByLabel('Search companies by name, website or service').fill('rezora')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  const rez = page.getByTestId('sky-hit').first()
  await expect(rez).toContainText('Researched')
  await expect(rez).toContainText('Verified proof')

  await page.getByLabel('Search companies by name, website or service').fill('zzqqxx-nothing')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  await expect(page.getByTestId('no-match')).toBeVisible()
  expect(errors).toEqual([])
})

test('sky: selecting matches shows count and cost, and research never runs in saved mode', async ({ page, request }) => {
  await page.goto('/')
  await page.getByLabel('Search companies by name, website or service').fill('voice')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  const boxes = page.getByRole('checkbox')
  await boxes.nth(0).click()
  await boxes.nth(1).click()
  await expect(page.getByTestId('selection-bar')).toContainText('2 selected · est. 14 credits')
  await page.getByRole('button', { name: 'Review and research' }).click()
  await expect(page.getByRole('heading', { name: 'What would you like to find?' })).toBeVisible()
  await expect(page.getByText('2 new')).toBeVisible()
  await expect(page.getByText('Live research is off in this workspace')).toBeVisible()
  await expect(page.getByRole('button', { name: /Run live research/ })).toHaveCount(0)

  const d = await request.post('/api/discover', { data: { query: 'voice ai for dentists', confirmMaxCredits: 5 } })
  expect(d.status()).toBe(403)
  expect((await d.json()).mode).toBe('captured')
  expect((await request.post('/api/research', { data: { website: 'acme-example.com', confirmMaxCredits: 8 } })).status()).toBe(403)
})

test('sky: typed websites become research targets; all five shortcuts open real data', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Search companies by name, website or service').fill('rezora.io, newco-example.com')
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  await expect(page.getByText('2 websites')).toBeVisible()
  await expect(page.getByText('Already researched')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Select newco-example.com' })).toBeVisible()

  const nav = page.getByRole('navigation', { name: 'Shortcuts' })
  await nav.getByRole('button', { name: 'Signals' }).click()
  await expect(page.getByTestId('signal-stages')).toContainText('15Research needed')
  await expect(page.getByTestId('signal-stages')).toContainText('0Outreach ready')
  await expect(page.getByTestId('signal-item')).toHaveCount(snap.modeA.signals.length)
  await page.getByTestId('signal-item').first().locator('summary').click()
  await expect(page.getByTestId('signal-item').first()).toContainText('untested competitor-reported claim')
  await nav.getByRole('button', { name: 'Prospects' }).click()
  await expect(page.getByTestId('sky-card')).toContainText('Rezora IO')
  await expect(page.getByRole('link', { name: 'Map view' })).toHaveAttribute('href', '/switchboard')
  await nav.getByRole('button', { name: 'Proof' }).click()
  await page.getByRole('button', { name: /commission rate/ }).click()
  await expect(page.getByTestId('declined')).toBeVisible()
  await nav.getByRole('button', { name: 'Email' }).click()
  await expect(page.getByTestId('sky-email')).toContainText('{{PROOF_URL}}')
  await expect(page.getByTestId('sky-card')).toContainText('Unsent draft')
  await expect(page.getByTestId('sky-subjects')).toContainText('Five pages. 49 usable sections.')
  await page.getByRole('tab', { name: 'Best case / worst case' }).click()
  await expect(page.getByTestId('sky-email')).toContainText('Worst case, you keep the dataset.')
  await expect(page.getByTestId('sky-email')).toContainText('independent example')
  await expect(page.getByTestId('sky-email')).not.toContainText('49 answers')
  await nav.getByRole('button', { name: 'History' }).click()
  await expect(page.getByTestId('sky-card')).toContainText('Original benchmark')
})

test.describe('sky mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('one column, no overflow, shortcuts work', async ({ page }) => {
    await page.goto('/')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
    await page.getByRole('navigation', { name: 'Shortcuts' }).getByRole('button', { name: 'Proof' }).click()
    await expect(page.getByTestId('sky-proof')).toBeVisible()
    await page.getByRole('button', { name: 'Try demo' }).count()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  })
})
