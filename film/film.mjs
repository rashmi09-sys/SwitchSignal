// Records the SwitchSignal launch film: real browser scenes from the production build + original motion scenes.
// Frames come from Chrome's screencast (JPEG q90) with timestamps; scene marks align narration in post.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { inbox, reverse, reveal, olostep, closing, overlayCss } from './scenes.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:3200'
const OUT = new URL('./frames', import.meta.url).pathname
const snap = JSON.parse(readFileSync(new URL('../web/data/snapshot.json', import.meta.url).pathname, 'utf8'))
const TOKEN = Object.keys(snap.proofPages)[0]
const PAGES = ['/contact-us', '/faq-about-working-with-the-goodhart-group', '/faq-our-move-to-compass-real-estate', '/selling-your-home', '/buying-a-house-in-dc-alexandria']
const VO = JSON.parse(readFileSync(new URL('./vo.json', import.meta.url).pathname, 'utf8'))
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true })

const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--force-color-profile=srgb'] })
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, acceptDownloads: true })
await ctx.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('__cur')) return
    const c = document.createElement('div'); c.id = '__cur'
    c.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;width:30px;height:30px;pointer-events:none;transform:translate(-4px,-3px)'
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 9-7 1.5L8.5 20z" fill="#08162C" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    document.body.appendChild(c)
    const p = JSON.parse(sessionStorage.getItem('__cur') || '[960,540]'); c.style.left = p[0] + 'px'; c.style.top = p[1] + 'px'
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; sessionStorage.setItem('__cur', JSON.stringify([e.clientX, e.clientY])) }, true)
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div')
      r.style.cssText = `position:fixed;z-index:2147483646;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(24,155,255,.35);pointer-events:none;transition:transform .45s ease,opacity .45s ease`
      document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0' }); setTimeout(() => r.remove(), 500)
    }, true)
  })
})
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
const frames = []
let fi = 0
cdp.on('Page.screencastFrame', (f) => {
  const file = `${OUT}/f${String(fi++).padStart(6, '0')}.jpg`
  writeFileSync(file, Buffer.from(f.data, 'base64'))
  frames.push({ ts: f.metadata.timestamp, file })
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 })

const marks = []
let sceneEnd = 0
const now = () => Date.now() / 1000
const wait = (ms) => page.waitForTimeout(ms)
async function scene(id, minDur) {
  if (sceneEnd) { const left = sceneEnd - now(); if (left > 0) await wait(left * 1000) }
  const t = now(); marks.push({ id, t }); sceneEnd = t + Math.max(minDur, (VO[id] ?? 0) + 1.2)
}
let mx = 960, my = 540
async function moveTo(loc) {
  await loc.scrollIntoViewIfNeeded().catch(() => {})
  const bb = await loc.boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2
  for (let i = 1; i <= 24; i++) { const k = i / 24, e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; await page.mouse.move(mx + (x - mx) * e, my + (y - my) * e); await wait(15) }
  mx = x; my = y
}
async function click(loc, pause = 180) { await moveTo(loc); await wait(pause); await page.mouse.down(); await page.mouse.up() }
async function go(u) { await page.goto(BASE + u, { waitUntil: 'networkidle' }); await prep() }
async function prep() {
  await page.addStyleTag({ content: overlayCss + 'body{transition:transform .9s cubic-bezier(.45,0,.2,1)}' })
  await page.evaluate(() => { const r = document.createElement('div'); r.id = 'ssreplay'; r.textContent = 'Replaying saved Olostep results'; document.documentElement.appendChild(r); const o = document.createElement('div'); o.id = 'ssov'; document.documentElement.appendChild(o) })
}
async function zoom(loc, s = 1.35) {
  const bb = await loc.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2
  await page.evaluate(([cx, cy, s]) => { const h = document.body; h.style.transformOrigin = `${cx + scrollX}px ${cy + scrollY}px`; h.style.transform = `scale(${s})` }, [cx, cy, s])
}
const unzoom = () => page.evaluate(() => { document.body.style.transform = '' })
async function card(t, s = '', where = 'left:56px;top:120px', icons = '') {
  await page.evaluate(([t, s, where, icons]) => { const o = document.getElementById('ssov'); o.style.cssText = where; o.innerHTML = `<div class="card">${icons}<div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`; requestAnimationFrame(() => requestAnimationFrame(() => o.firstChild.classList.add('on'))) }, [t, s, where, icons])
}
const uncard = () => page.evaluate(() => { const c = document.querySelector('#ssov .card'); if (c) c.classList.remove('on') })
async function html(h) { await page.setContent(h, { waitUntil: 'load' }) }

// Warm the app so first navigation is instant
await page.goto(BASE + '/', { waitUntil: 'networkidle' })
await html('<html><body style="background:#08162C;margin:0"></body></html>'); await wait(400)
const t0 = now()

