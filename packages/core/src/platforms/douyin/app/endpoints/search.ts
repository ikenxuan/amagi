import zod from 'zod'

import { appRequest } from '../api'
import { defineAwemeEndpoint, type } from '../define'

export const search = defineAwemeEndpoint({
  name: 'douyin.appSearch',
  route: '/app_fetch_search_info',
  doc: {
    summary: 'App 搜索结果列表',
    description:
      '综合搜索使用 App v2 stream 接口。请求需要调用方管理的 App 会话和签名服务；新注册设备可能触发 verify_check，SDK 不生成 TicketGuard 证明。'
  },
  params: zod.object({
    query: zod.string().min(1, { error: '搜索词不能为空' }).describe('搜索关键词'),
    type: zod.enum(['general', 'user', 'video']).optional().describe('搜索类型，默认综合'),
    number: zod.coerce.number().int().min(1).max(20).optional().describe('单页条数，默认 10')
  }),
  build: (p) => {
    const searchType = p.type ?? 'general'
    const isGeneral = searchType === 'general'
    const path =
      searchType === 'user'
        ? '/aweme/v1/discover/search/'
        : searchType === 'video'
          ? '/aweme/v1/search/item/'
          : '/aweme/v2/search/general/stream/'
    const body: Record<string, string> = isGeneral
      ? {
          keyword: p.query,
          count: String(p.number ?? 10),
          cursor: '0',
          is_pull_refresh: '0',
          search_source: 'normal_search',
          query_correct_type: '1',
          hot_search: '0',
          token: 'search',
          search_scene: 'douyin_search',
          vlm_config: '1'
        }
      : {
          keyword: p.query,
          count: String(p.number ?? 10),
          offset: '0',
          type: '1',
          search_source: 'normal_search',
          query_correct_type: '1',
          is_filter_search: '0',
          token: 'search',
          search_scene: 'douyin_search',
          vlm_config: '1',
          search_channel: searchType === 'user' ? 'aweme_user' : 'aweme_video'
        }

    return {
      ...appRequest(path),
      method: 'POST' as const,
      body: new URLSearchParams(body).toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }
  },
  response: type<any>()
})
