import zod from 'zod'

import { defineEndpoint, type } from '../../../../contracts/endpoint'
import type { DouyinAppEmojiResourceMetaResponse } from '../../../../types/generated'
import { DOUYIN_ANDROID_UA } from '../../web/config'
import { appRequest } from '../api'

/** 真实请求确认免签；平台与版本必须同时提供，否则会返回成功码但资源为空。 */
export const emojiResource = defineEndpoint({
  name: 'douyin.appEmojiResourceMeta',
  route: '/app_fetch_emoji_resource_meta',
  doc: {
    summary: 'App 表情资源包元信息',
    description: '获取表情资源包信息。'
  },
  params: zod.object({
    version_name: zod.string().trim().min(1).optional().describe('资源版本，默认 40.7.0')
  }),
  build: (p) => ({
    ...appRequest('/aweme/v1/im/resources/emoji/', { device_platform: 'android', version_name: p.version_name ?? '40.7.0' }),
    headers: { 'User-Agent': DOUYIN_ANDROID_UA, Accept: 'application/json' },
    complete: true
  }),
  sign: false,
  response: type<DouyinAppEmojiResourceMetaResponse>()
})
