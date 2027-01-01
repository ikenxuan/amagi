import zod from 'zod'

import type { RequestSpec } from '../../../../contracts/request'
import type { DouyinCommentsResponse } from '../../../../types/generated'
import { createDouyinApiUrls } from '../api'
import { commentSign, webAppCommentRequest, webMobileCommentRequest } from '../commentMode'
import { DOUYIN_RISK_RETRY, defineDouyinEndpoint, internalParam, type } from '../define'

type DouyinComment = NonNullable<DouyinCommentsResponse['comments']>[number]

/**
 * 作品评论（声明式翻页，maxPageSize 50）。
 *
 * 与旧版一致：`getComments` GET + a_bogus 签名，游标是
 * `cursor`（`has_more === 1` 继续），最终形状 `{ ...最后一页, comments, cursor }`
 * （`cursor: resp.cursor ?? list.length`）。
 */
export const comments = defineDouyinEndpoint({
  name: 'douyin.comments',
  route: '/fetch_work_comments',
  doc: {
    summary: '作品评论列表',
    description: '作品的一级评论列表；某条评论下的回复用 `commentReplies`。'
  },
  params: zod.object({
    aweme_id: zod.string().min(1, { error: '作品ID不能为空' }).describe('作品 ID'),
    number: zod.coerce.number().int().min(1).optional().describe('目标条数，默认 50'),
    request_mode: zod
      .enum(['web', 'web-mobile', 'web-app'])
      .optional()
      .describe(
        '默认 web；web-mobile 使用移动浏览器 UA；web-app 使用 App UA 与网页 Cookie 和 Web 签名，不注册原生 App。评论集合及可选字段可能不同'
      ),
    insert_ids: zod.array(zod.string().min(1)).optional().describe('可选指定评论 CID；不保证服务端必定插入'),
    cursor: internalParam(zod.coerce.number().int().min(0).optional().describe('翻页游标，一般不用传'))
  }),
  build: (p, ctx): RequestSpec => {
    const url = createDouyinApiUrls(ctx.userAgent).getComments(p)
    if (p.request_mode === 'web-app') return webAppCommentRequest(url, ctx.cookie)
    return p.request_mode === 'web-mobile' ? webMobileCommentRequest(url, ctx.cookie) : { method: 'GET', url }
  },
  preserveIdentity: (params) => params.request_mode === 'web-mobile' || params.request_mode === 'web-app',
  sign: commentSign(),
  retryOn: DOUYIN_RISK_RETRY,
  retryFresh: true,
  // 中途某页失败时保留已取数据，截断经 meta.incomplete 显式告知
  partial: 'tolerate',
  paginate: {
    maxPageSize: 50,
    // 两种 request_mode 的评论项形状独立生成；分页累积统一为它们的联合元素类型。
    items: (page): DouyinComment[] => page.comments ?? [],
    hasMore: (page) => page.has_more === 1,
    nextParams: (params, page) => ({ ...params, cursor: page.cursor }),
    // 跨页累积的条目回填到最后一页原位，使返回类型在多页调用下仍描述真实形状
    // 对响应联合做对象展开会丢掉 lastPage 的成员关联；运行时仍保留最后一页字段，
    // 仅把同一 request_mode 下各页累积的评论回填，因此结果仍属于公开响应联合。
    merge: ({ lastPage, items }): DouyinCommentsResponse =>
      ({ ...lastPage, comments: items, cursor: lastPage.cursor ?? items.length }) as DouyinCommentsResponse
  },
  response: type<DouyinCommentsResponse>()
})
