import zod from 'zod'

import type { DouyinAppShareSettingsResponse } from '../../../../types/generated'
import { anonymousAppRequest } from '../api'
import { defineAnonymousAwemeEndpoint, type } from '../define'

export type DouyinAppShareSettingsData = DouyinAppShareSettingsResponse

export const shareSettings = defineAnonymousAwemeEndpoint({
  name: 'douyin.appShareSettings',
  route: '/app_fetch_share_settings',
  doc: {
    summary: 'App 分享口令匹配规则',
    description:
      '免签且不需要 Cookie。返回 command_patterns，规则同时适用于 shareCarrierParse 和 commandTrans：shareCarrierParse 接收完整匹配片段（含匹配到的分隔符）；commandTrans 需要 App 签名及 Cookie，可返回更丰富的数据，接收第一捕获组提取的分享码（不含外围分隔符）。规则缓存和文本匹配由调用方处理。'
  },
  params: zod.object({}),
  build: () => anonymousAppRequest('/aweme/v2/platform/share/settings/'),
  response: type<DouyinAppShareSettingsResponse>()
})
