import { parseCookie } from '../../../contracts/cookie'
import type { EndpointCtx } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import type { RequestSpec } from '../../../contracts/request'
import { DOUYIN_WEB_APP_QUERY, DOUYIN_WEB_APP_UA } from '../web-app-identity'

/** Web-App 详情使用 App 详情地址、App UA 与网页身份；不是普通 www 网页详情。 */
export const WEB_COOKIE_WORK_QUERY = DOUYIN_WEB_APP_QUERY
/** 仅作品App详情修正UA版本；update_version_code仍留query，评论与显式网页媒体旧合同不改。 */
export const WEB_COOKIE_WORK_UA = `com.ss.android.ugc.aweme/${WEB_COOKIE_WORK_QUERY.version_code} (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)`

/** Validate locally without guessing required Cookie names, decoding or minting credentials. */
const requireWebCookie = (raw: string): string => {
  const cookie = raw.trim()
  if (!cookie) {
    throw new EndpointError({
      kind: 'validation',
      code: 'PARAM_INVALID',
      message: 'Web Cookie App 详情需要非空 Cookie，请设置 douyin.web.cookie 或本次请求头 Cookie'
    })
  }
  if (/[\r\n]/.test(cookie) || /^cookie\s*:/i.test(cookie) || !Object.values(parseCookie(cookie)).some(Boolean)) {
    throw new EndpointError({
      kind: 'validation',
      code: 'PARAM_INVALID',
      message: 'Web Cookie 格式不正确，请提供不带 Cookie: 前缀的 Cookie 请求头值'
    })
  }
  return cookie
}

/** The guest Web context supplies the caller's Cookie; no App session or signer is used. */
export const prepareWebCookieWork = async (ctx: EndpointCtx): Promise<Partial<EndpointCtx>> => ({
  cookie: requireWebCookie(ctx.cookie),
  userAgent: WEB_COOKIE_WORK_UA
})

/** 请求开始前选择来源；不在失败后切换地址重试，也不合并两种响应。 */
export type WebAppDetailSource = 'web' | 'app'

/** 显式选择已记录的历史 WebCK 合同，不因失败自动换版本。 */
export type WebAppDetailProfile = 'default' | 'story38'

const STORY38_QUERY = {
  aid: '1128',
  app_name: 'aweme',
  version_code: '380700',
  version_name: '38.7.0',
  device_platform: 'android',
  os: 'android',
  os_version: '13',
  channel: 'googleplay',
  device_type: 'SM-G998B',
  device_brand: 'samsung',
  language: 'zh',
  region: 'CN'
} as const
const STORY38_UA = 'com.ss.android.ugc.aweme/380700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014)'

/** 默认真实 Web-App；story38 从起点使用历史登录 WebCK 合同，绝非失败回退。 */
export const webCookieWorkRequest = (
  awemeId: string,
  cookie: string,
  source: WebAppDetailSource = 'app',
  profile: WebAppDetailProfile = 'default'
): RequestSpec => {
  if (profile === 'story38') {
    if (source !== 'app') {
      throw new EndpointError({ kind: 'validation', code: 'PARAM_INVALID', message: '历史 WebCK 日常合同只允许 App 详情来源' })
    }
    return {
      method: 'GET',
      url: `https://aweme.snssdk.com/aweme/v1/aweme/detail/?${new URLSearchParams({ aweme_id: awemeId, ...STORY38_QUERY })}`,
      headers: { 'User-Agent': STORY38_UA, Cookie: requireWebCookie(cookie) },
      complete: true,
      noRetry: true,
      responseType: 'json'
    }
  }
  return {
    method: 'GET',
    url: `${source === 'app' ? 'https://aweme.snssdk.com/aweme/v1/aweme/detail/' : 'https://www.douyin.com/aweme/v1/web/aweme/detail/'}?${new URLSearchParams({ aweme_id: awemeId, ...WEB_COOKIE_WORK_QUERY })}`,
    headers: {
      'User-Agent': source === 'app' ? WEB_COOKIE_WORK_UA : DOUYIN_WEB_APP_UA,
      Cookie: requireWebCookie(cookie),
      Referer: 'https://www.douyin.com/',
      Accept: 'application/json, text/plain, */*'
    },
    complete: true,
    noRetry: true,
    responseType: 'json'
  }
}
