import type { Judge } from '../../../../contracts/error'
import { awemeJudge } from '../judge'

/** Successful list responses must include their list field; explicit empty lists remain valid. */
export const appAwemeListJudge: Judge = (raw, http) => {
  const verdict = awemeJudge(raw, http)
  if (!verdict.ok || !raw || typeof raw !== 'object') return verdict

  const body = raw as Record<string, unknown>
  if (body.status_code === 0 && !Array.isArray(body.aweme_list)) {
    return { ok: false, kind: 'parse', code: 'EMPTY_RESPONSE', retryable: false }
  }

  return verdict
}
