import { stepsToSigner, type SignFn } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import { AmagiHeaders, type RequestSpec } from '../../../contracts/request'
import { browserOf } from '../../../contracts/ua'
import { WEB_HEAD, WEB_WORKDETAIL_VERSION_OVERRIDE, webQuery } from './params'
import { douyinBogus } from './sign/steps'

/** Optional mobile-browser request shape on the Web detail URL; not a native App session. */
export type WorkDetailRequestMode = 'web' | 'web-mobile'

/** 旧音乐/合集已验证组合单独保留；作品详情和评论不再使用此 App-like query。 */
export const LEGACY_MOBILE_APP_QUERY = {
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
 * Pure builder for the unsigned-before-signing Web6383 request with explicit mobile UA.
 * complete keeps inherited headers/credentials out; the endpoint still signs this exact
 * request with the same UA. This helper does not mint cookies or register an endpoint.
 */
export const WEB_MOBILE_WORK_QUERY = WEB_HEAD

export const webMobileWorkDetailRequest = (awemeId: string, cookie?: string): RequestSpec => ({
  method: 'GET',
  url: `https://www.douyin.com/aweme/v1/web/aweme/detail/?${new URLSearchParams(Object.fromEntries(Object.entries(webQuery(browserOf(WEB_MOBILE_WORK_UA), { aweme_id: awemeId, request_source: '600', origin_type: 'video_page' }, { env: WEB_WORKDETAIL_VERSION_OVERRIDE })).map(([key, value]) => [key, String(value)])))}`,
  headers: {
    'User-Agent': WEB_MOBILE_WORK_UA,
    Referer: 'https://www.douyin.com/',
    ...(cookie ? { Cookie: cookie } : {})
  },
  complete: true,
  responseType: 'json'
})

const signDefaultWorkDetail = stepsToSigner(douyinBogus(184))

/** Mobile UA 和默认Web都使用现有Web签名链，签名UA严格取实际发送头。 */
export const workDetailSign: SignFn = (spec, ctx) =>
  signDefaultWorkDetail(spec, { ...ctx, userAgent: new AmagiHeaders(spec.headers).get('user-agent') ?? ctx.userAgent })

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
