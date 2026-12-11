import zod from 'zod'

import { defineEndpoint, type } from '../../../../contracts/endpoint'
import { EndpointError } from '../../../../contracts/error'
import type { DouyinAppParseWorkResponse } from '../../../../types/generated'
import { awemeJudge } from '../judge'
import { prepareWebCookieWork, webCookieWorkRequest } from '../webCookieWork'

/** Explicit Web-credential App request. This is not an anonymous or native signed detail mode. */
export const webCookieWork = defineEndpoint({
  name: 'douyin.appWebCookieWork',
  route: '/app_fetch_web_cookie_work',
  doc: {
    summary: 'Web Cookie App 作品详情',
    description: '使用 Web Cookie 获取 App 作品详情。'
  },
  params: zod.object({
    aweme_id: zod.string().trim().min(1, { error: '作品ID不能为空' }).describe('作品 ID')
  }),
  prepare: prepareWebCookieWork,
  preserveIdentity: true,
  sign: false,
  build: (p, ctx) => webCookieWorkRequest(p.aweme_id, ctx.cookie),
  judge: (raw, http) => {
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
    return raw as DouyinAppParseWorkResponse
  },
  response: type<DouyinAppParseWorkResponse>()
})
