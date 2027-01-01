import zod from 'zod'

import type { EndpointCtx } from '../../contracts/endpoint'
import type { Judge } from '../../contracts/error'
import { EndpointError, errorMessageFor } from '../../contracts/error'
import type { RequestSpec } from '../../contracts/request'
import { isRedactedTransportError } from '../../transport/client'
import { parseJsonBigintSafe } from '../../transport/safeJson'
import { kuaishouH5Headers } from './config'
import { kuaishouJudge } from './judge'

/** Current official H5 source: index-C5pQON-_.js (2026-12-07). Values stay in this call only. */
const SHARE_FIELDS = ['fid', 'efid', 'shareToken', 'shareObjectId', 'shareMethod', 'shareId', 'shareResourceType', 'kpn', 'subBiz'] as const
export const KUAISHOU_PHOTO_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export interface KuaishouWebWorkOptions {
  photoId: string
  shareUrl?: string
  guestFallback?: boolean
}

const recordOf = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined

const exactId = (value: unknown): string | undefined => {
  if (typeof value === 'string' && KUAISHOU_PHOTO_ID_PATTERN.test(value)) return value
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value)
  return undefined
}

const sharePhotoId = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return exactId(recordOf(value)?.photoId)
  if (value.trimStart().startsWith('{')) {
    try {
      return exactId(recordOf(parseJsonBigintSafe(value))?.photoId)
    } catch {
      return undefined
    }
  }
  const query = new URLSearchParams(value.startsWith('?') ? value.slice(1) : value)
  return query.getAll('photoId').length === 1 ? exactId(query.get('photoId')) : undefined
}

/** Only the work itself may establish identity, never music/related/user IDs. */
const matchesPhoto = (raw: unknown, photoId: string): boolean => {
  const photo = recordOf(recordOf(raw)?.photo)
  return photo !== undefined && (exactId(photo.photoId) === photoId || sharePhotoId(photo.share_info) === photoId)
}

const identityFailure = (): never => {
  throw new EndpointError({ kind: 'parse', code: 'DECODE_FAILED', message: '快手作品详情为空或 photoId 不匹配' })
}

