import zod from 'zod'

import type { RequestSpec } from '../../../../contracts/request'
import type { DouyinParseWorkResponse } from '../../../../types/generated'
import { createDouyinApiUrls } from '../api'
import { DOUYIN_RISK_RETRY, defineDouyinEndpoint, type } from '../define'
import { preserveIdentityParam } from '../musicMode'
import { withDouyinReferer } from '../referer'
import { normalizeWorkDetail, webMobileWorkDetailRequest, workDetailSign } from '../workDetailMode'

/**
 * 解析作品（原 `/fetch_one_work` 路径保留）。
 *
 * 5 个作品类型各占一条独立路由：`parseWork` 保留 `/fetch_one_work`，
 * 其余 4 个各占新路径。
 * 与旧版一致：`getWorkDetail` GET + a_bogus 签名，返回原始响应。
 */
export const parseWork = defineDouyinEndpoint({
  name: 'douyin.parseWork',
  route: '/fetch_one_work',
  doc: {
    summary: '聚合解析作品数据（自动识别类型）',
    description: '同一个作品 ID 可能是视频、图集、合辑、文字或文章，这条自动识别形态并返回对应结构。'
  },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID'),
    request_mode: zod
      .enum(['web', 'web-mobile'])
      .optional()
      .describe('默认 web；web-mobile 使用完整移动浏览器请求组合，可增加贴字/发布地，但可能减少视频码率与音轨数据'),
    preserve_identity: preserveIdentityParam
  }),
  build: (p, ctx): RequestSpec =>
    p.request_mode === 'web-mobile'
      ? webMobileWorkDetailRequest(p.aweme_id, ctx.cookie)
      : {
          method: 'GET',
          url: createDouyinApiUrls(ctx.userAgent).getWorkDetail(p),
          headers: withDouyinReferer(ctx, { kind: 'video', awemeId: p.aweme_id })
        },
  preserveIdentity: (params) => params.request_mode === 'web-mobile' || params.preserve_identity === true,
  sign: workDetailSign,
  retryOn: DOUYIN_RISK_RETRY,
  retryFresh: true,
  normalize: (decoded, params) => normalizeWorkDetail<DouyinParseWorkResponse>(decoded, params),
  response: type<DouyinParseWorkResponse>()
})
