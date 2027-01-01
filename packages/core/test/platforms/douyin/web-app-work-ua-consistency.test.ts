import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

// 期望来自同仓 beta.11 维护者抓包说明和 appUserAgent，非被测UA常量自我断言。
const ID = '1234567890123456704'
const COOKIE = 'sessionid=offline-work-ua-marker'
const EXPECTED_UA =
  'com.ss.android.ugc.aweme/400700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'

describe('真正App作品详情：UA版本不能使用update_version_code', () => {
  it('默认40.7账号详情仅发一次，UA400700而更新码40709900保持query，不丢原始发布地', async () => {
    const calls: Parameters<AxiosAdapter>[0][] = []
    const payload = { status_code: 0, aweme_detail: { aweme_id: ID, aweme_type: 68, city: '510600', region: 'CN', images: [] } }
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config)
      return { status: 200, statusText: 'OK', config, headers: {}, data: payload }
    }
    const client = createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } })
    const result = await client.douyin.app.webCookieWork({ aweme_id: ID, detail_source: 'app' })
    expect(result).toMatchObject({ success: true, data: payload, meta: { attempts: 1 } })
    expect(calls).toHaveLength(1)
    const request = calls[0]
    const url = new URL(request.url!)
    expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/v1/aweme/detail/')
    expect(url.searchParams.get('aid')).toBe('1128')
    expect(url.searchParams.get('version_code')).toBe('400700')
    expect(url.searchParams.get('version_name')).toBe('40.7.0')
    expect(url.searchParams.get('update_version_code')).toBe('40709900')
    expect(request.headers.get('User-Agent')).toBe(EXPECTED_UA)
    expect(request.headers.get('Cookie')).toBe(COOKIE)
    expect(request.headers.get('Referer')).toBe('https://www.douyin.com/')
    expect(request.headers.has('Origin')).toBe(false)
    expect(url.searchParams.has('a_bogus')).toBe(false)
    for (const key of ['X-Gorgon', 'X-Argus', 'X-Ladon', 'X-Khan']) expect(request.headers.has(key)).toBe(false)
  })
})

describe('App作品详情的HTTP拒绝与200空体分离', () => {
  it.each([
    { status: 403, kind: 'risk', code: 'RISK_CONTROL' },
    { status: 429, kind: 'rate_limit', code: 'RATE_LIMITED' },
    { status: 503, kind: 'unavailable', code: 'PLATFORM_UNAVAILABLE' }
  ])('HTTP$status空体保留$code，仍仅一次请求', async ({ status, kind, code }) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status, statusText: 'Rejected', config, headers: {}, data: '' }
    }
    const result = await createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } }).douyin.app.webCookieWork({
      aweme_id: ID,
      detail_source: 'app'
    })
    expect(result).toMatchObject({ success: false, error: { kind, code, http: { status }, retryable: false }, meta: { attempts: 1 } })
    expect(calls).toBe(1)
  })

  it('HTTP200原文0B仍为EMPTY_RESPONSE，不伪造过期/不存在或重试', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status: 200, statusText: 'OK', config, headers: { 'content-length': '0' }, data: '' }
    }
    const result = await createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } }).douyin.app.webCookieWork({
      aweme_id: ID,
      detail_source: 'app'
    })
    expect(result).toMatchObject({
      success: false,
      error: { kind: 'parse', code: 'EMPTY_RESPONSE', http: { status: 200 }, retryable: false },
      meta: { attempts: 1 }
    })
    expect(calls).toBe(1)
  })
})

