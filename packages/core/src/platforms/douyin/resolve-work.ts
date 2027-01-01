import type { FetcherMethod } from '../../client/fetcher'
import type { AmagiErrorCode } from '../../contracts/error'
import { AmagiHeaders, type HeadersInput, type RequestConfig } from '../../contracts/request'
import type { AmagiResult } from '../../contracts/result'
import type { DouyinAppParseWorkResponse, DouyinParseWorkResponse } from '../../types/generated'
import type { webCookieWork } from './app/endpoints/cookieWork'
import type { DouyinGuestWebApi } from './web-guest'
import type { parseWork } from './web/endpoints/parseWork'
import type { DouyinSlidesInfoData, DouyinSlidesInfoWork, slidesInfo } from './web/endpoints/slidesInfo'

export type DouyinWorkSource = 'guest-web' | 'guest-slidesinfo' | 'web-cookie-app' | 'guest-web-app'
export type DouyinResolvedWork =
  | NonNullable<DouyinParseWorkResponse['aweme_detail']>
  | NonNullable<DouyinAppParseWorkResponse['aweme_detail']>
  | DouyinSlidesInfoWork
export type DouyinWorkRawResponse = DouyinParseWorkResponse | DouyinAppParseWorkResponse | DouyinSlidesInfoData
export interface DouyinWorkResolutionStep {
  source: DouyinWorkSource
  success: boolean
  code?: AmagiErrorCode
}
export interface DouyinWorkResolution {
  /** 原始端点信封；不删除响应字段、不合并不同接口的详情。 */
  result: AmagiResult<DouyinWorkRawResponse>
  detail: DouyinResolvedWork | null
  source: DouyinWorkSource | null
  steps: DouyinWorkResolutionStep[]
}
export interface DouyinWorkResolverOptions {
  /** 显式从起点获取 Web-App 作品扩展字段；失败不切换身份，默认旧游客策略不变。 */
  webAppSource?: 'web-cookie' | 'web-guest'
  /** 仅显式 Web-App 来源有效；默认真实 App 详情，web 仅显式网页媒体来源。 */
  webAppDetailSource?: 'web' | 'app'
  /** 默认 guest-web：从起点 PC 公开匿名初始化后移动 UA 重签；web-mobile 仅为显式旧策略兼容。 */
  guestStrategy?: 'guest-web' | 'web-mobile'
  /** 默认 true：非风控缺详情时尝试独立 slidesinfo。视频场景可显式关闭。 */
  guestSlidesInfo?: boolean
  /** 默认 true：游客均取不到时允许使用客户端已有 Web Cookie，不创建登录态。 */
  webCookieFallback?: boolean
  requestConfig?: RequestConfig
}
/** 只依赖实际调用的方法，避免公开工具类型反向引用整个客户端。 */
export type DouyinWorkResolverClient = {
  web: {
    work: FetcherMethod<typeof parseWork>
    slidesInfo: FetcherMethod<typeof slidesInfo>
    guest?: Pick<DouyinGuestWebApi, 'work'> & Partial<Pick<DouyinGuestWebApi, 'webCookieWork'>>
  }
  app: { webCookieWork: FetcherMethod<typeof webCookieWork> }
}
const canFallback = (result: AmagiResult<unknown>): boolean => {
  if (result.success) return false
  const { kind, code, http } = result.error
  if (http && http.status !== 200) return false
  return (kind === 'not_found' && code === 'NOT_FOUND') || (kind === 'parse' && code === 'EMPTY_RESPONSE')
}
const matchedDetail = (data: unknown, id: string): DouyinResolvedWork | null => {
  if (!data || typeof data !== 'object') return null
  const raw = data as { aweme_detail?: unknown; aweme_details?: unknown; aweme?: unknown }
  // 与 App 端点的历史 aweme_detail || aweme 选择保持一致，不合并两个详情。
  const candidates = Array.isArray(raw.aweme_details) ? raw.aweme_details : [raw.aweme_detail || raw.aweme]
  const found = candidates.find((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const detail = value as { aweme_id?: unknown; awemeId?: unknown }
    const workId = detail.aweme_id ?? detail.awemeId
    return (
      (typeof workId === 'string' || (typeof workId === 'number' && Number.isSafeInteger(workId) && workId > 0)) && String(workId) === id
    )
  })
  return found ? (found as DouyinResolvedWork) : null
}

