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
    description:
      '免签且不需要 Cookie。code_info 传入口令正文；输入原样发送，外围字符也不会被剥离或替换，是否接受由接口决定。外围字符规则可单独从 shareSettings 获取。此接口用于载体码解析；普通剪贴板分享口令接口 commandTrans 使用 command 参数且没有 carrier_type。返回 data.schema 和 share_scene。status_code=0 且 schema 缺省、null 或空串时返回 NOT_FOUND。'
  },
  params: zod.object({
    code_info: zod.string().min(1).describe('口令正文；原样发送，不处理外围字符'),
    // 抖音 40.7.0 APK 的扫码策略将内部扫码结果类型 121/120/119 映射为 4/5/6，默认分支为 3。
    // 该证据能确认它是载体解析/扫码流程参数，不能据此把这些值解释成剪贴板口令类别。
    carrier_type: zod.coerce
      .number()
      .int()
      .positive()
      .optional()
      .describe(
        '载体码解析/扫码流程参数，不是剪贴板口令类别或目标作品类型。默认 3；抖音 40.7.0 客户端将内部扫码结果类型 121→4、120→5、119→6。反编译代码只确认了映射，未直接命名这三种类型；普通剪贴板口令解析请使用 commandTrans'
      ),
    source_from: zod.string().optional().describe('请求入口标识，默认空字符串；客户端扫码入口使用 scan，输入原样发送')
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
