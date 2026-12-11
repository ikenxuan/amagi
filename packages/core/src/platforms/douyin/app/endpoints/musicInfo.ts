import zod from 'zod'

import type { DouyinAppMusicInfoResponse } from '../../../../types/generated'
import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const musicInfo = defineAwemeEndpoint({
  name: 'douyin.appMusicInfo',
  route: '/app_fetch_music_work',
  doc: { summary: 'App 音乐详细信息', description: '获取音乐详情。' },
  params: zod.object({
    music_id: zod.string().min(1, { error: '音乐ID不能为空' }).describe('音乐 ID')
  }),
  build: (p) => appRequest('/aweme/v1/music/detail/', { music_id: p.music_id }),
  response: type<DouyinAppMusicInfoResponse>()
})
