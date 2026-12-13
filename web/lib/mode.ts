// Server-only. Decides the data mode from the environment. Never returns secrets, only whether they are set.

import { ownKeyAvailable } from './own-key.ts'

export type DataMode = 'captured' | 'live'

export interface ModeInfo {
  mode: DataMode
  /** Why live research is or is not available, in plain words. */
  reason: string
  olostepKeyConfigured: boolean
  operatorTokenConfigured: boolean
  liveRequested: boolean
  consolePasswordConfigured: boolean
  budget: { maxPerRun: number; maxPerProspect: number; hardCap: number }
  /** Public evaluation mode: live runs without an operator token, paid from a shared, persistent 300-credit budget. */
  evaluation: boolean
  /** Visitors may connect their own Olostep key (a session-cookie secret is available). */
  ownKey: boolean
  /** Where the "Get 500 free Olostep credits" button points. */
  signupUrl: string
}

/** Live research never spends more than this per request, whatever the environment says. */
export const LIVE_HARD_CAP = 10

export function modeInfo(env: NodeJS.ProcessEnv = process.env): ModeInfo {
  const olostepKeyConfigured = !!env.OLOSTEP_API_KEY?.trim()
  const operatorTokenConfigured = (env.SWITCHSIGNAL_OPERATOR_TOKEN?.trim().length ?? 0) >= 24
  const liveRequested = env.SWITCHSIGNAL_MODE === 'live'
  const num = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)
  const budget = {
    maxPerRun: Math.min(num(env.SWITCHSIGNAL_MAX_CREDITS_PER_RUN, 8), LIVE_HARD_CAP),
    maxPerProspect: Math.min(num(env.SWITCHSIGNAL_MAX_CREDITS_PER_PROSPECT, 8), LIVE_HARD_CAP),
    hardCap: LIVE_HARD_CAP,
  }
  const evaluation = env.SWITCHSIGNAL_EVAL === 'on' && olostepKeyConfigured && !!env.BLOB_READ_WRITE_TOKEN?.trim()
  const missing = [!liveRequested && 'SWITCHSIGNAL_MODE=live', !olostepKeyConfigured && 'OLOSTEP_API_KEY', !operatorTokenConfigured && 'SWITCHSIGNAL_OPERATOR_TOKEN (24+ characters)'].filter(Boolean)
  const live = evaluation || missing.length === 0
  return {
    mode: live ? 'live' : 'captured',
    reason: evaluation ? 'Live evaluation is on: real Olostep runs from a shared hackathon budget, one at a time, up to 10 credits each.' : live ? 'Live research is enabled. Each run needs the operator token and an explicit spending confirmation.' : `Live research is off. Missing: ${missing.join(', ')}.`,
    olostepKeyConfigured,
    operatorTokenConfigured,
    liveRequested,
    consolePasswordConfigured: !!env.SWITCHSIGNAL_CONSOLE_PASSWORD?.trim(),
    budget,
    evaluation,
    ownKey: ownKeyAvailable(env),
    signupUrl: signupUrl(env),
  }
}

/** OLOSTEP_REFERRAL_URL when Olostep issues an attributed link; until then the signup page tagged as SwitchSignal traffic. */
export function signupUrl(env: NodeJS.ProcessEnv = process.env): string {
  const u = env.OLOSTEP_REFERRAL_URL?.trim()
  if (u && /^https:\/\/([a-z0-9-]+\.)*olostep\.com\//i.test(u)) return u
  return 'https://www.olostep.com/auth?utm_source=switchsignal&utm_medium=referral&utm_campaign=agents_at_work'
}
