import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '1234567890123456704'
const COOKIE = 'ttwid=offline-only; sessionid=offline-account-marker'
const UA = 'com.ss.android.ugc.aweme/380700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014)'
const QUERY = {
  aweme_id: ID,
  aid: '1128',
  app_name: 'aweme',
  version_code: '380700',
  version_name: '38.7.0',
  device_platform: 'android',
  os: 'android',
  os_version: '13',
  channel: 'googleplay',
  device_type: 'SM-G998B',
  device_brand: 'samsung',
  language: 'zh',
  region: 'CN'
}

describe('WebCK日常显式历史合同：请求起点选择，不失败轮换', () => {
  it('story38真实App详情保留历史query和UA，不发Referer/Origin/更新参数或签名', async () => {
    const requests: Parameters<AxiosAdapter>[0][] = []
    const data = {
      status_code: 0,
      aweme_detail: { aweme_id: ID, aweme_type: 68, is_story: 1, images: [{ url_list: ['https://fixture.invalid/photo.jpg'] }] }
    }
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      return { status: 200, statusText: 'OK', config, headers: {}, data }
    }
    const params = { aweme_id: ID, detail_source: 'app', detail_profile: 'story38' } as const
    const result = await createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } }).douyin.app.webCookieWork(params)
    expect(result).toMatchObject({ success: true, data })
    expect(requests).toHaveLength(1)
    const request = requests[0]
    const url = new URL(request.url!)
    expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/v1/aweme/detail/')
    expect(Object.fromEntries(url.searchParams)).toEqual(QUERY)
    expect(request.headers.get('User-Agent')).toBe(UA)
    expect(request.headers.get('Cookie')).toBe(COOKIE)
    expect(request.headers.get('Referer')).toBeUndefined()
    expect(request.headers.get('Origin')).toBeUndefined()
    for (const key of ['X-Gorgon', 'X-Argus', 'X-Ladon', 'X-Khan']) expect(request.headers.has(key)).toBe(false)
  })
})

describe('显式历史合同失败不可自动降级或混入游客', () => {
  it('story38与web来源冲突在本地拒绝，不发HTTP', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status: 200, statusText: 'OK', config, headers: {}, data: {} }
    }
    const client = createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } })
    expect(await client.douyin.app.webCookieWork({ aweme_id: ID, detail_source: 'web', detail_profile: 'story38' })).toMatchObject({
      success: false,
      error: { code: 'PARAM_INVALID' },
      meta: { attempts: 0 }
    })
    expect(calls).toBe(0)
  })

  it.each([200, 403, 429])('story38 HTTP%s失败只发1次，保留HTTP和原始错误', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status, statusText: 'Empty', config, headers: {}, data: '' }
    }
    const client = createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } })
    const result = await client.douyin.app.webCookieWork({ aweme_id: ID, detail_source: 'app', detail_profile: 'story38' })
    expect(result).toMatchObject({ success: false, error: { http: { status }, retryable: false }, meta: { attempts: 1 } })
    if (!result.success && status === 200) expect(result.error.code).toBe('EMPTY_RESPONSE')
    expect(calls).toBe(1)
  })

  it('guest不能启动需要登录WebCK的story38合同，零初始化', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status: 200, statusText: 'OK', config, headers: {}, data: '' }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    // 运行时非法输入通过Reflect交给公开入口，不使用any放宽最终公开类型。
    const result = await Reflect.apply(guest.webCookieWork, guest, [{ aweme_id: ID, detail_source: 'app', detail_profile: 'story38' }])
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
    expect(calls).toBe(0)
  })
})
