import { stepsToSigner, type SignFn } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import type { RawResponse, RequestSpec } from '../../../contracts/request'
import { douyinJudge } from '../shared/judge'
import { douyinBogus } from './sign/steps'
import { LEGACY_MOBILE_APP_QUERY, WEB_MOBILE_WORK_UA } from './workDetailMode'

/** Ordinary mix, not a native App session or a short-drama series endpoint. */
export const mobileMixRequest = (params: { mix_id: string; number?: number; cursor?: number }, cookie: string): RequestSpec => ({
  method: 'GET',
  url: `https://www.douyin.com/aweme/v1/web/mix/aweme/?${new URLSearchParams({ ...LEGACY_MOBILE_APP_QUERY, mix_id: params.mix_id, count: String(params.number ?? 20), cursor: String(params.cursor ?? 0) })}`,
  headers: { 'User-Agent': WEB_MOBILE_WORK_UA, Cookie: cookie, Referer: 'https://www.douyin.com/' },
  complete: true,
  noRetry: true,
  responseType: 'json'
})
const isMobileMix = (url: URL): boolean =>
  url.origin === 'https://www.douyin.com' &&
  url.pathname === '/aweme/v1/web/mix/aweme/' &&
  url.searchParams.get('aid') === '1128' &&
  url.searchParams.get('device_platform') === 'android'
const signWebMix = stepsToSigner(douyinBogus(184))
export const mixSign: SignFn = (spec, ctx) =>
  signWebMix(spec, spec.complete === true && isMobileMix(new URL(spec.url)) ? { ...ctx, userAgent: WEB_MOBILE_WORK_UA } : ctx)

/** Validate before pagination, but never replace an explicit risk/header/HTTP failure. */
export const decodeMixPage = (raw: unknown, response: RawResponse): unknown => {
  const url = new URL(response.url)
  if (
    !isMobileMix(url) ||
    response.status < 200 ||
    response.status >= 300 ||
    !douyinJudge(raw, { status: response.status, headers: response.headers }).ok
  )
    return raw
  const page = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  if (!page || page.status_code !== 0)
    throw new EndpointError({ kind: 'unknown', code: 'PLATFORM_ERROR', message: '移动视频合集未返回明确的 status_code: 0' })
  if (!Array.isArray(page.aweme_list))
    throw new EndpointError({ kind: 'parse', code: 'EMPTY_RESPONSE', message: '移动视频合集缺少 aweme_list 数组' })
  const requested = url.searchParams.get('mix_id')
  for (const value of page.aweme_list) {
    const work = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
    const mix =
      work?.mix_info && typeof work.mix_info === 'object' && !Array.isArray(work.mix_info)
        ? (work.mix_info as Record<string, unknown>)
        : null
    if (!work || typeof work.aweme_id !== 'string' || !work.aweme_id || !mix || mix.mix_id !== requested)
      throw new EndpointError({ kind: 'not_found', code: 'NOT_FOUND', message: '移动视频合集页包含缺少身份或不匹配 mix_id 的作品' })
  }
  return raw
}
