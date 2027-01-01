import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it, vi } from 'vitest'

const code = '➝TestShare0123➝'
const schema = 'aweme://aweme/detail/1234567890123456701?cid=1234567890123456702'
const raw = { status_code: 0, data: { schema, share_scene: 'douyin_lite_comment_share' } }

describe('匿名极速版口令载体使用明确选择的aid，不切换身份或载体', () => {
  it('显式2329保留成功原响应和评论两ID，不被默认1128覆盖', async () => {
    const requests: URL[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      requests.push(url)
      expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/share/carrier/parse/')
      expect(config.headers.has('Cookie')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      expect(config.headers.has('X-Khan')).toBe(false)
      expect(url.searchParams.has('a_bogus')).toBe(false)
      return {
        config,
        status: 200,
        statusText: 'OK',
        headers: {},
        data: url.searchParams.get('aid') === '2329' ? raw : { status_code: 0, data: { share_user_info: {} } }
      }
    }
    const params = { code_info: code, aid: '2329' as const }
    const result = await createClient({
      request: { adapter },
      douyin: { web: { cookie: 'offline-account-must-not-leak' } }
    }).douyin.app.shareCarrierParse(params)
    expect(result).toMatchObject({ success: true, data: raw })
    expect(requests).toHaveLength(1)
    expect(Object.fromEntries(requests[0].searchParams)).toEqual({ aid: '2329', carrier_type: '3', code_info: code, source_from: '' })
  })

  it('未选择aid时普通抖音仍1128，原参数完全保持', async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) => ({ config, status: 200, statusText: 'OK', headers: {}, data: raw }))
    expect((await createClient({ request: { adapter } }).douyin.app.shareCarrierParse({ code_info: code })).success).toBe(true)
    expect(Object.fromEntries(new URL(adapter.mock.calls[0][0].url!).searchParams)).toEqual({
      aid: '1128',
      carrier_type: '3',
      code_info: code,
      source_from: ''
    })
    expect(adapter).toHaveBeenCalledOnce()
  })

  it.each(['0', '6383', 'anything', 2329])('非法aid %s不能变成任意请求参数', async (aid) => {
    const adapter = vi.fn<AxiosAdapter>()
    const params = { code_info: code, aid }
    const result = await createClient({ request: { adapter } }).douyin.app.shareCarrierParse(params as never)
    expect(result).toMatchObject({ success: false, error: { kind: 'validation' }, meta: { attempts: 0 } })
    expect(adapter).not.toHaveBeenCalled()
  })
})

import { resolveDouyinShareInput } from 'amagi/platforms/douyin/share-input'

it('公开分享工具只传明确aid，一次兑换，不按失败切换应用', async () => {
  const requests: Array<{ aid?: string; code_info: string; carrier_type: number; source_from: string }> = []
  const options = {
    aid: '2329' as const,
    commandPatterns: ['[➝]([0-9a-zA-Z]{11,16})[➝]'],
    shareCarrierParse: async (params: { aid?: string; code_info: string; carrier_type: number; source_from: string }) => {
      requests.push(params)
      return params.aid === '2329' ? raw : { status_code: 0, data: { share_user_info: {} } }
    }
  }
  await expect(resolveDouyinShareInput('➝➝TestShare0123➝➝', options)).resolves.toEqual({
    id: '1234567890123456701',
    source: 'official_command',
    share_scene: 'douyin_lite_comment_share'
  })
  expect(requests).toEqual([{ aid: '2329', code_info: code, carrier_type: 3, source_from: '' }])
})
