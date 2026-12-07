import { resolveDouyinShareInput } from 'amagi/platforms/douyin/share-input'
import { describe, expect, it } from 'vitest'

const id = '7708975648740093055'
const schema = `aweme://aweme/detail?aweme_id=${id}`
const marker = JSON.stringify({ verify_center_decision: 'verify_hit', decision_conf: { subtype: 'slide' } })
const wrap = (raw: unknown, envelope: boolean): unknown => (envelope ? { success: true, data: raw } : raw)
const risks = [
  { status_code: 0, verify_center_decision_conf: marker, data: { schema } },
  { status_code: 0, data: { schema, verify_center_decision_conf: marker } },
  { status_code: 0, search_nil_info: { search_nil_type: 'antispam_check' }, data: { schema } },
  { status_code: 0, business_config: { search_nil_info: { search_nil_type: 'verify_check' } }, data: { schema } },
  { status_code: 0, filter_detail: { filter_reason: 'private_filter' }, data: { schema } }
]

describe('分享helper原始正文风险优先于status0与有效schema', () => {
  it.each(risks.flatMap((raw) => [false, true].map((envelope) => ({ raw, envelope }))))(
    '风险正文不会被$envelope信封升级成成功，也不继续carrier',
    async ({ raw, envelope }) => {
      const calls: number[] = []
      const result = await resolveDouyinShareInput('cmd', {
        commandPatterns: ['cmd'],
        shareCarrierParse: async (params) => {
          calls.push(params.carrier_type)
          return wrap(raw, envelope)
        }
      })
      expect(result).toBeNull()
      expect(calls).toEqual([3])
    }
  )
  it.each([false, true])('settings含验证码时终止：SDK=%s', async (envelope) => {
    let carriers = 0
    const result = await resolveDouyinShareInput('cmd', {
      shareSettings: async () => wrap({ status_code: 0, command_patterns: ['cmd'], verify_center_decision_conf: marker }, envelope),
      shareCarrierParse: async () => {
        carriers++
        return { status_code: 0, data: { schema } }
      }
    })
    expect(result).toBeNull()
    expect(carriers).toBe(0)
  })
  it.each(['', null])('空验证码标记不把正常结果误判为风险：%j', async (empty) => {
    const result = await resolveDouyinShareInput('cmd', {
      commandPatterns: ['cmd'],
      shareCarrierParse: async () => ({ status_code: 0, verify_center_decision_conf: empty, captcha_token: '', data: { schema } })
    })
    expect(result).toEqual({ id, source: 'official_command' })
  })
  it.each(
    [`aweme://article/detail?id=${id}`, 'https://example.invalid/video/123', '   ', 123, false, [], { aweme_id: id }].flatMap((invalid) =>
      [false, true].map((envelope) => ({ invalid, envelope }))
    )
  )('非空或错误类型schema必须即停，不换carrier或后续口令：$envelope/$invalid', async ({ invalid, envelope }) => {
    const calls: number[] = []
    const result = await resolveDouyinShareInput('cmd second', {
      commandPatterns: ['cmd', 'second'],
      shareCarrierParse: async (params) => {
        calls.push(params.carrier_type)
        return wrap({ status_code: 0, data: { schema: calls.length === 1 ? invalid : schema } }, envelope)
      }
    })
    expect(result).toBeNull()
    expect(calls).toEqual([3])
  })
  it.each([undefined, null, ''].flatMap((empty) => [false, true].map((envelope) => ({ empty, envelope }))))(
    '仅成功缺省/null/空串schema可继续：$envelope/$empty',
    async ({ empty, envelope }) => {
      const calls: number[] = []
      const result = await resolveDouyinShareInput('cmd', {
        commandPatterns: ['cmd'],
        shareCarrierParse: async (params) => {
          calls.push(params.carrier_type)
          return wrap({ status_code: 0, data: { schema: params.carrier_type === 3 ? empty : schema } }, envelope)
        }
      })
      expect(result).toEqual({ id, source: 'official_command' })
      expect(calls).toEqual([3, 4])
    }
  )
  it('正常成功空schema仍可继续下一carrier', async () => {
    const calls: number[] = []
    const result = await resolveDouyinShareInput('cmd', {
      commandPatterns: ['cmd'],
      shareCarrierParse: async (p) => {
        calls.push(p.carrier_type)
        return { status_code: 0, data: p.carrier_type === 3 ? {} : { schema } }
      }
    })
    expect(result).toEqual({ id, source: 'official_command' })
    expect(calls).toEqual([3, 4])
  })
  it.each([[], 'invalid', 123, false].flatMap((data) => [false, true].map((envelope) => ({ data, envelope }))))(
    '损坏的载体data不会当成空结果继续：$envelope/$data',
    async ({ data, envelope }) => {
      const calls: number[] = []
      const result = await resolveDouyinShareInput('cmd', {
        commandPatterns: ['cmd'],
        shareCarrierParse: async (params) => {
          calls.push(params.carrier_type)
          return wrap({ status_code: 0, data }, envelope)
        }
      })
      expect(result).toBeNull()
      expect(calls).toEqual([3])
    }
  )
})
