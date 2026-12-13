// Outbound Olostep links: official destinations only, SwitchSignal UTM tags with the placement, and the
// referral URL used unchanged for signup only when it is an olostep.com link.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { olostepUrl, isDestination, isPlacement, PLACEMENTS } from '../../web/lib/olostep-links.ts'

test('olostep links: destinations carry UTM tags naming the placement', () => {
  const u = new URL(olostepUrl('dashboard', 'api-key'))
  assert.equal(u.origin + u.pathname, 'https://www.olostep.com/dashboard/')
  assert.equal(u.searchParams.get('utm_source'), 'switchsignal')
  assert.equal(u.searchParams.get('utm_medium'), 'referral')
  assert.equal(u.searchParams.get('utm_content'), 'api-key')
  assert.match(olostepUrl('docs', 'home-footer-docs'), /^https:\/\/docs\.olostep\.com\/\?/)
  assert.match(olostepUrl('signup', 'proof-lab'), /^https:\/\/www\.olostep\.com\/auth\/\?.*utm_content=proof-lab/)
})

test('olostep links: referral URL only for signup and only on olostep.com', () => {
  assert.equal(olostepUrl('signup', 'new-research-signup', 'https://www.olostep.com/auth?ref=abc'), 'https://www.olostep.com/auth?ref=abc')
  assert.match(olostepUrl('website', 'home-powered-by', 'https://www.olostep.com/auth?ref=abc'), /^https:\/\/www\.olostep\.com\/\?utm/)
  assert.match(olostepUrl('signup', 'credit-limit', 'https://evil.example/?olostep.com/'), /^https:\/\/www\.olostep\.com\/auth\//)
})

test('olostep links: only known destinations and placements; every placement is used in the app', () => {
  assert.ok(isDestination('signup') && !isDestination('https://evil.example') && !isDestination(null))
  assert.ok(isPlacement('proof-lab') && !isPlacement('<x>'))
  const files = ['web/components/shell/new-research.tsx', 'web/components/sky/sky-home.tsx', 'web/app/(console)/proof-lab/page.tsx', 'web/components/domain/proof-document.tsx', 'web/app/(console)/prospects/page.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n')
  for (const p of PLACEMENTS) assert.ok(files.includes(`from="${p}"`), p)
})
