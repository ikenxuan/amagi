import zod from 'zod'

import type { DouyinAppFeedResponse } from '../../../../types/generated'
import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const feed = defineAwemeEndpoint({
  name: 'douyin.appFeed',
  route: '/app_fetch_feed',
  doc: { summary: 'App 推荐作品流', description: '获取推荐作品流。' },
  params: zod.object({
    number: zod.coerce.number().int().min(1).max(20).optional().describe('请求条数，默认 6')
  }),
  build: (p) => appRequest('/aweme/v1/feed/', { count: p.number ?? 6, type: 0, pull_type: 0 }),
  response: type<DouyinAppFeedResponse>()
})
