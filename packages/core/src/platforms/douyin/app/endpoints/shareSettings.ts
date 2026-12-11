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
    description: '获取分享口令匹配规则。'
  },
  params: zod.object({}),
  build: () => anonymousAppRequest('/aweme/v2/platform/share/settings/'),
  response: type<DouyinAppShareSettingsResponse>()
})