describe('游客真App详情的安全过滤诊断', () => {
  it('同作品story_25_filter保留原token和HTTP，但不保存raw或Cookie、不停止其他作品', async () => {
    const calls: string[] = []
    const nextId = '1234567890123456705'
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      calls.push(url.pathname)
      return {
        status: 200,
        statusText: 'OK',
        config,
        headers: url.pathname === '/' ? { 'set-cookie': ['ttwid=guest-diagnostic-marker', 'UIFID_TEMP=guest-uifid'] } : {},
        data:
          url.pathname === '/'
            ? ''
            : url.searchParams.get('aweme_id') === ID
              ? { status_code: 0, filter_detail: { aweme_id: ID, filter_reason: 'story_25_filter' }, private_secret: 'never-export-marker' }
              : { status_code: 0, aweme_detail: { aweme_id: nextId, city: '510600' } }
      }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = await guest.webCookieWork({ aweme_id: ID })
    expect(result).toMatchObject({
      success: false,
      message: expect.stringContaining('story_25_filter'),
      error: {
        kind: 'forbidden',
        code: 'CONTENT_FILTERED',
        retryable: false,
        http: { status: 200 },
        platform: { code: 0, message: 'story_25_filter' }
      },
      meta: { attempts: 2 }
    })
    expect(result.error).not.toHaveProperty('raw')
    expect(JSON.stringify(result)).not.toMatch(/never-export-marker|guest-diagnostic-marker|guest-uifid/)
    expect(result.message).not.toMatch(/过期|TTL|不存在/)
    expect(guest.status().stopped).toBe(false)
    expect(await guest.webCookieWork({ aweme_id: nextId })).toMatchObject({
      success: true,
      data: { aweme_detail: { aweme_id: nextId, city: '510600' } },
      meta: { attempts: 1 }
    })
    expect(calls).toEqual(['/', '/aweme/v1/aweme/detail/', '/aweme/v1/aweme/detail/'])
  })
})

describe('游客过滤诊断的安全边界', () => {
  it.each([
    { label: '其它作品', filterId: '1', reason: 'status_exceeded_25_story_ttl' },
    { label: '缺作品ID', filterId: undefined, reason: 'status_exceeded_25_story_ttl' },
    { label: '不安全数值ID', filterId: Number.MAX_SAFE_INTEGER + 1, reason: 'status_exceeded_25_story_ttl' },
    { label: '含控制字符', filterId: ID, reason: 'secret\r\nheader' },
    { label: '超长token', filterId: ID, reason: 'x'.repeat(161) }
  ])('$label不将过滤原文带入公开信封', async ({ filterId, reason }) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const home = new URL(config.url!).pathname === '/'
      return {
        status: 200,
        statusText: 'OK',
        config,
        headers: home ? { 'set-cookie': ['ttwid=offline-guest', 'UIFID_TEMP=offline-uifid'] } : {},
        data: home ? '' : { status_code: 0, filter_detail: { aweme_id: filterId, filter_reason: reason }, secret: 'private-marker' }
      }
    }
    const result = await createClient({ request: { adapter } }).douyin.web.guest.webCookieWork({ aweme_id: ID })
    expect(result.success).toBe(false)
    expect(result.error?.platform?.message).toBeUndefined()
    expect(result.error).not.toHaveProperty('raw')
    expect(JSON.stringify(result)).not.toContain(reason)
    expect(JSON.stringify(result)).not.toMatch(/private-marker|offline-guest|offline-uifid/)
    expect(calls).toBe(2)
  })

  it('并发提交也串行执行：后一作品无合法token时不继承前一作品原因', async () => {
    const secondId = '1234567890123456705'
    const ids: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      const home = url.pathname === '/'
      const id = url.searchParams.get('aweme_id')
      if (id) ids.push(id)
      return {
        status: 200,
        statusText: 'OK',
        config,
        headers: home ? { 'set-cookie': ['ttwid=offline-guest', 'UIFID_TEMP=offline-uifid'] } : {},
        data: home
          ? ''
          : { status_code: 0, filter_detail: { aweme_id: id, filter_reason: id === ID ? 'story_25_filter' : 'x'.repeat(161) } }
      }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const [first, second] = await Promise.all([guest.webCookieWork({ aweme_id: ID }), guest.webCookieWork({ aweme_id: secondId })])
    expect(first.error?.platform?.message).toBe('story_25_filter')
    expect(second.error?.platform?.message).toBeUndefined()
    expect(second.message).not.toContain('story_25_filter')
    expect(ids).toEqual([ID, secondId])
    expect(guest.status().stopped).toBe(false)
  })
})
