import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const AWEME_ID = '7713272565683157491'
const WEB_COOKIE = 'sessionid=fixture; ttwid=fixture'
const DETAIL = { status_code: 0, aweme_detail: { aweme_id: AWEME_ID, is_story: 1, is_25_story: 1 } }

// Offline transport fixtures verify the explicit legacy App contract, not upstream story availability.
describe('Web Cookie work detail with explicit legacy App source', () => {
  it('uses detail_source app with the bound Web Cookie and exact unsigned 40.7.0 App request', async () => {
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      const url = new URL(config.url!)
      expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/v1/aweme/detail/')
      expect(Object.fromEntries(url.searchParams)).toEqual({
        aweme_id: AWEME_ID,
        aid: '1128',
        app_name: 'aweme',
        version_code: '400700',
        version_name: '40.7.0',
        update_version_code: '40709900',
        device_platform: 'android',
        os: 'android',
        os_version: '13',
        channel: 'googleplay',
        device_type: 'SM-G998B',
        device_brand: 'samsung',
        language: 'zh',
        region: 'CN'
      })
      expect(config.headers.get('User-Agent')).toBe(
        'com.ss.android.ugc.aweme/400700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'
      )
      expect(config.headers.get('Cookie')).toBe(WEB_COOKIE)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.get('Accept')).toBe('application/json, text/plain, */*')
      for (const header of ['Origin', 'X-Khan', 'X-Gorgon', 'X-Argus', 'X-Ladon']) {
        expect(config.headers.get(header)).toBeUndefined()
      }
      expect(config.params).toBeUndefined()
      expect(config.auth).toBeUndefined()
      expect(config.timeout).toBe(23000)
      return { status: 200, statusText: 'OK', headers: {}, config, data: DETAIL }
    }
    const client = createClient({
      douyin: { web: { cookie: WEB_COOKIE } },
      request: {
        adapter,
        headers: { 'User-Agent': 'desktop-injected', Origin: 'https://example.test', 'X-Khan': 'injected' },
        params: { aid: '6383', device_id: 'injected' },
        auth: { username: 'injected', password: 'fixture-only' }
      }
    })
    const result = await client.douyin.app.webCookieWork({ aweme_id: AWEME_ID, detail_source: 'app' }, { timeout: 23000 })
    expect(result).toMatchObject({ success: true, data: DETAIL, meta: { endpoint: 'douyin.appWebCookieWork', attempts: 1 } })
    expect(urls).toHaveLength(1)
  })
})
