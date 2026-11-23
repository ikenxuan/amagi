import zod from 'zod'

import { appRequest, uniqueAppItems } from '../api'
import { defineAwemeEndpoint, internalParam, type } from '../define'
import { appAwemeListJudge } from './listJudge'

export const userFavoriteList = defineAwemeEndpoint({
  name: 'douyin.appUserFavoriteList',
  route: '/app_fetch_user_favorite_list',
  doc: {
    summary: 'App 用户主页点赞作品列表',
    description:
      'App 主页喜欢列表。按 App 请求使用 req_count 分页并合并结果；需要签名服务和受上游接受的 App 会话，模拟设备可能触发 CAPTCHA_REQUIRED。'
  },
  params: zod.object({
    sec_uid: zod.string().min(1, { error: '用户ID不能为空' }).describe('用户 sec_uid'),
    number: zod.coerce.number().int().min(1).optional().describe('目标条数，默认 20'),
    max_cursor: internalParam(zod.coerce.number().int().min(0).optional()),
    req_count: internalParam(zod.coerce.number().int().min(1).optional())
  }),
  build: (p) =>
    appRequest(
      '/aweme/v1/aweme/favorite/',
      {
        sec_user_id: p.sec_uid,
        max_cursor: p.max_cursor ?? 0,
        req_count: p.req_count ?? p.number ?? 20,
        source: 0,
        page_scene: 1,
        is_other: 1,
        publish_video_strategy_type: 2,
        user_avatar_shrink: '144_144',
        video_cover_shrink: '427_569',
        show_live_replay_strategy: 1,
        is_order_flow: 0,
        page_from: 2,
        familiar_collects: 0,
        is_hiding_invalid_item: 0,
        hotsoon_filtered_count: 0,
        hotsoon_has_more: 0
      },
      true
    ),
  partial: 'tolerate',
  judge: appAwemeListJudge,
  paginate: {
    maxPageSize: 20,
    countParam: 'req_count',
    itemKey: 'aweme_id',
    items: (page) => page.aweme_list ?? [],
    hasMore: (page) => page.has_more === 1 || page.has_more === true,
    nextParams: (params, page) => ({ ...params, max_cursor: page.max_cursor }),
    merge: ({ lastPage, items }) => ({ ...lastPage, aweme_list: uniqueAppItems(items, 'aweme_id') })
  },
  response: type<any>()
})
