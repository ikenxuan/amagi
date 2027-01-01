import zod from 'zod'

import { defineEndpoint, type } from '../../../../contracts/endpoint'
import { EndpointError, verdictFromHttpStatus } from '../../../../contracts/error'
import type { DouyinAppParseWorkResponse, DouyinParseWorkResponse } from '../../../../types/generated'
import { workDetailSign } from '../../web/workDetailMode'
import { awemeJudge } from '../judge'
import { prepareWebCookieWork, webCookieWorkRequest } from '../webCookieWork'

/** 两种来源的原始响应联合，缺失城市／音乐等字段不冒充旧 App 必填形状。 */
export type DouyinWebAppWorkData = DouyinParseWorkResponse | DouyinAppParseWorkResponse

/** 显式网页身份 Web-App 详情；只使用 Web 签名，不注册设备或调用原生 App 签名。 */
export const webCookieWork = defineEndpoint({
  name: 'douyin.appWebCookieWork',
  route: '/app_fetch_web_cookie_work',
  doc: {
    summary: 'Web Cookie App 作品详情',
    description:
      '默认以网页 Cookie／网页游客、App 40.7 UA 与完整 App 参数请求真实 App 作品详情；不注册原生设备、不调用原生 App 签名或失败重试。web 来源仅显式请求签名网页媒体，不冒充具体发布地。'
  },
  params: zod.object({
    aweme_id: zod.string().trim().min(1, { error: '作品ID不能为空' }).describe('作品 ID'),
    detail_source: zod
      .enum(['web', 'app'])
      .optional()
      .describe(
        '默认 app：网页身份与 App 40.7 组合请求真实 App 详情；web：显式签名网页媒体来源，不保证具体发布地；失败不自动切换或合并响应'
      ),
    detail_profile: zod
      .enum(['default', 'story38'])
      .optional()
      .describe('默认保持40.7合同；story38显式使用历史38.7登录WebCK直调合同，只允许app来源，不自动回退')
  }),
  prepare: prepareWebCookieWork,
  preserveIdentity: true,
  sign: (spec, ctx) => (new URL(spec.url).origin === 'https://aweme.snssdk.com' ? spec : workDetailSign(spec, ctx)),
  build: (p, ctx) => webCookieWorkRequest(p.aweme_id, ctx.cookie, p.detail_source, p.detail_profile),
  judge: (raw, http) => {
    // 只收窄本端点：非2xx空体优先保留HTTP拒绝，200空体仍EMPTY_RESPONSE；不增加重试。
    if (raw === '' && (http.status < 200 || http.status >= 300)) {
      const rejected = verdictFromHttpStatus(http.status)
      if (rejected) return { ...rejected, retryable: false }
    }
    const verdict = awemeJudge(raw, http)
    if (!verdict.ok) return verdict
    const body = raw as { aweme_detail?: unknown; aweme?: unknown } | null
    const detail = body?.aweme_detail || body?.aweme
    const id =
      detail && typeof detail === 'object'
        ? ((detail as { aweme_id?: unknown; awemeId?: unknown }).aweme_id ?? (detail as { awemeId?: unknown }).awemeId)
        : undefined
    return (typeof id === 'string' && id.trim()) || (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
      ? verdict
      : { ok: false, kind: 'parse', code: 'EMPTY_RESPONSE', retryable: false }
  },
  normalize: (raw, params) => {
    const body = raw as { aweme_detail?: unknown; aweme?: unknown }
    const detail = (body.aweme_detail || body.aweme) as { aweme_id?: unknown; awemeId?: unknown }
    if (String(detail.aweme_id ?? detail.awemeId) !== params.aweme_id) {
      throw new EndpointError({ kind: 'not_found', code: 'NOT_FOUND', message: 'Web Cookie App 详情返回的作品 ID 不匹配' })
    }
    return raw as DouyinWebAppWorkData
  },
  response: type<DouyinWebAppWorkData>()
})
