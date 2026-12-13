// Proof-page sharing persistence (Phase 4, section 18). The file backend round-trips; any other backend
// fails closed: nothing reads as approved and writes are refused. No network, no credentials.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FileSharingStore, UnavailableSharingStore, sharingStore } from '../../web/lib/sharing-store.ts'

const approved = { status: 'approved' as const, approvedBy: 'Rashmi', approvedAt: '2026-12-13T02:00:00.000Z', revokedAt: null }

test('sharing store: file backend is the default and round-trips approval state', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-share-'))
  const s = sharingStore({ SWITCHSIGNAL_WEB_DATA_DIR: dir } as NodeJS.ProcessEnv)
  assert.equal(s.backend, 'file')
  assert.equal(s.writable, true)
  assert.deepEqual(s.readAll(), {})
  s.put('tok', approved)
  assert.deepEqual(new FileSharingStore(dir).readAll(), { tok: approved })
})

test('sharing store: an unreadable file means nothing is approved', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-share-bad-'))
  writeFileSync(join(dir, 'proof-state.json'), '{corrupt')
  assert.deepEqual(new FileSharingStore(dir).readAll(), {})
})

test('sharing store: an unimplemented backend fails closed', () => {
  const s = sharingStore({ SWITCHSIGNAL_STORE: 'supabase' } as NodeJS.ProcessEnv)
  assert.ok(s instanceof UnavailableSharingStore)
  assert.equal(s.writable, false)
  assert.deepEqual(s.readAll(), {}, 'no page reads as approved, so none is public')
  assert.throws(() => s.put('tok', approved), /not implemented/)
})
