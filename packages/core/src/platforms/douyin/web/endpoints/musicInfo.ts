import zod from 'zod'

import type { RequestSpec } from '../../../../contracts/request'
import type { DouyinMusicInfoResponse } from '../../../../types/generated'
import { createDouyinApiUrls } from '../api'
import { DOUYIN_RISK_RETRY, defineDouyinEndpoint, type } from '../define'
import {
  mobileMusicInfoRequest,
  musicInfoSign,
  normalizeMusicInfo,
  preserveIdentityParam,
  preserveMusicIdentity,
  preserveMusicWebRequest
} from '../musicMode'

/**
 * 音乐信息（单请求）。
 *
 * 与旧版一致：`getMusicInfo` GET + a_bogus 签名。
 */
export const musicInfo = defineDouyinEndpoint({
  name: 'douyin.musicInfo',
  route: '/fetch_music_work',
  doc: {
    summary: '音乐作品信息',
    description: '带 mp3 播放地址与使用量的音乐详情，个别原声不回播放地址时用 `musicAwemeList`；免鉴权版本用 `guestMusicInfo`。'
  },
  params: zod.object({
    music_id: zod.string().min(1, { error: '音乐ID不能为空' }).describe('音乐 ID（mid）'),
    request_mode: zod
      .enum(['web', 'web-mobile'])
      .optional()
      .describe('默认 web；web-mobile 为同一 Web URL 的完整 Android 浏览器组合，仍需 Web 签名，非原生 App 登录'),
    preserve_identity: preserveIdentityParam
  }),
  build: (p, ctx): RequestSpec => {
    if (p.request_mode === 'web-mobile') return mobileMusicInfoRequest(p.music_id, ctx.cookie)
    const url = createDouyinApiUrls(ctx.userAgent).getMusicInfo(p)
    return p.preserve_identity === true ? preserveMusicWebRequest(url, ctx) : { method: 'GET', url }
  },
  preserveIdentity: preserveMusicIdentity,
  sign: musicInfoSign,
  retryOn: DOUYIN_RISK_RETRY,
  retryFresh: true,
  normalize: (decoded, params) => normalizeMusicInfo<DouyinMusicInfoResponse>(decoded, params),
  response: type<DouyinMusicInfoResponse>()
})
