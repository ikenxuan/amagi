import zod from 'zod'

import type { RequestSpec } from '../../../../contracts/request'
import type { DouyinCommentRepliesResponse } from '../../../../types/generated'
import { createDouyinApiUrls } from '../api'
import { commentReplySign, webAppCommentRequest, webMobileCommentRequest } from '../commentMode'
import { DOUYIN_RISK_RETRY, defineDouyinEndpoint, internalParam, type } from '../define'

type DouyinReply = NonNullable<DouyinCommentRepliesResponse['comments']>[number]

/**
 * 二级评论（声明式翻页，maxPageSize 3，签名用 `x_bogus`）。
 *
 * 两种模式均使用现有 Web X-Bogus，web-mobile 只绑定移动浏览器UA和完整Web6383请求。
 * 游标是 `cursor`（`has_more === 1` 继续），最终形状 `{ ...最后一页, comments, cursor }`。
 */
export const commentReplies = defineDouyinEndpoint({
  name: 'douyin.commentReplies',
  route: '/fetch_video_comment_replies',
  doc: {
    summary: '指定评论的回复列表',
    description: '某条根评论下的回复列表，单页仅 3 条；整个评论区用 `comments`。'
  },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID'),
    comment_id: zod.string().min(1, { error: '评论ID不能为空' }).describe('要取回复的评论 ID'),
    number: zod.coerce.number().int().min(1).optional().describe('目标条数，默认 3'),
    request_mode: zod
      .enum(['web', 'web-mobile', 'web-app'])
      .optional()
      .describe(
        '默认 web；web-mobile 使用移动浏览器 UA；web-app 使用 App UA 与网页 Cookie 和 Web 签名，不注册原生 App。评论集合及可选字段可能不同'
      ),
    cursor: internalParam(zod.coerce.number().int().min(0).optional().describe('翻页游标，一般不用传'))
  }),
  build: (p, ctx): RequestSpec => {
    const url = createDouyinApiUrls(ctx.userAgent).getCommentReplies(p)
    if (p.request_mode === 'web-app') return webAppCommentRequest(url, ctx.cookie)
    return p.request_mode === 'web-mobile' ? webMobileCommentRequest(url, ctx.cookie) : { method: 'GET', url }
  },
  preserveIdentity: (params) => params.request_mode === 'web-mobile' || params.request_mode === 'web-app',
  sign: commentReplySign(),
  retryOn: DOUYIN_RISK_RETRY,
  retryFresh: true,
  // 中途某页失败时保留已取数据，截断经 meta.incomplete 显式告知
  partial: 'tolerate',
  paginate: {
    maxPageSize: 3,
    items: (page): DouyinReply[] => page.comments ?? [],
    hasMore: (page) => page.has_more === 1,
    nextParams: (params, page) => ({ ...params, cursor: page.cursor }),
    // 跨页累积的条目回填到最后一页原位，使返回类型在多页调用下仍描述真实形状
    // 各页使用同一 request_mode；保留最后一页的变体元数据，仅回填累积回复。
    merge: ({ lastPage, items }): DouyinCommentRepliesResponse =>
      ({ ...lastPage, comments: items, cursor: lastPage.cursor ?? items.length }) as DouyinCommentRepliesResponse
  },
  response: type<DouyinCommentRepliesResponse>()
})
