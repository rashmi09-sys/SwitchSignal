// Acquisition analytics: sources are classified from UTM tags or the referring host only, tracked URLs
// lose everything a visitor could have typed, and the signup link is tagged as SwitchSignal traffic.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { classifySource, beforeSend } from '../../web/lib/analytics.ts'
import { signupUrl } from '../../web/lib/mode.ts'

test('analytics: traffic sources', () => {
  assert.equal(classifySource('?utm_source=linkedin', ''), 'linkedin')
  assert.equal(classifySource('', 'https://www.linkedin.com/feed/'), 'linkedin')
  assert.equal(classifySource('', 'https://t.co/abc'), 'x')
  assert.equal(classifySource('?utm_source=x', ''), 'x')
  assert.equal(classifySource('?utm_source=devweekends-whatsapp', ''), 'community')
  assert.equal(classifySource('', 'https://discord.com/channels/1'), 'community')
  assert.equal(classifySource('', ''), 'direct')
  assert.equal(classifySource('', 'https://switchsignal.vercel.app/outreach'), 'direct')
  assert.equal(classifySource('', 'https://www.google.com/'), 'search')
  assert.equal(classifySource('?utm_source=<script>', ''), 'script')
})

test('analytics: outside the production host nothing is sent', () => {
  assert.equal(beforeSend({ type: 'pageview', url: 'https://x.test/?q=secret' }), null)
})

test('analytics: signup link uses OLOSTEP_REFERRAL_URL only for olostep.com, else SwitchSignal UTM tags', () => {
  assert.match(signupUrl({} as NodeJS.ProcessEnv), /olostep\.com\/auth\?utm_source=switchsignal&utm_medium=referral/)
  assert.equal(signupUrl({ OLOSTEP_REFERRAL_URL: 'https://www.olostep.com/auth?ref=abc' } as NodeJS.ProcessEnv), 'https://www.olostep.com/auth?ref=abc')
  assert.match(signupUrl({ OLOSTEP_REFERRAL_URL: 'https://evil.example/olostep.com/' } as NodeJS.ProcessEnv), /utm_source=switchsignal/)
})

test('analytics: events never carry keys, websites, search text or IPs', () => {
  const src = readFileSync('web/components/shell/new-research.tsx', 'utf8')
  const calls = [...src.matchAll(/track(?:Once)?\('([^']+)'(?:, '[^']*')?(?:, (\{[^}]*\}))?\)/g)]
  assert.ok(calls.length >= 8)
  for (const m of calls) assert.doesNotMatch(m[2] ?? '', /apiKey|keyInput|website|domain|icp\b|query|seller|\bip\b/i, m[0])
})