/**
 * 已解析的单作品ID → 从起点公开匿名握手后移动重签；两次首页＋一次详情。
 * 非风控缺详情可显式保留独立 slidesinfo 与已有 WebCK App 的有限兼容兜底。
 * 分享文本先用 resolveDouyinShareInput 获取 ID。本工具不取媒体，不拼造登录凭据。
 * 403/429/验证码/未知平台错误/私有过滤/网络错误直接返回，不换身份撞风控。
 */
export const resolveDouyinWork = async (
  client: DouyinWorkResolverClient,
  awemeId: string,
  options: DouyinWorkResolverOptions = {}
): Promise<DouyinWorkResolution> => {
  if (options.webAppSource) {
    const source = options.webAppSource === 'web-cookie' ? 'web-cookie-app' : 'guest-web-app'
    const guestMethod = client.web.guest?.webCookieWork
    if (options.webAppSource === 'web-guest' && !guestMethod) {
      throw new TypeError('当前客户端没有网页游客 Web-App 作品方法')
    }
    const params = { aweme_id: awemeId, ...(options.webAppDetailSource ? { detail_source: options.webAppDetailSource } : {}) }
    let result: AmagiResult<DouyinWorkRawResponse> =
      options.webAppSource === 'web-cookie'
        ? await client.app.webCookieWork(params, options.requestConfig)
        : await guestMethod!(params, options.requestConfig)
    const detail = result.success ? matchedDetail(result.data, awemeId) : null
    if (result.success && !detail) {
      result = {
        success: false,
        message: '作品响应未返回匹配详情',
        error: { kind: 'not_found', code: 'NOT_FOUND', message: '作品响应未返回匹配详情', retryable: false },
        meta: result.meta
      }
    }
    return {
      result,
      detail,
      source: result.success ? source : null,
      steps: [{ source, success: result.success, ...(result.success ? {} : { code: result.error.code }) }]
    }
  }
  const steps: DouyinWorkResolutionStep[] = []
  const config = options.requestConfig
  const guestConfig: RequestConfig = {
    ...config,
    headers: new AmagiHeaders(config?.headers as HeadersInput).set('Cookie', '').toJSON()
  }
  let result: AmagiResult<DouyinWorkRawResponse> =
    options.guestStrategy === 'web-mobile' || !client.web.guest
      ? await client.web.work({ aweme_id: awemeId, request_mode: 'web-mobile' }, guestConfig)
      : await client.web.guest.work({ aweme_id: awemeId }, config)
  let source: DouyinWorkSource = 'guest-web'
  const record = (current: AmagiResult<DouyinWorkRawResponse>, stage: DouyinWorkSource) => {
    steps.push({ source: stage, success: current.success, ...(current.success ? {} : { code: current.error.code }) })
  }
  record(result, source)
  if (!result.success && canFallback(result) && options.guestSlidesInfo !== false) {
    source = 'guest-slidesinfo'
    result = await client.web.slidesInfo({ aweme_id: awemeId }, guestConfig)
    record(result, source)
  }
  if (!result.success && canFallback(result) && options.webCookieFallback !== false) {
    const fallback = await client.app.webCookieWork({ aweme_id: awemeId, detail_source: 'app' }, config)
    // 缺失凭据在 prepare 本地拒绝，保留先前真实游客失败，而非宣称已经登录请求。
    if (!(fallback.success === false && fallback.error.code === 'PARAM_INVALID' && fallback.meta.attempts === 0)) {
      source = 'web-cookie-app'
      result = fallback
      record(result, source)
    }
  }
  const finish = (): DouyinWorkResolution => {
    const detail = result.success ? matchedDetail(result.data, awemeId) : null
    if (result.success && !detail) {
      result = {
        success: false,
        message: '作品响应未返回匹配详情',
        error: { kind: 'not_found', code: 'NOT_FOUND', message: '作品响应未返回匹配详情', retryable: false },
        meta: result.meta
      }
      const last = steps[steps.length - 1]
      if (last) {
        last.success = false
        last.code = 'NOT_FOUND'
      }
    }
    return { result, source: result.success ? source : null, detail, steps }
  }
  return finish()
}