// 01 Problem
await scene('s01', 8.0); await html(inbox())
// 02 Reverse
await scene('s02', 6.0); await html(reverse())
// 03 Reveal
await scene('s03', 7.6); await html(reveal())

// 04 Discover
await scene('s04', 10.5)
await go('/')
await card('Find the right companies.', 'Saved directory of 172 YC companies · not a live web search', 'left:56px;top:110px')
const search = page.getByLabel('Search companies by name, website or service')
await click(search); await search.pressSequentially('voice AI', { delay: 70 })
await click(page.getByRole('button', { name: 'Discover', exact: true })); await wait(1300)
await click(page.getByRole('button', { name: 'Import' })); await wait(1300)
await page.keyboard.press('Escape'); await wait(200)
await go('/discover')
await card('Competitor signals', '161 reviewed · 15 worth researching · 0 qualified buyers', 'left:56px;top:110px')
await zoom(page.getByTestId('discover-funnel'), 1.22)

// 05 Research
await scene('s05', 10.5)
await go('/prospects')
await click(page.getByTestId('queue-rezora.io'))
await zoom(page.getByTestId('inspector'), 1.3); await wait(700)
const ICON = (p) => `<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="#A9D4FF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`
const flow = `<div style="display:flex;align-items:center;gap:18px;margin-bottom:14px;font-size:30px;color:#6f8db3">${ICON('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>')}→${ICON('<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4M8 16h.01M16 16h.01"/>')}→${ICON('<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>')}</div>`
await card('An AI receptionist needs accurate facts about the business it answers for.', 'Rezora IO builds AI calling agents for real estate businesses', 'left:56px;bottom:90px;width:720px', flow)

// 06 Olostep
await scene('s06', 10.5); await html(olostep(PAGES))

// 07 Build & verify
await scene('s07', 9.0)
await go('/proof-lab'); await wait(300)
const n49 = page.getByText('verified sections', { exact: true }).first()
await zoom(n49, 1.45); await wait(400)
await card('49 verified · 7 outdated excluded', 'SwitchSignal checks every section against its source page', 'right:60px;top:110px')

// 08 The proof moment
await scene('s08', 13.0)
await go('/prospects')
await click(page.getByRole('option', { name: 'Areas' }).first()); await wait(500)
await click(page.getByTestId('caller-answer').getByText('View evidence')); await wait(500)
await zoom(page.getByTestId('caller-answer'), 1.4)
await card('Five sourced answers.', 'Quoted from the website, with the original page', 'left:56px;top:110px')
await wait(3300)
await uncard(); await unzoom(); await wait(700)
await click(page.getByRole('option', { name: 'Fees' }).first()); await wait(500)
await zoom(page.getByTestId('caller-answer'), 1.5)
await card('One refusal.', 'The website never states a commission rate', 'left:56px;top:110px')

// 09 Three proof types
await scene('s09', 9.5)
await go('/proof-lab')
const chip = (re) => page.getByRole('link', { name: re }).first()
await card('Business knowledge', 'Full prospect proof · Rezora IO', 'right:60px;top:110px'); await wait(1600)
await click(chip(/Anthropic careers/)); await wait(500)
await card('Job listings', 'Recipe tested on a public Greenhouse board', 'right:60px;top:110px'); await wait(2000)
await click(chip(/Death Wish Coffee/)); await wait(500)
await card('Product prices', 'Recipe tested on a public online store', 'right:60px;top:110px')

// 10 Write the pitch
await scene('s10', 11.0)
await go('/')
await click(page.getByRole('navigation', { name: 'Shortcuts' }).getByRole('button', { name: 'Email' })); await wait(500)
await zoom(page.getByTestId('sky-card'), 1.12); await wait(1700); await unzoom(); await wait(500)
await click(page.getByRole('tab', { name: 'Best case / worst case' })); await wait(1000)
await click(page.getByRole('tab', { name: 'LinkedIn message' })); await wait(1000)
await click(page.getByRole('tab', { name: 'First follow-up' })); await wait(1000)
await go(`/preview/${TOKEN}`)
await card('Private proof page', 'A draft until a named person approves it', 'right:60px;top:110px')

// 11 Review
await scene('s11', 5.0)
await go('/outreach?prospect=rezora.io')
const LOCK = `<div style="margin-bottom:10px">${ICON('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>')}</div>`
await card('You review. Nothing sends automatically.', 'Every sentence is linked to its evidence', 'left:56px;bottom:90px', LOCK)

// 12 Closing
await scene('s12', 10.5); await html(closing('switchsignal.vercel.app'))
await scene('end', 0)

await cdp.send('Page.stopScreencast')
await b.close()
writeFileSync(new URL('./timeline.json', import.meta.url).pathname, JSON.stringify({ t0, marks, frames: frames.map((f) => ({ ts: f.ts, file: f.file })) }))
console.log('frames', frames.length, 'duration', (marks.at(-1).t - t0).toFixed(2), marks.map((m) => `${m.id}@${(m.t - t0).toFixed(1)}`).join(' '))
