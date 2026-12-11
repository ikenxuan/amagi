import zod from 'zod'

import type { RequestSpec } from '../../../../contracts/request'
import type { DouyinVideoWorkResponse } from '../../../../types/generated'
import { createDouyinApiUrls } from '../api'
import { DOUYIN_RISK_RETRY, defineDouyinEndpoint, type } from '../define'
import { withDouyinReferer } from '../referer'
import { normalizeWorkDetail, webMobileWorkDetailRequest, workDetailSign } from '../workDetailMode'

/**
 * 视频作品详情（新路径 `/fetch_video_work`，避免与其他作品类型共用路由）。
 *
 * 行为与旧版一致：`getWorkDetail` GET + a_bogus 签名。
 */
export const videoWork = defineDouyinEndpoint({
  name: 'douyin.videoWork',
  route: '/fetch_video_work',
  doc: {
    summary: '视频作品详细信息',
    description: '已知是视频作品时用这条；形态不确定时先用 `parseWork` 自动识别。'
  },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID'),
    request_mode: zod
      .enum(['web', 'web-mobile'])
      .optional()
      .describe('默认 web；web-mobile 使用完整移动浏览器请求组合，可增加贴字/发布地，但可能减少视频码率与音轨数据')
  }),
  build: (p, ctx): RequestSpec =>
    p.request_mode === 'web-mobile'
      ? webMobileWorkDetailRequest(p.aweme_id, ctx.cookie)
      : {
          method: 'GET',
          url: createDouyinApiUrls(ctx.userAgent).getWorkDetail(p),
          headers: withDouyinReferer(ctx, { kind: 'video', awemeId: p.aweme_id })
        },
  preserveIdentity: (params) => params.request_mode === 'web-mobile',
  sign: workDetailSign,
  retryOn: DOUYIN_RISK_RETRY,
  retryFresh: true,
  normalize: (decoded, params) => normalizeWorkDetail<DouyinVideoWorkResponse>(decoded, params),
  response: type<DouyinVideoWorkResponse>(),
  // 预留：跨平台语义视图接入时在此填 (raw) => CanonicalWork
  toCanonical: undefined
})
