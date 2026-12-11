import type { SignStep } from '../../../contracts/endpoint'
import { AmagiHeaders, type RequestSpec } from '../../../contracts/request'
import { generateSecChUa } from '../../../contracts/ua'
import { aBogus, douyinBogus, secsdk, xBogus } from './sign/steps'

/** Web URL 的可选移动浏览器形态；不是原生 App 请求，不调用 App 签名服务。 */
export type CommentRequestMode = 'web' | 'web-mobile'

/** 完整移动浏览器参数组合来自已验证请求；不能只改 aid 或 UA。 */
export const WEB_MOBILE_COMMENT_QUERY = {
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

export const WEB_MOBILE_COMMENT_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'

/** 在构造期设置头，签名期使用同一个 UA；不修改客户端共享上下文。 */
export const webMobileCommentRequest = (url: string): RequestSpec => ({
  method: 'GET',
  url,
  headers: {
    'User-Agent': WEB_MOBILE_COMMENT_UA,
    Origin: 'https://open.douyin.com',
    Referer: 'https://open.douyin.com/',
    'sec-ch-ua': generateSecChUa(WEB_MOBILE_COMMENT_UA),
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-fetch-site': 'same-site'
  }
})

// 已验证特殊参数模式使用 a_bogus；普通回复仍走 X-Bogus。
const isWebMobileComment = (spec: RequestSpec): boolean => {
  const url = new URL(spec.url)
  return (
    (url.pathname === '/aweme/v1/web/comment/list/' || url.pathname === '/aweme/v1/web/comment/list/reply/') &&
    url.searchParams.get('aid') === '1128' &&
    url.searchParams.get('device_platform') === 'android'
  )
}

const withRequestUa = (step: SignStep): SignStep => ({
  ...step,
  apply: (spec, ctx) => {
    const userAgent = new AmagiHeaders(spec.headers).get('user-agent') ?? ctx.userAgent
    return step.apply(spec, { ...ctx, userAgent })
  }
})

export const commentSign = (): SignStep[] => douyinBogus(184).map(withRequestUa)

export const commentReplySign = (): SignStep[] => [
  {
    phase: 'sign',
    apply: (spec, ctx) => withRequestUa(isWebMobileComment(spec) ? aBogus() : xBogus()).apply(spec, ctx)
  },
  secsdk()
]
