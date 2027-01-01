import { createClient } from 'amagi/client/createClient'
import { resolveDouyinWork } from 'amagi/platforms/douyin/resolve-work'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'
const id = '7713272565683157491'
const detail = { aweme_id: id, is_story: 1, is_25_story: 1 }
const reply = (config: Parameters<AxiosAdapter>[0], data: unknown, status = 200) => ({
  status,
  statusText: 'OK',
  headers: {},
  config,
  data
})

describe('旧web-mobile显式兼容策略有限兜底', () => {
  it('游客Web成功只一次且不泄漏已绑定或覆盖Cookie', async () => {
    const calls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config.url!)
      expect(config.headers.get('Cookie')).toBeUndefined()
      expect(new URL(config.url!).hostname).toBe('www.douyin.com')
      return reply(config, { status_code: 0, aweme_detail: detail })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, id, {
      guestStrategy: 'web-mobile',
      requestConfig: { headers: { cOoKiE: 'sessionid=override' } }
    })
    expect(result.source).toBe('guest-web')
    expect(result.detail).toEqual(detail)
    expect(calls).toHaveLength(1)
    expect(result.steps).toEqual([{ source: 'guest-web', success: true }])
  })
  it('Web缺详情时匿名slidesinfo成功，不发已有CK App', async () => {
    const hosts: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const host = new URL(config.url!).hostname
      hosts.push(host)
      expect(config.headers.get('Cookie')).toBeUndefined()
      return reply(
        config,
        host === 'www.douyin.com'
          ? { status_code: 0 }
          : {
              status_code: 0,
              aweme_details: [{ ...detail, images: [] }],
              emoji_list: null,
              filter_list: null,
              verification_filter_list: null,
              extra: {},
              log_pb: {}
            }
      )
    }
    const result = await resolveDouyinWork(
      createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } }).douyin,
      id,
      { guestStrategy: 'web-mobile' }
    )
    expect(result.source).toBe('guest-slidesinfo')
    expect(hosts).toEqual(['www.douyin.com', 'www.iesdouyin.com'])
  })
  it('游客两路空时最后才显式带已有WebCK调用App，标明真实来源', async () => {
    const hosts: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const host = new URL(config.url!).hostname
      hosts.push(host)
      if (host === 'aweme.snssdk.com') {
        expect(config.headers.get('Cookie')).toBe('sessionid=override')
        expect(config.headers.get('User-Agent')).toContain('400700')
        expect(new URL(config.url!).searchParams.has('a_bogus')).toBe(false)
        return reply(config, { status_code: 0, aweme_detail: detail })
      }
      expect(config.headers.get('Cookie')).toBeUndefined()
      return reply(config, { status_code: 0 })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, id, {
      guestStrategy: 'web-mobile',
      requestConfig: { headers: { Cookie: 'sessionid=override' } }
    })
    expect(result.result.success).toBe(true)
    expect(result.source).toBe('web-cookie-app')
    expect(result.detail).toEqual(detail)
    expect(hosts).toEqual(['www.douyin.com', 'www.iesdouyin.com', 'aweme.snssdk.com'])
  })
  it.each([
    { label: 'aweme_id', aweme: detail },
    { label: '合法 awemeId 别名', aweme: { awemeId: id, is_story: 1, is_25_story: 1 } }
  ])('游客两路空后，App 历史 aweme/$label 与端点成功详情一致', async ({ aweme }) => {
    const hosts: string[] = []
    const body = { status_code: 0, aweme_detail: null, aweme }
    const adapter: AxiosAdapter = async (config) => {
      const host = new URL(config.url!).hostname
      hosts.push(host)
      if (host === 'aweme.snssdk.com') {
        expect(config.headers.get('Cookie')).toBe('sessionid=bound')
        return reply(config, body)
      }
      expect(config.headers.get('Cookie')).toBeUndefined()
      return reply(config, { status_code: 0 })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, id, { guestStrategy: 'web-mobile' })
    expect(result.result.success).toBe(true)
    expect(result.result.data).toEqual(body)
    expect(result.source).toBe('web-cookie-app')
    expect(result.detail).toEqual(aweme)
    expect(hosts).toEqual(['www.douyin.com', 'www.iesdouyin.com', 'aweme.snssdk.com'])
    expect(result.steps).toEqual([
      { source: 'guest-web', success: false, code: 'NOT_FOUND' },
      { source: 'guest-slidesinfo', success: false, code: 'NOT_FOUND' },
      { source: 'web-cookie-app', success: true }
    ])
  })
  it.each([
    [{ risk_error: 'deny' }, 'RISK_CONTROL'],
    [{ riskerror: 'deny' }, 'RISK_CONTROL'],
    [{ status_msg: '请先登录' }, 'LOGIN_REQUIRED']
  ] as const)('slidesinfo 拒绝 %j 不再请求账号来源', async (refusal, code) => {
    const hosts: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      hosts.push(new URL(config.url!).hostname)
      return reply(config, hosts.length === 1 ? { status_code: 0 } : { status_code: 0, aweme_details: [], ...refusal })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=fixture' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, '1234567890123456789', { guestStrategy: 'web-mobile' })
    expect(hosts).toEqual(['www.douyin.com', 'www.iesdouyin.com'])
    expect(result.result).toMatchObject({ success: false, error: { code, retryable: false } })
    expect(result.steps).toEqual([
      { source: 'guest-web', success: false, code: 'NOT_FOUND' },
      { source: 'guest-slidesinfo', success: false, code }
    ])
  })
  it('无CK本地拒绝不会发App或覆盖游客失败', async () => {
    const hosts: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      hosts.push(new URL(config.url!).hostname)
      return reply(config, { status_code: 0 })
    }
    const result = await resolveDouyinWork(createClient({ request: { adapter } }).douyin, id, { guestStrategy: 'web-mobile' })
    expect(result.result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
    expect(result.source).toBeNull()
    expect(hosts).toEqual(['www.douyin.com', 'www.iesdouyin.com'])
  })
  it.each([
    ['', 'EMPTY_RESPONSE'],
    [{ status_code: 0, status_msg: '请先登录' }, 'LOGIN_REQUIRED'],
    [{ status_code: 0, risk_error: 'deny' }, 'RISK_CONTROL']
  ] as const)('游客被拒绝时停止解析，不尝试其他来源：%j', async (body, code) => {
    const paths: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const path = new URL(config.url!).pathname
      paths.push(path)
      if (path === '/') return { ...reply(config, ''), headers: { 'set-cookie': ['ttwid=fixture; Path=/', 'UIFID_TEMP=fixture'] } }
      return reply(config, body)
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=fixture' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, '1234567890123456789')
    expect(paths).toEqual(['/', '/aweme/v1/web/aweme/detail/'])
    expect(result.result).toMatchObject({ success: false, error: { code } })
    expect(client.douyin.web.guest.status().stopped).toBe(true)
  })
  it.each([403, 429])('游客HTTP%s立即停，不能换Cookie绕风控', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return reply(config, {}, status)
    }
    const result = await resolveDouyinWork(
      createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } }).douyin,
      id,
      { guestStrategy: 'web-mobile' }
    )
    expect(result.result.success).toBe(false)
    expect(calls).toBe(1)
  })
  it('验证码风险立即停且不发App', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { ...reply(config, { status_code: 0 }), headers: { 'bdturing-verify': JSON.stringify({ subtype: 'slide' }) } }
    }
    const result = await resolveDouyinWork(
      createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } }).douyin,
      id,
      { guestStrategy: 'web-mobile' }
    )
    expect(result.result).toMatchObject({ success: false, error: { kind: 'risk' } })
    expect(calls).toBe(1)
  })
  it('未知平台业务错误和内容私有过滤不换身份', async () => {
    for (const body of [{ status_code: 1234567 }, { status_code: 0, filter_detail: { filter_reason: 'private_filter' } }]) {
      let calls = 0
      const adapter: AxiosAdapter = async (config) => {
        calls++
        return reply(config, body)
      }
      await resolveDouyinWork(createClient({ request: { adapter } }).douyin, id, { guestStrategy: 'web-mobile' })
      expect(calls).toBe(1)
    }
  })
  it('可关闭slidesinfo与WebCK兜底，并保留单个游客失败', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return reply(config, { status_code: 0 })
    }
    const result = await resolveDouyinWork(createClient({ request: { adapter } }).douyin, id, {
      guestStrategy: 'web-mobile',
      guestSlidesInfo: false,
      webCookieFallback: false
    })
    expect(calls).toBe(1)
    expect(result.steps).toHaveLength(1)
  })
  it('最后App风控同样即停，无额外签名/重放', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return reply(config, { status_code: 0 }, new URL(config.url!).hostname === 'aweme.snssdk.com' ? 429 : 200)
    }
    const result = await resolveDouyinWork(
      createClient({ douyin: { web: { cookie: 'sessionid=bound' } }, request: { adapter } }).douyin,
      id,
      { guestStrategy: 'web-mobile' }
    )
    expect(result.result.success).toBe(false)
    expect(calls).toBe(3)
  })
})
