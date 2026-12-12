export type OlostepErrorClass =
  | 'invalid_credentials'
  | 'credits_exhausted'
  | 'rate_limited'
  | 'server_error'
  | 'timeout'
  | 'network'
  | 'bad_request'
  | 'not_found'
  | 'empty_response'
  | 'malformed_response'
  | 'unexpected_schema'
  | 'budget_refused'
  | 'halted'
  /** A chargeable request failed in a way where we cannot tell whether Olostep did the work. */
  | 'ambiguous_outcome'

export class OlostepError extends Error {
  readonly errorClass: OlostepErrorClass
  readonly status: number | null
  readonly retryable: boolean
  constructor(errorClass: OlostepErrorClass, message: string, status: number | null = null, retryable = false) {
    super(message)
    this.name = 'OlostepError'
    this.errorClass = errorClass
    this.status = status
    this.retryable = retryable
  }
}

/** Classify an HTTP status. Messages never include response bodies, which may echo request data. */
export function classifyStatus(status: number, code: string | null): OlostepError {
  if (status === 401 || status === 403) return new OlostepError('invalid_credentials', `Olostep rejected the API key (HTTP ${status})`, status)
  // Olostep documents 402 for both an invalid and an exhausted key.
  if (status === 402) return new OlostepError('credits_exhausted', 'Olostep returned 402: credits exhausted or key not allowed to spend', status)
  if (status === 429) return new OlostepError('rate_limited', 'Olostep rate limit reached (HTTP 429)', status, true)
  if (status === 504 && code === 'scrape_poll_timeout') return new OlostepError('timeout', 'Olostep scrape poll timed out (documented as safe to retry)', status, true)
  if (status === 404) return new OlostepError('not_found', 'Olostep resource not found (HTTP 404)', status)
  if (status >= 400 && status < 500) return new OlostepError('bad_request', `Olostep rejected the request (HTTP ${status}${code ? `, ${code}` : ''})`, status)
  return new OlostepError('server_error', `Olostep server error (HTTP ${status})`, status, true)
}
