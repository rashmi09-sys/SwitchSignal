import { chromium } from 'playwright'
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs'
const DIR = new URL('.', import.meta.url).pathname.replace(/\/$/, ''), OUT = DIR + '/frames'
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT)
const caps = readFileSync(DIR + '/caps.json', 'utf8')
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--allow-file-access-from-files', '--force-color-profile=srgb'] })
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
await p.addInitScript(`window.CAPS = ${caps}; window.__hold = true`)
const cdp = await p.context().newCDPSession(p)
const frames = []; let i = 0
cdp.on('Page.screencastFrame', (f) => { const file = `${OUT}/f${String(i++).padStart(6, '0')}.jpg`; writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push({ file, ts: Date.now() / 1000 }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
// preload images by loading once, then reload for the real take
await p.goto('file://' + DIR + '/film.html', { waitUntil: 'load' }); await p.waitForTimeout(800)
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 })
const t0 = Date.now() / 1000
await p.reload({ waitUntil: 'load' })
await p.waitForFunction(() => window.__done === true, null, { timeout: 120000, polling: 200 })
const tw = await p.evaluate(() => window.__t0wall / 1000)
await cdp.send('Page.stopScreencast'); await b.close()
writeFileSync(DIR + '/timeline.json', JSON.stringify({ frames, t0: tw }))
console.log('frames', frames.length)
