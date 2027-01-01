import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const id = '1234567890123456789'
const response = (config: Parameters<AxiosAdapter>[0], data: unknown, headers = {}) => ({
  config,
  data,
  headers,
  status: 200,
  statusText: 'OK'
})

describe('Web-App发布地不能用普通网页加App参数代替', () => {
  it.each(['web-cookie', 'web-guest'] as const)('%s默认使用真实App详情并保留作品city', async (source) => {
    const calls: URL[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      calls.push(url)
      if (url.pathname === '/') return response(config, '', { 'set-cookie': ['ttwid=guest-fixture', 'UIFID_TEMP=guest-uifid'] })
      expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/v1/aweme/detail/')
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('version_code')).toBe('400700')
      expect(url.searchParams.has('a_bogus')).toBe(false)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.has('Origin')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      expect(String(config.headers.get('User-Agent'))).toContain('com.ss.android.ugc.aweme/400700')
      return response(config, { status_code: 0, aweme_detail: { aweme_id: id, city: '510600', region: 'CN', ip_attribution: '四川' } })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=account-fixture' } }, request: { adapter } })
    const result =
      source === 'web-guest'
        ? await client.douyin.web.guest.webCookieWork({ aweme_id: id })
        : await client.douyin.app.webCookieWork({ aweme_id: id })
    expect(result).toMatchObject({ success: true, data: { aweme_detail: { city: '510600' } } })
    expect(calls.filter((url) => url.pathname !== '/')).toHaveLength(1)
  })
})
