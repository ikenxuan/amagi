import type { SignStep } from '../../../contracts/endpoint'
import { AmagiHeaders, type RequestSpec } from '../../../contracts/request'
import { generateSecChUa } from '../../../contracts/ua'
import { DOUYIN_WEB_APP_QUERY, DOUYIN_WEB_APP_UA } from '../web-app-identity'
import { WEB_HEAD } from './params'
import { aBogus, douyinBogus, secsdk, xBogus } from './sign/steps'

/** Web URL 可选移动浏览器或 App UA；均复用网页身份和 Web 签名，不注册原生 App。 */
export type CommentRequestMode = 'web' | 'web-mobile' | 'web-app'

/** Web接口使用Web6383头参数；移动浏览器UA不等于原生App身份。 */
export const WEB_MOBILE_COMMENT_QUERY = WEB_HEAD

/** 完整参数组合经同 CID 九图及 AI 图片元数据核验；不能只改 aid 或 UA。 */
export const WEB_APP_COMMENT_QUERY = DOUYIN_WEB_APP_QUERY
export const WEB_APP_COMMENT_UA = DOUYIN_WEB_APP_UA

export const WEB_MOBILE_COMMENT_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'

/** 在构造期设置头，签名期使用同一个 UA；不修改客户端共享上下文。 */
export const webMobileCommentRequest = (url: string, cookie?: string): RequestSpec => ({
  method: 'GET',
  url,
  complete: true,
  noRetry: true,
  headers: {
    'User-Agent': WEB_MOBILE_COMMENT_UA,
    Referer: 'https://www.douyin.com/',
    ...(cookie ? { Cookie: cookie } : {}),
    'sec-ch-ua': generateSecChUa(WEB_MOBILE_COMMENT_UA),
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-fetch-site': 'same-site'
  }
})

/** 使用实际成功的 Web URL + App UA + 网页 Cookie 组合；不混入浏览器 Client Hints。 */
export const webAppCommentRequest = (url: string, cookie?: string): RequestSpec => ({
  method: 'GET',
  url,
  complete: true,
  noRetry: true,
  headers: {
    'User-Agent': WEB_APP_COMMENT_UA,
    Referer: 'https://www.douyin.com/',
    Accept: 'application/json, text/plain, */*',
    ...(cookie ? { Cookie: cookie } : {})
  }
})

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
    apply: (spec, ctx) => {
      const url = new URL(spec.url)
      const webApp = url.searchParams.get('aid') === '1128' && url.searchParams.get('device_platform') === 'android'
      return withRequestUa(webApp ? aBogus() : xBogus()).apply(spec, ctx)
    }
  },
  secsdk()
]
