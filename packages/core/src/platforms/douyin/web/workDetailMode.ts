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

/** 显式移动浏览器预设，不冒充本机测得的硬件或真实 App 设备身份。尺寸为 CSS 像素。 */
export const WEB_MOBILE_WORK_ENV = {
  ...WEB_WORKDETAIL_VERSION_OVERRIDE,
  browser_platform: 'Linux armv8l',
  os_name: 'Android',
  os_version: '13',
  platform: 'Android',
  screen_width: '360',
  screen_height: '800',
  cpu_core_num: '8',
  device_memory: '8'
} as const

/** 仅移动详情覆盖环境；不改变其他端点或默认桌面 Web query 的字节。 */
const mobileWorkQuery = (awemeId: string): Record<string, unknown> => {
  const params = webQuery(
    browserOf(WEB_MOBILE_WORK_UA),
    { aweme_id: awemeId, request_source: '600', origin_type: 'video_page' },
    { env: WEB_MOBILE_WORK_ENV }
  )
  delete params.pc_client_type
  delete params.pc_libra_divert
  return params
}

export const webMobileWorkDetailRequest = (awemeId: string, cookie?: string): RequestSpec => ({
  method: 'GET',
  url: `https://www.douyin.com/aweme/v1/web/aweme/detail/?${new URLSearchParams(Object.fromEntries(Object.entries(mobileWorkQuery(awemeId)).map(([key, value]) => [key, String(value)])))}`,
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
