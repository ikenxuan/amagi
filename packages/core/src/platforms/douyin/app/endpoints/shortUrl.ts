import zod from 'zod'

import type { DouyinAppShortUrlResponse } from '../../../../types/generated'
import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const shortUrl = defineAwemeEndpoint({
  name: 'douyin.appShortUrl',
  route: '/app_fetch_short_url',
  doc: { summary: 'App 作品分享短链接', description: '生成作品分享短链接。' },
  params: zod.object({
    target: zod.url().describe('作品分享链接')
  }),
  build: (p) => appRequest('/shorten/', { target: p.target, belong: 'aweme', persist: 1 }),
  response: type<DouyinAppShortUrlResponse>()
})
