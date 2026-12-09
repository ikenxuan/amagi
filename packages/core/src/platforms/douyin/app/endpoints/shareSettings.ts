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
    description: '免签且不需要 Cookie。只返回官方 command_patterns，调用方可用它识别口令正文和外围字符；本接口不会隐式调用口令解析接口。'
  },
  params: zod.object({}),
  build: () => anonymousAppRequest('/aweme/v2/platform/share/settings/'),
  response: type<DouyinAppShareSettingsResponse>()
})
