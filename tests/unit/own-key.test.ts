// "Connect your own Olostep API key": the key is sealed in an encrypted, expiring, HttpOnly cookie and
// never appears in plaintext; tampering, expiry and a different server secret all read as "not connected".
import test from 'node:test'
import assert from 'node:assert/strict'
import { keyLabel, ownKeyAvailable, plausibleKey, seal, setCookie, clearCookie, unseal, allow, begin, end } from '../../web/lib/own-key.ts'
import { modeInfo } from '../../web/lib/mode.ts'

const env = { SWITCHSIGNAL_SESSION_SECRET: 'a-server-secret-of-enough-length' } as NodeJS.ProcessEnv
const KEY = 'olostep_test_key_0123456789abcdef'

test('own key: sealed value round-trips and never contains the key', () => {
  const t = seal(KEY, 1000, env)
  assert.ok(!t.includes(KEY) && !Buffer.from(t, 'base64url').toString('latin1').includes(KEY))
  assert.equal(unseal(t, 2000, env), KEY)
  assert.notEqual(seal(KEY, 1000, env), t, 'a fresh IV every time')
  assert.ok(!keyLabel(KEY).includes(KEY.slice(0, 8)))
})

test('own key: expired, tampered, foreign or missing cookies read as not connected', () => {
  const t = seal(KEY, 0, env)
  assert.equal(unseal(t, 2 * 60 * 60 * 1000 + 1, env), null)
  const raw = Buffer.from(seal(KEY, 1000, env), 'base64url'); raw[raw.length - 1]! ^= 1
  assert.equal(unseal(raw.toString('base64url'), 2000, env), null)
  assert.equal(unseal(seal(KEY, 1000, env), 2000, { SWITCHSIGNAL_SESSION_SECRET: 'another-server-secret-xxxxxxx' } as NodeJS.ProcessEnv), null)
  assert.equal(unseal(undefined, 0, env), null)
  assert.equal(unseal('garbage', 0, env), null)
})

test('own key: cookie is HttpOnly, SameSite=Strict, API-only; disconnect clears it', () => {
  const c = setCookie('abc')
  assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Strict/); assert.match(c, /Path=\/api/)
  assert.doesNotMatch(c, /Max-Age|Expires/, 'a session cookie')
  assert.match(clearCookie(), /Max-Age=0/)
})

test('own key: format check, availability, limits and one run at a time', () => {
  assert.ok(plausibleKey(KEY)); assert.ok(!plausibleKey('short')); assert.ok(!plausibleKey('has space in it 0123456789'))
  assert.equal(ownKeyAvailable({} as NodeJS.ProcessEnv), false)
  assert.equal(ownKeyAvailable(env), true)
  assert.equal(modeInfo(env).ownKey, true)
  assert.equal(modeInfo(env).mode, 'captured', 'a personal key option does not switch the shared key on')
  for (let i = 0; i < 3; i++) assert.ok(allow('t', 3, 1000, 10))
  assert.ok(!allow('t', 3, 1000, 10)); assert.ok(allow('t', 3, 1000, 2000))
  assert.ok(begin('x')); assert.ok(!begin('x')); end('x'); assert.ok(begin('x')); end('x')
})
