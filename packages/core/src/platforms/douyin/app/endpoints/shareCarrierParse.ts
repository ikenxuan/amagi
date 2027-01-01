import zod from 'zod'

import type { DouyinAppShareCarrierParseResponse } from '../../../../types/generated'
import { anonymousAppRequest } from '../api'
import { defineAnonymousAwemeEndpoint, type } from '../define'
import { awemeJudge } from '../judge'

export const shareCarrierParse = defineAnonymousAwemeEndpoint({
  name: 'douyin.appShareCarrierParse',
  route: '/app_fetch_share_carrier_parse',
  doc: {
    summary: 'App 分享载体解析（匿名）',
    description: '匿名解析分享载体口令。'
  },
  params: zod.object({
    code_info: zod.string().min(1).describe('分享口令正文'),
    aid: zod.enum(['1128', '2329']).optional().describe('分享来源：普通抖音1128（默认），抖音极速版2329；请求前选择，不在失败后轮询'),
    carrier_type: zod.coerce.number().int().positive().optional().describe('载体类型，默认 3'),
    source_from: zod.string().optional().describe('请求来源，默认空字符串')
  }),
  build: (p) =>
    anonymousAppRequest('/aweme/share/carrier/parse/', {
      aid: p.aid ?? '1128',
      carrier_type: p.carrier_type ?? 3,
      code_info: p.code_info,
      source_from: p.source_from ?? ''
    }),
  judge: (raw, http) => {
    const verdict = awemeJudge(raw, http)
    if (!verdict.ok) return verdict
    const response = raw as { status_code?: unknown; data?: unknown } | null
    const data = response?.data
    if (data != null && (typeof data !== 'object' || Array.isArray(data))) {
      return { ok: false, kind: 'parse', code: 'DECODE_FAILED', retryable: false }
    }
    const schema = (data as { schema?: unknown } | null | undefined)?.schema
    // 载体未匹配是业务空结果，与传输空正文、风控及损坏的 schema 分开。
    if (response?.status_code === 0 && (schema === undefined || schema === null || schema === '')) {
      return { ok: false, kind: 'not_found', code: 'NOT_FOUND', retryable: false }
    }
    return typeof schema === 'string' && schema.trim() ? verdict : { ok: false, kind: 'parse', code: 'EMPTY_RESPONSE', retryable: false }
  },
  response: type<DouyinAppShareCarrierParseResponse>()
})