/** Validate syntax here; a different pathname ID needs an exact same-work mapping from the response. */
const parseExpandedShare = (value: string): URL | undefined => {
  if (
    value.length > 8192 ||
    !/^https:\/\/(?:c\.kuaishou\.com|[a-z0-9-]+\.m\.chenzhongtech\.com)\/fw\/photo\/[A-Za-z0-9_-]{1,128}(?:\?[^#]*)?$/.test(value)
  )
    return undefined
  // Reject control characters intentionally: URL parsers may otherwise normalize unsafe input.
  // oxlint-disable-next-line no-control-regex
  if (/[\s\\\x00-\x1f\x7f]/.test(value) || /%(?![A-Fa-f0-9]{2})/.test(value)) return undefined
  const url = new URL(value)
  const keys = [...url.searchParams.keys()]
  if (new Set(keys).size !== keys.length) return undefined
  for (const [key, entry] of url.searchParams) {
    // oxlint-disable-next-line no-control-regex -- Reject decoded controls and invalid UTF-8.
    if (/[\x00-\x1f\x7f\ufffd]/.test(key + entry)) return undefined
  }
  const kpn = url.searchParams.get('kpn')
  if (kpn !== null && !/^[A-Z][A-Z0-9_]{0,31}$/.test(kpn)) return undefined
  const id = url.pathname.slice('/fw/photo/'.length)
  const queryId = url.searchParams.get('photoId')
  if (queryId !== null && queryId !== id) return undefined
  return url
}

export const kuaishouGuestFallbackSchema = zod.preprocess(
  (value) => (value === 'true' ? true : value === 'false' ? false : value),
  zod.boolean()
)

export const kuaishouPhotoIdSchema = zod
  .string({ error: 'photoId must be a string' })
  .min(1, { error: 'photoId cannot be empty' })
  .regex(KUAISHOU_PHOTO_ID_PATTERN, { error: 'photoId 必须是有效作品 ID 字符串' })
export const kuaishouShareUrlSchema = zod
  .string()
  .refine((value) => SHORT_SHARE_PATTERN.test(value) || parseExpandedShare(value) !== undefined, {
    error: 'shareUrl 必须是无凭证且参数唯一的官方作品分享 URL'
  })

const hasCaptchaConfig = (value: unknown): boolean => {
  if (typeof value === 'string') {
    if (!value.trim()) return false
    try {
      return hasCaptchaConfig(parseJsonBigintSafe(value))
    } catch {
      return true
    }
  }
  if (value === true) return true
  if (Array.isArray(value)) return value.length > 0
  const config = recordOf(value)
  return config !== undefined && Object.keys(config).length > 0
}

/** Only enhanced calls use this extra guard; the legacy platform judge is unchanged. */
export const webWorkJudge: Judge = (raw, http) => {
  const verdict = kuaishouJudge(raw, http)
  if (!verdict.ok || !http.redactErrors) return verdict
  if (hasCaptchaConfig(recordOf(raw)?.captchaConfig)) return { ok: false, kind: 'risk', code: 'CAPTCHA_REQUIRED', retryable: false }
  return verdict
}

const mappedShare = (share: URL, photoId: string, raw: unknown): boolean => {
  const id = share.pathname.slice('/fw/photo/'.length)
  if (id === photoId) return true
  const photo = recordOf(recordOf(raw)?.photo)
  if (!photo) return false
  const own = exactId(photo.photoId)
  const shared = sharePhotoId(photo.share_info)
  return (own === photoId && shared === id) || (own === id && shared === photoId)
}

const expandedShare = (value: string, photoId: string, raw: unknown): URL | undefined => {
  const share = parseExpandedShare(value)
  return share && mappedShare(share, photoId, raw) ? share : undefined
}

const guestSpec = (share: URL): RequestSpec => {
  const photoId = share.pathname.slice('/fw/photo/'.length)
  const body: Record<string, unknown> = { photoId, isLongVideo: false }
  for (const key of SHARE_FIELDS) {
    if (share.searchParams.has(key)) body[key] = share.searchParams.get(key)!
  }
  if (share.searchParams.has('cc')) body.shareChannel = share.searchParams.get('cc')!
  // NEBULA is the observed source product; an absent product is not an invented device/account value.
  const kpn = typeof body.kpn === 'string' ? body.kpn : 'NEBULA'
  body.kpn = kpn
  return {
    complete: true,
    noRetry: true,
    redactErrors: true,
    method: 'POST',
    url: `${share.origin}/rest/wd/ugH5App/photo/simple/info?kpn=${encodeURIComponent(kpn)}`,
    headers: kuaishouH5Headers(`${share.origin}${share.pathname}`),
    responseType: 'json',
    body: JSON.stringify(body)
  }
}

const SHORT_SHARE_PATTERN = /^https:\/\/v\.kuaishou\.com\/[A-Za-z0-9_-]{1,128}$/

const resolveShare = async (value: string, photoId: string, raw: unknown, ctx: EndpointCtx): Promise<URL | undefined> => {
  if (!SHORT_SHARE_PATTERN.test(value)) return expandedShare(value, photoId, raw)
  const response = await ctx.send(
    {
      complete: true,
      noRetry: true,
      redactErrors: true,
      method: 'GET',
      headersOnly: true,
      url: value,
      headers: kuaishouH5Headers('https://c.kuaishou.com/'),
      responseType: 'stream'
    },
    'prepare'
  )
  // Never buffer, parse or execute a share page; only the 302 Location establishes context.
  const body = response.body as { destroy?: () => void; cancel?: () => Promise<void> } | null
  if (typeof body?.destroy === 'function') body.destroy()
  else if (typeof body?.cancel === 'function') await body.cancel()
  const location = response.headers.get('location')
  return response.status === 302 && location ? expandedShare(location, photoId, raw) : undefined
}

/** Per-call send wrapper, installed by this endpoint only; generic runtime stays platform-neutral. */
export const prepareWebWork = async (ctx: EndpointCtx): Promise<Partial<EndpointCtx>> => ({
  send: async (spec, reason, requestConfig) => {
    const options = spec.extra?.kuaishouWebWork as KuaishouWebWorkOptions
    const strict = options.guestFallback !== false && (options.shareUrl !== undefined || options.guestFallback === true)
    if (!strict) return ctx.send(spec, reason, requestConfig)
    try {
      const firstSpec: RequestSpec = {
        ...spec,
        complete: true,
        noRetry: true,
        redactErrors: true,
        headers: kuaishouH5Headers(`https://c.kuaishou.com/fw/photo/${options.photoId}`),
        body: typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body)
      }
      const first = await ctx.send(firstSpec, reason, requestConfig)
      const raw = recordOf(first.body)
      if (first.status < 200 || first.status >= 300 || !webWorkJudge(first.body, first).ok) return first
      if (!raw || (raw.result !== 1 && raw.result !== '1')) return identityFailure()
      if (matchesPhoto(raw, options.photoId)) return first
      if (!options.shareUrl) return identityFailure()
      const share = await resolveShare(options.shareUrl, options.photoId, raw, ctx)
      if (!share) return identityFailure()
      const guest = await ctx.send(guestSpec(share), 'prepare', requestConfig)
      const guestRaw = recordOf(guest.body)
      if (
        guest.status >= 200 &&
        guest.status < 300 &&
        webWorkJudge(guest.body, guest).ok &&
        (!guestRaw || (guestRaw.result !== 1 && guestRaw.result !== '1') || !matchesPhoto(guestRaw, options.photoId))
      )
        return identityFailure()
      return guest
    } catch (cause) {
      // Only a transport-created safe error may keep its network/timeout classification.
      if (isRedactedTransportError(cause)) throw cause
      throw new EndpointError({ kind: 'parse', code: 'DECODE_FAILED', message: errorMessageFor('DECODE_FAILED') })
    }
  }
})
