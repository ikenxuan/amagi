import zod from 'zod'

import { appRequest, uniqueAppItems } from '../api'
import { defineAwemeEndpoint, internalParam, type } from '../define'
import { appAwemeListJudge } from './listJudge'

export const userRecommendList = defineAwemeEndpoint({
  name: 'douyin.appUserRecommendList',
  route: '/app_fetch_user_recommend_list',
  doc: {
    summary: 'App 用户主页推荐作品列表',
    description:
      'App 熟人推荐流。按 App 游标分页并回传 invalid_item_count；需要签名服务和受上游接受的 App 会话，模拟设备可能返回 LOGIN_REQUIRED。'
  },
  params: zod.object({
    sec_uid: zod.string().min(1, { error: '用户ID不能为空' }).describe('用户 sec_uid'),
    number: zod.coerce.number().int().min(1).optional().describe('目标条数，默认 20'),
    max_cursor: internalParam(zod.coerce.number().int().min(0).optional()),
    invalid_item_count: internalParam(zod.coerce.number().int().min(0).optional())
  }),
  build: (p) =>
    appRequest(
      '/aweme/v1/familiar/recommend/feed/',
      {
        sec_user_id: p.sec_uid,
        max_cursor: p.max_cursor ?? 0,
        count: p.number ?? 20,
        invalid_item_count: p.invalid_item_count,
        from: 1
      },
      true
    ),
  partial: 'tolerate',
  judge: appAwemeListJudge,
  paginate: {
    maxPageSize: 20,
    itemKey: 'aweme_id',
    items: (page) => page.aweme_list ?? [],
    hasMore: (page) => page.has_more === 1 || page.has_more === true,
    nextParams: (params, page) => ({
      ...params,
      max_cursor: page.max_cursor,
      invalid_item_count: typeof page.invalid_item_count === 'number' ? page.invalid_item_count : params.invalid_item_count
    }),
    merge: ({ lastPage, items }) => ({ ...lastPage, aweme_list: uniqueAppItems(items, 'aweme_id') })
  },
  response: type<any>()
})
