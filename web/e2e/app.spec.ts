import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// The numbers on screen must equal the numbers in the snapshot built from the captures.
const snap = JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'))
const TOKEN = Object.keys(snap.proofPages)[0] as string

function watchConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource.*(404|401|403)/.test(m.text())) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

const ROUTES = [
  ['/switchboard', 'Five prospects. One ready for review.'],
  ['/overview', 'Who should you reach out to today?'],
  ['/discover', 'Find customers looking for a change.'],
  ['/prospects', 'One proof is ready.'],
  ['/prospects/rezora.io', 'Rezora IO'],
  ['/proof-lab', 'See what we built for them.'],
  ['/outreach', 'Every sentence, backed by evidence.'],
  ['/activity', 'Every request, every step.'],
  ['/credits', 'Where the credits went.'],
  ['/settings', 'Mode, connection, limits.'],
] as const

test('every console route renders without console errors, and the top bar and workspace menu navigate', async ({ page }) => {
  const errors = watchConsole(page)
  for (const [path, heading] of ROUTES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }
  await page.goto('/prospects')
  for (const label of ['Signals', 'Proof lab', 'Outreach', 'Prospects']) {
    const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: new RegExp(`^${label}`) })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
  for (const label of ['Switchboard', 'Overview', 'Activity', 'Credits', 'Settings']) {
    await page.getByRole('button', { name: 'Workspace menu' }).click()
    await page.getByRole('menuitem', { name: new RegExp(label) }).click()
    await expect(page).toHaveURL(new RegExp(`/${label.toLowerCase()}$`))
  }
  expect(errors).toEqual([])
})

test('overview metrics match their sources and keep the benchmark separate', async ({ page }) => {
  await page.goto('/overview')
  const metric = (label: string) => page.locator('main dt', { hasText: label }).first().locator('..')
  const verified = snap.opportunities.filter((e: { opportunity: { proof: { status: string } | null } }) => e.opportunity.proof?.status === 'VERIFIED').length
  await expect(metric('Prospects researched')).toContainText('5')
  await expect(metric('Signals discovered')).toContainText(String(snap.modeA.listed))
  await expect(metric('Verified proofs')).toContainText(String(verified))
  await expect(metric('Verified proofs')).toContainText('0 in the original benchmark')
  await expect(metric('Credits consumed')).toContainText(String(snap.credits.balanceHistory.totalCredits))
  await expect(page.getByText('Benchmark', { exact: true })).toHaveCount(5)
  await expect(page.getByText('Follow-up run', { exact: true })).toHaveCount(1)
})

