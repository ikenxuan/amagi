import type { SignStep } from '../../../contracts/endpoint'
import { AmagiHeaders, type RequestSpec } from '../../../contracts/request'
import { generateSecChUa } from '../../../contracts/ua'
import { WEB_HEAD } from './params'
import { douyinBogus, secsdk, xBogus } from './sign/steps'

/** Web URL 的可选移动浏览器形态；不是原生 App 请求，不调用 App 签名服务。 */
export type CommentRequestMode = 'web' | 'web-mobile'

/** Web接口使用Web6383头参数；移动浏览器UA不等于原生App身份。 */
export const WEB_MOBILE_COMMENT_QUERY = WEB_HEAD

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
    apply: (spec, ctx) => withRequestUa(xBogus()).apply(spec, ctx)
  },
  secsdk()
]
