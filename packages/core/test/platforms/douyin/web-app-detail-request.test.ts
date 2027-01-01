import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const id = '1234567890123456789'
const appUa =
  'com.ss.android.ugc.aweme/40709900 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'
const data = {
  status_code: 0,
  aweme_detail: {
    aweme_id: id,
    aweme_type: 0,
    ip_attribution: '广东',
    region: '',
    author: { nickname: '示例作者' },
    video: {
      play_addr: { url_list: ['https://example.test/video.mp4'] },
      bit_rate: [{ play_addr: { url_list: ['https://example.test/video.mp4'] } }]
    }
  }
}
const response = (config: Parameters<AxiosAdapter>[0], body: unknown, headers = {}) => ({
  config,
  data: body,
  headers,
  status: 200,
  statusText: 'OK'
})

describe('显式网页媒体请求保留签名，不冒充真实Web-App发布地或重放App', () => {
  it('游客网页初始化后同身份一次拿到视频，App URL空体不作为降级重试入口', async () => {
    const requests: Array<{ url: URL; cookie: unknown; ua: unknown }> = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      requests.push({ url, cookie: config.headers.get('Cookie'), ua: config.headers.get('User-Agent') })
      if (url.pathname === '/') {
        return response(config, '', { 'set-cookie': ['ttwid=anonymous-fixture', 'UIFID_TEMP=guest-uifid', 'sessionid=not-an-account'] })
      }
      // 复现旧请求在App免签地址收到空体，真实可用组合是网页URL + App参数 + 同UA Web签名。
      if (url.hostname === 'aweme.snssdk.com') return response(config, '')
      expect(url.origin + url.pathname).toBe('https://www.douyin.com/aweme/v1/web/aweme/detail/')
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('version_code')).toBe('400700')
      expect(url.searchParams.get('device_platform')).toBe('android')
      expect(url.searchParams.has('a_bogus')).toBe(true)
      expect(url.searchParams.has('msToken')).toBe(true)
      expect(config.headers.get('User-Agent')).toBe(appUa)
      expect(config.headers.get('Cookie')).toBe('ttwid=anonymous-fixture; UIFID_TEMP=guest-uifid')
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.has('Origin')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      return response(config, data)
    }
    const guest = createClient({ request: { adapter }, douyin: { web: { cookie: 'sessionid=account-must-not-leak' } } }).douyin.web.guest
    const result = await guest.webCookieWork({ aweme_id: id, detail_source: 'web' })
    expect(result).toMatchObject({ success: true, data })
    expect(guest.status().stopped).toBe(false)
    expect(requests).toHaveLength(2)
    expect(requests.filter(({ url }) => url.hostname === 'aweme.snssdk.com')).toHaveLength(0)
  })
})