test('discover: real counts, filters, empty state for explicit intent, and the detail panel', async ({ page }) => {
  await page.goto('/discover')
  const funnel = page.getByTestId('discover-funnel').locator('li')
  await expect(funnel.nth(0)).toContainText(`${snap.modeA.listed}Issues listed`)
  await expect(funnel.nth(1)).toContainText(`${snap.modeA.screenedOut}Screened out`)
  await expect(funnel.nth(2)).toContainText(`${snap.modeA.signals.length}Examined`)
  await expect(funnel.nth(3)).toContainText('15Research needed')
  await expect(funnel.nth(4)).toContainText('0Opportunities')
  await expect(page.getByText('15 problems worth researching. No company identified yet.')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(24)
  await page.getByRole('button', { name: /^Opportunity/ }).click()
  await expect(page.getByText('No signals match')).toBeVisible()
  await page.getByRole('button', { name: /^Research needed/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(15)
  await page.getByRole('button', { name: /Has a page to test/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(7)
  await page.getByRole('button', { name: /^All/ }).click()
  await page.getByPlaceholder('Search problems, competitors…').fill('Jina')
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await page.locator('tbody tr').first().click()
  const dialog = page.getByRole('dialog')
  for (const h of ['Evidence', 'Next']) await expect(dialog.getByRole('heading', { name: h, exact: true })).toBeVisible()
  await expect(dialog.getByText('Untested competitor-reported claim.')).toBeVisible()
  await dialog.getByText('Evidence details').click()
  await expect(dialog.getByText(/First-pass decision:/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('tab', { name: /Screened out/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(snap.modeA.screenedOut)
})

test('prospects: search, sort, CSV export is formula-safe, and import checks duplicates', async ({ page }) => {
  await page.goto('/prospects?view=list')
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await page.getByPlaceholder('Search companies…').fill('rez')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByPlaceholder('Search companies…').fill('')
  await page.getByRole('button', { name: 'Company' }).click()
  await expect(page.locator('tbody tr').first()).toContainText('Luminary')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()])
  const csv = readFileSync((await download.path())!, 'utf8')
  expect(csv.split('\n')[0]).toContain('company,website,industry')
  expect(csv).toContain('Rezora IO')
  expect(csv).not.toMatch(/^[=+@-]/m)

  await page.getByRole('button', { name: 'Import' }).click()
  await page.getByLabel('Websites').fill('domain\nrezora.io\nhttps://www.newco-example.com\nnewco-example.com\nlocalhost\n=HYPERLINK("x")')
  await page.getByRole('button', { name: 'Check list' }).click()
  await expect(page.getByText('5 rows:')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Duplicate', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('Already researched', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add 1 new to the import list' }).click()
  await expect(page.getByText('Imported, not researched')).toBeVisible()
  await expect(page.getByText('newco-example.com')).toBeVisible()
})

test('workspace: three independent assessments, run history and tabs', async ({ page }) => {
  await page.goto('/prospects/rezora.io')
  await expect(page.getByRole('heading', { name: 'Technical proof' })).toBeVisible()
  const panels = page.locator('section').filter({ has: page.getByRole('heading', { name: /Technical proof|Business relevance|Buying intent/ }) })
  await expect(panels.nth(0)).toContainText('Verified')
  await expect(panels.nth(1)).toContainText('Strong')
  await expect(panels.nth(2)).toContainText('None observed')
  await page.getByRole('tab', { name: /Proof/ }).click()
  await expect(page.getByText('49 verified records')).toBeVisible()
  await page.getByRole('navigation', { name: 'Research runs' }).getByRole('link', { name: /Original benchmark/ }).click()
  await expect(page.getByText('Waiting for input').first()).toBeVisible()
  await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Technical proof' }) }).first()).toContainText('Not run')
})

test('proof lab: saved caller questions, the unsupported one is declined, free-form questions quote or decline', async ({ page }) => {
  await page.goto('/proof-lab')
  await expect(page.getByText('49', { exact: true }).first()).toBeVisible()
  await expect(page.getByTestId('proof-flow')).toContainText('Input')
  await expect(page.getByTestId('proof-flow')).toContainText('Verification')
  const stats = page.getByTestId('proof-stats')
  for (const [v, l] of [['49', 'verified sections'], ['7', 'set aside'], ['5', 'caller questions answered'], ['1', 'declined'], ['8', 'credits']]) await expect(stats.locator('div', { hasText: l })).toContainText(v)
  await page.getByRole('option', { name: 'Office location' }).click()
  await expect(page.getByText('Compass Office, 1004 King Street, Alexandria, VA 22314').first()).toBeVisible()
  await page.getByRole('option', { name: 'Commission rates' }).click()
  await expect(page.getByTestId('declined')).toBeVisible()
  await expect(page.getByText(/won't guess/)).toBeVisible()
  await page.getByLabel('Ask your own question').fill('Do you have a pool?')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByText(/Too few key terms/)).toBeVisible()
  await page.getByLabel('Ask your own question').fill('Do you do home staging?')
  await page.getByRole('button', { name: 'Ask' }).click()
  await expect(page.getByText(/Home Staging Services Designed To Sell/).first()).toBeVisible()
  await page.getByRole('link', { name: /Palantir careers/ }).click()
  await expect(page.getByRole('heading', { name: 'Palantir careers (Lever)' })).toBeVisible()
  await expect(page.getByText(/309 postings in 21 groups/)).toBeVisible()
})

test('outreach: editing invalidates approval, invented claims fail, blocked prospects stay blocked, nothing is sent', async ({ page }) => {
  await page.goto('/outreach?prospect=rezora.io')
  const mark = page.getByRole('button', { name: 'Mark for review' })
  await expect(mark).toBeEnabled()
  await page.getByRole('button', { name: 'Edit draft' }).click()
  await page.getByLabel('Message').fill('Hi, your team already approved switching to us.')
  await expect(page.getByText('Edited · needs revalidation')).toBeVisible()
  await expect(mark).toBeDisabled()
  await page.getByRole('button', { name: 'Done editing' }).click()
  await page.getByRole('button', { name: 'Revalidate' }).click()
  await expect(page.getByText(/Unsupported text/)).toBeVisible()
  await expect(mark).toBeDisabled()
  await page.getByRole('button', { name: 'Reset to generated' }).click()
  await expect(mark).toBeEnabled()
  await mark.click()
  await expect(page.getByText('Marked for review').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /send/i })).toHaveCount(0)
  await page.getByRole('button', { name: /Sisyphus Labs/ }).click()
  await expect(page.getByText('Outreach to Sisyphus Labs is blocked')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit draft' })).toHaveCount(0)
  const res = await page.request.post('/api/outreach/validate', { data: { key: snap.opportunities[0].key, channel: 'cold_email', body: 'hi' } })
  expect(res.status()).toBe(409)
})

test('proof pages: drafts are private, approval needs a name, revocation is final', async ({ page, request }) => {
  expect((await request.get(`/proof/${TOKEN}`)).status()).toBe(404)
  expect((await request.get(`/proof/${TOKEN}/data.json`)).status()).toBe(404)
  expect((await request.get(`/proof/${TOKEN}/data.csv`)).status()).toBe(404)
  expect((await request.get('/proof/not-a-token')).status()).toBe(404)

  await page.goto(`/preview/${TOKEN}`)
  await expect(page.getByText('Draft: not public')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Built for Rezora IO.' })).toBeVisible()
  await expect(page.getByText('Five real estate website pages turned into 49 source-linked knowledge sections.')).toBeVisible()
  await expect(page.getByTestId('illustrative-notice')).toBeVisible()
  await page.getByRole('option', { name: 'Fees' }).click()
  await expect(page.getByTestId('declined')).toBeVisible()
  await expect(page.getByLabel('Ask your own question')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Get a key at olostep.com/ })).toHaveAttribute('href', 'https://www.olostep.com')
  await expect(page.getByText('Prepared for').first()).toBeVisible()
  await expect(page.getByText('Illustrative example only.').first()).toBeVisible()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'CSV', exact: true }).click()])
  const csv = readFileSync((await dl.path())!, 'utf8')
  expect(csv).not.toMatch(/@thegoodhartgroup|703\.362/)

  expect((await request.post(`/api/proof/${TOKEN}/approve`, { data: { by: '', confirm: true } })).status()).toBe(400)
  expect((await request.post(`/api/proof/${TOKEN}/approve`, { data: { by: 'Test Operator' } })).status()).toBe(400)
  expect((await request.post(`/api/proof/${TOKEN}/approve`, { data: { by: 'Test Operator', confirm: true } })).status()).toBe(200)
  expect((await request.get(`/proof/${TOKEN}`)).status()).toBe(200)
  const json = await (await request.get(`/proof/${TOKEN}/data.json`)).json()
  expect(json.rows).toHaveLength(49)
  expect((await request.post(`/api/proof/${TOKEN}/revoke`)).status()).toBe(200)
  expect((await request.get(`/proof/${TOKEN}`)).status()).toBe(404)
  expect((await request.post(`/api/proof/${TOKEN}/approve`, { data: { by: 'Test Operator', confirm: true } })).status()).toBe(400)
})

test('live research refuses without credentials and never shows captured data as live', async ({ page, request }) => {
  const res = await request.post('/api/research', { data: { website: 'newco-example.com', confirmMaxCredits: 8 } })
  expect(res.status()).toBe(403)
  expect((await res.json()).mode).toBe('captured')
  expect((await request.get('/api/olostep/status')).status()).toBe(200)
  await page.goto('/overview')
  await page.getByLabel('Company website').first().fill('newco-example.com')
  await page.getByRole('button', { name: 'Research', exact: true }).click()
  await expect(page.getByText('Live research is off in this workspace')).toBeVisible()
  await expect(page.getByText(/Nothing was run and nothing was spent/)).toBeVisible()
  await expect(page.getByText('Actual spend')).toBeVisible()
  await expect(page.getByText('None yet')).toBeVisible()
  await page.getByLabel('Prospect website').fill('rezora.io')
  await page.getByRole('link', { name: /Open Rezora IO/ }).click()
  await expect(page).toHaveURL(/\/prospects\/rezora\.io/)
})

test('keyboard: command menu searches and navigates', async ({ page }) => {
  await page.goto('/overview')
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByPlaceholder(/Search prospects, signals/).fill('Luminary')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/prospects\/meetluminary\.ai/)
})

test('no secrets or personal contact details in rendered pages', async ({ request }) => {
  for (const path of ['/overview', '/prospects/rezora.io', '/proof-lab', '/outreach', `/preview/${TOKEN}`, '/settings', '/activity']) {
    const html = await (await request.get(path)).text()
    expect(html, path).not.toMatch(/olostep_[a-z0-9]{16,}|sk-[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9]{20,}/)
    expect(html, path).not.toMatch(/sue@thegoodhartgroup|allison@thegoodhartgroup/)
  }
})

test.describe('mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('no horizontal page overflow, and the menu opens', async ({ page }) => {
    for (const path of ['/overview', '/prospects', '/proof-lab', '/outreach', `/preview/${TOKEN}`]) {
      await page.goto(path)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, path).toBeLessThanOrEqual(1)
    }
    await page.goto('/overview')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Credits' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Credits' })).toBeVisible()
  })
})
