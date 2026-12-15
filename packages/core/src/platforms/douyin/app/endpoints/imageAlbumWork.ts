import zod from 'zod'

import type { DouyinAppImageAlbumWorkResponse } from '../../../../types/generated'
import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const imageAlbumWork = defineAwemeEndpoint({
  name: 'douyin.appImageAlbumWork',
  route: '/app_fetch_image_album_work',
  doc: { summary: 'App 图集作品详细信息', description: '获取图集作品详情。' },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID')
  }),
  build: (p) => appRequest('/aweme/v1/aweme/detail/', { aweme_id: p.aweme_id, origin_type: 0, request_source: 0 }),
  response: type<DouyinAppImageAlbumWorkResponse>()
})
