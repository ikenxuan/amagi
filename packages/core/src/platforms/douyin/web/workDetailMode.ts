import { stepsToSigner, type SignFn } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import type { RequestSpec } from '../../../contracts/request'
import { douyinBogus } from './sign/steps'

/** Optional mobile-browser request shape on the Web detail URL; not a native App session. */
export type WorkDetailRequestMode = 'web' | 'web-mobile'

/** Complete combination verified on 2026-12-06; changing only UA/aid is insufficient. */
export const WEB_MOBILE_WORK_QUERY = {
  aid: '1128',
  app_name: 'aweme',
  version_code: '400700',
  version_name: '40.7.0',
  update_version_code: '40709900',
  device_platform: 'android',
  os: 'android',
  os_version: '13',
  channel: 'googleplay',
  device_type: 'SM-G998B',
  device_brand: 'samsung',
  language: 'zh',
  region: 'CN'
} as const

export const WEB_MOBILE_WORK_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'

/**
 * Pure builder for the verified unsigned request, with optional explicit Web cookie.
 * complete keeps desktop defaults/device identity out. The endpoint must also skip
 * its Web sign steps in this mode; complete alone does not disable signing.
 * This helper does not register an endpoint or change existing default requests.
 */
export const webMobileWorkDetailRequest = (awemeId: string, cookie?: string): RequestSpec => ({
  method: 'GET',
  url: `https://www.douyin.com/aweme/v1/web/aweme/detail/?${new URLSearchParams({ aweme_id: awemeId, ...WEB_MOBILE_WORK_QUERY })}`,
  headers: {
    'User-Agent': WEB_MOBILE_WORK_UA,
    Origin: 'https://open.douyin.com',
    Referer: 'https://open.douyin.com/',
    ...(cookie ? { Cookie: cookie } : {})
  },
  complete: true,
  responseType: 'json'
})

const signDefaultWorkDetail = stepsToSigner(douyinBogus(184))

/** Mobile complete detail is the verified unsigned combination; defaults keep the old signer. */
export const workDetailSign: SignFn = (spec, ctx) => {
  const url = new URL(spec.url)
  const mobile =
    spec.complete === true &&
    url.origin === 'https://www.douyin.com' &&
    url.pathname === '/aweme/v1/web/aweme/detail/' &&
    url.searchParams.get('aid') === '1128' &&
    url.searchParams.get('device_platform') === 'android'
  return mobile ? spec : signDefaultWorkDetail(spec, ctx)
}

/** Only the opt-in mode requires a matched detail; the default response semantics stay unchanged. */
export const normalizeWorkDetail = <T>(decoded: unknown, params: { aweme_id: string; request_mode?: WorkDetailRequestMode }): T => {
  if (params.request_mode === 'web-mobile') {
    const detail = (decoded as { aweme_detail?: { aweme_id?: unknown } } | null)?.aweme_detail
    if (!detail || detail.aweme_id !== params.aweme_id) {
      throw new EndpointError({
        kind: 'not_found',
        code: 'NOT_FOUND',
        message: '移动 Web 详情未返回匹配作品；HTTP 200/status_code 0 不等于详情可用'
      })
    }
  }
  return decoded as T
}
