import { parseCookie } from '../../../contracts/cookie'
import type { EndpointCtx } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import type { RequestSpec } from '../../../contracts/request'
import { DOUYIN_WEB_APP_QUERY, DOUYIN_WEB_APP_UA } from '../web-app-identity'

/** Web Cookie + App detail combination, not the www.douyin.com Web API. */
export const WEB_COOKIE_WORK_QUERY = DOUYIN_WEB_APP_QUERY
export const WEB_COOKIE_WORK_UA = DOUYIN_WEB_APP_UA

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

/** Complete preserves this exact unsigned combination and explicitly carries the supplied Cookie. */
export const webCookieWorkRequest = (awemeId: string, cookie: string): RequestSpec => ({
  method: 'GET',
  url: `https://aweme.snssdk.com/aweme/v1/aweme/detail/?${new URLSearchParams({ aweme_id: awemeId, ...WEB_COOKIE_WORK_QUERY })}`,
  headers: { 'User-Agent': WEB_COOKIE_WORK_UA, Cookie: requireWebCookie(cookie) },
  complete: true,
  responseType: 'json'
})
