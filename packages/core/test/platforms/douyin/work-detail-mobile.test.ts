import { webMobileWorkDetailRequest } from 'amagi/platforms/douyin/web/workDetailMode'
import { describe, expect, it } from 'vitest'

// This tests request construction, not universal availability of the upstream service.
describe('webMobileWorkDetailRequest', () => {
  it('constructs the complete mobile-UA Web6383 request before SDK signing', () => {
    const spec = webMobileWorkDetailRequest('7715663111840524175')
    const url = new URL(spec.url)
    expect(spec.method).toBe('GET')
    expect(url.origin + url.pathname).toBe('https://www.douyin.com/aweme/v1/web/aweme/detail/')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      aweme_id: '7715663111840524175',
      aid: '6383',
      device_platform: 'webapp',
      version_code: '190500',
      version_name: '19.5.0',
      request_source: '600',
      origin_type: 'video_page'
    })
    for (const key of ['app_name', 'device_type', 'device_brand']) expect(url.searchParams.has(key)).toBe(false)
    expect(spec.headers).toEqual({
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
      Referer: 'https://www.douyin.com/'
    })
    expect(spec.complete).toBe(true)
    expect(spec.responseType).toBe('json')
  })

  it('adds only an explicitly supplied Web cookie, without changing subsequent anonymous requests', () => {
    const authenticated = webMobileWorkDetailRequest('7715663111840524175', 'sessionid=test-only')
    expect(authenticated.headers).toMatchObject({ Cookie: 'sessionid=test-only' })
    expect(webMobileWorkDetailRequest('7715663111840524175').headers).not.toHaveProperty('Cookie')
    expect(webMobileWorkDetailRequest('7715663111840524175', '').headers).not.toHaveProperty('Cookie')
  })

  it('does not splice an ID into query parameters', () => {
    const url = new URL(webMobileWorkDetailRequest('1&aid=6383').url)
    expect(url.searchParams.get('aweme_id')).toBe('1&aid=6383')
    expect(url.searchParams.get('aid')).toBe('6383')
  })
})

import { createClient } from 'amagi/client/createClient'
import { createDouyinApiUrls } from 'amagi/platforms/douyin/web/api'
import type { AxiosAdapter } from 'axios'

it('自动识别作品详情公开名称为 work，不使用旧 fetcher 的 parseWork', () => {
  const web = createClient().douyin.web
  expect(web.work).toBeTypeOf('function')
  expect(web).not.toHaveProperty('parseWork')
})

it.each(['work', 'videoWork', 'imageAlbumWork', 'slidesWork', 'textWork'] as const)(
  '%s 移动UA走Web6383签名，身份与实际发送Cookie一致',
  async (method) => {
    const requested: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      requested.push(config.url!)
      const q = new URL(config.url!).searchParams
      expect(q.get('aid')).toBe('6383')
      expect(q.get('version_code')).toBe('190500')
      for (const key of ['a_bogus', 'msToken', 'verifyFp', 'fp', 'request_source', 'origin_type', 'x-secsdk-web-signature'])
        expect(q.has(key)).toBe(true)
      expect(q.has('X-Bogus')).toBe(false)
      expect(q.has('webid')).toBe(false)
      expect(config.headers.get('User-Agent')).toContain('Android 13')
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { status_code: 0, aweme_detail: { aweme_id: 'work', is_story: 1, is_25_story: 1, ip_attribution: '广东', city: '441900' } }
      }
    }
    const client = createClient({
      douyin: { web: { cookie: 'ttwid=fixture; UIFID_TEMP=fixture-device; sessionid=fixture' } },
      request: { adapter }
    })
    const result = await client.douyin.web[method]({ aweme_id: 'work', request_mode: 'web-mobile' })
    expect(result.success).toBe(true)
    expect(requested).toHaveLength(1)
    if (result.success) expect(result.data.aweme_detail?.aweme_id).toBe('work')
  }
)

it('显式普通模式与默认 URL 逐字节相同，移动构造与独立已验证组合一致', () => {
  const api = createDouyinApiUrls('desktop-ua')
  expect(api.getWorkDetail({ aweme_id: 'work', request_mode: 'web' })).toBe(api.getWorkDetail({ aweme_id: 'work' }))
  expect(api.getWorkDetail({ aweme_id: 'work', request_mode: 'web-mobile' })).toBe(webMobileWorkDetailRequest('work').url)
})

it.each(['work', 'videoWork', 'imageAlbumWork', 'slidesWork', 'textWork'] as const)(
  '%s 移动详情status0空数据不假成功且不重试',
  async (method) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status: 200, statusText: 'OK', headers: {}, config, data: { status_code: 0, extra: {}, log_pb: {} } }
    }
    const result = await createClient({ request: { adapter } }).douyin.web[method]({ aweme_id: '1', request_mode: 'web-mobile' })
    expect(result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
    expect(calls).toBe(1)
  }
)
it('移动详情ID不匹配也失败，不伪装目标作品', async () => {
  const adapter: AxiosAdapter = async (config) => ({
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data: { status_code: 0, aweme_detail: { aweme_id: 'other' } }
  })
  const result = await createClient({ request: { adapter } }).douyin.web.work({ aweme_id: '1', request_mode: 'web-mobile' })
  expect(result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
})
