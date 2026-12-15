import zod from 'zod'

import type { DouyinAppVideoWorkResponse } from '../../../../types/generated'
import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const videoWork = defineAwemeEndpoint({
  name: 'douyin.appVideoWork',
  route: '/app_fetch_video_work',
  doc: { summary: 'App 视频作品详细信息', description: '获取视频作品详情。' },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID')
  }),
  build: (p) => appRequest('/aweme/v1/aweme/detail/', { aweme_id: p.aweme_id, origin_type: 0, request_source: 0 }),
  response: type<DouyinAppVideoWorkResponse>()
})
