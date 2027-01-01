import zod from 'zod'

import type { KuaishouVideoWorkResponse } from '../../../types/generated'
import { kuaishouApiUrls } from '../api'
import { KUAISHOU_H5_DROP_HEADERS, kuaishouH5Headers } from '../config'
import { kuaishouGuestFallbackSchema, kuaishouPhotoIdSchema, kuaishouShareUrlSchema, prepareWebWork, webWorkJudge } from '../webGuest'
import { defineKuaishouEndpoint, type } from './define'

/**
 * 获取单个作品信息（H5 `ugH5App/photo/simple/info`，主请求不生成签名）。
 *
 * 默认仍使用旧精简 body `{ photoId }`，保留原响应与配置契约；增强模式不继承账号 Cookie。
 * 提供合法 `shareUrl` 时，仅正常 2xx/result=1 的空缺或 ID 不匹配载荷
 * 才按当前官方 H5 分享上下文补一次游客请求；风控、网络及 HTTP 拒绝直接停。
 * `guestFallback:false` 关闭增强路径，不自动切到 full/info2，不声称逐图实况。
 * prepare 仅包装本次 send，所有出口沿原 transport 的网络配置。
 */
export const videoWork = defineKuaishouEndpoint({
  name: 'kuaishou.videoWork',
  route: '/fetch_one_work',
  redactQuery: ['shareUrl'],
  doc: {
    summary: '单个作品详细信息',
    description: '取快手作品详情。要图集预渲染地址等完整版字段时用 `videoWorkFull`。'
  },
  params: zod.object({
    photoId: kuaishouPhotoIdSchema.describe('作品 ID'),
    shareUrl: kuaishouShareUrlSchema.optional().describe('官方作品分享 URL，仅在主请求空缺时使用'),
    guestFallback: kuaishouGuestFallbackSchema.optional().describe('有分享上下文时按需补一次游客请求；false 关闭')
  }),
  prepare: prepareWebWork,
  judge: webWorkJudge,
  build: (p) => {
    const req = kuaishouApiUrls.videoWork(p)
    return {
      method: 'POST' as const,
      url: req.url,
      body: req.body,
      headers: kuaishouH5Headers(req.referer),
      dropHeaders: KUAISHOU_H5_DROP_HEADERS,
      extra: { kuaishouWebWork: p }
    }
  },
  response: type<KuaishouVideoWorkResponse>()
})
