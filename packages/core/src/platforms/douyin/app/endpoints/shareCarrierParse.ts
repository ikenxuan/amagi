import zod from 'zod'

import type { DouyinAppShareCarrierParseResponse } from '../../../../types/generated'
import { anonymousAppRequest } from '../api'
import { defineAnonymousAwemeEndpoint, type } from '../define'
import { awemeJudge } from '../judge'

export const shareCarrierParse = defineAnonymousAwemeEndpoint({
  name: 'douyin.appShareCarrierParse',
  route: '/app_fetch_share_carrier_parse',
  doc: {
    summary: 'App 分享口令匿名兑换',
    description:
      '免签且不需要 Cookie。code_info 传 shareSettings 正则的完整匹配片段（含实际匹配的分隔符）。返回 data.schema 和 share_scene，作品 ID 可从 schema 的 item_id 等参数读取；carrier_type 默认 3，可按口令类型改用 4、5、6。'
  },
  params: zod.object({
    code_info: zod.string().trim().min(1).describe('分享规则的完整匹配片段，包含匹配到的外围分隔符'),
    carrier_type: zod.coerce.number().int().positive().optional().describe('口令载体类型，默认 3；可按口令类型使用 4、5、6'),
    source_from: zod.string().optional().describe('口令来源，默认空字符串')
  }),
  build: (p) =>
    anonymousAppRequest('/aweme/share/carrier/parse/', {
      aid: '1128',
      carrier_type: p.carrier_type ?? 3,
      code_info: p.code_info,
      source_from: p.source_from ?? ''
    }),
  judge: (raw, http) => {
    const verdict = awemeJudge(raw, http)
    if (!verdict.ok) return verdict
    const schema = (raw as { data?: { schema?: unknown } } | null)?.data?.schema
    return typeof schema === 'string' && schema.trim() ? verdict : { ok: false, kind: 'parse', code: 'EMPTY_RESPONSE', retryable: false }
  },
  response: type<DouyinAppShareCarrierParseResponse>()
})
