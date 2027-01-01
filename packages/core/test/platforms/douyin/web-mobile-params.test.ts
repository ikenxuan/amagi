import { createClient } from 'amagi/client/createClient'
import { decode } from 'amagi/platforms/douyin/web/sign/a_bogus'
import { WEB_MOBILE_WORK_UA } from 'amagi/platforms/douyin/web/workDetailMode'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '1234567890123456706'
const COOKIE = 'ttwid=offline-mobile; UIFID_TEMP=offline-mobile-device; sessionid=offline-cookie-marker'

describe('Web移动详情：查询、UA、签名环境使用同一移动预设', () => {
  it('发送Web6383与Android网页参数；a_bogus携带相同屏幕/平台，不混App或Win32', async () => {
    let calls = 0
    let observed: Parameters<AxiosAdapter>[0] | undefined
    const adapter: AxiosAdapter = async (config) => {
      calls++
      observed = config
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { status_code: 0, aweme_detail: { aweme_id: ID, aweme_type: 68, is_story: 1 } }
      }
    }
    const client = createClient({
      douyin: { web: { cookie: COOKIE } },
      request: { adapter, headers: { 'User-Agent': 'desktop-fixture', Authorization: 'must-not-leak', Origin: 'https://wrong.invalid' } }
    })
    expect(await client.douyin.web.work({ aweme_id: ID, request_mode: 'web-mobile', preserve_identity: true })).toMatchObject({
      success: true
    })
    expect(calls).toBe(1)
    expect(observed).toBeDefined()
    const config = observed!
    const url = new URL(config.url!)
    expect(url.origin + url.pathname).toBe('https://www.douyin.com/aweme/v1/web/aweme/detail/')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      aweme_id: ID,
      aid: '6383',
      device_platform: 'webapp',
      version_code: '190500',
      version_name: '19.5.0',
      browser_name: 'Chrome',
      browser_version: '142.0.0.0',
      browser_platform: 'Linux armv8l',
      os_name: 'Android',
      os_version: '13',
      platform: 'Android',
      screen_width: '360',
      screen_height: '800'
    })
    for (const key of ['app_name', 'manifest_version_code', 'device_id', 'iid', 'os_api', 'pc_libra_divert', 'pc_client_type'])
      expect(url.searchParams.has(key)).toBe(false)
    expect(url.search).not.toContain('400700')
    expect(url.search).not.toContain('40709900')
    expect(config.headers.get('User-Agent')).toBe(WEB_MOBILE_WORK_UA)
    expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
    expect(config.headers.get('Origin')).toBeUndefined()
    expect(config.headers.get('Authorization')).toBeUndefined()
    const signed = decode(url.searchParams.get('a_bogus')!)
    expect(signed.browserInfo).toBe('360|715|360|800|360|800|360|800|Linux armv8l')
    expect(url.searchParams.has('x-secsdk-web-signature')).toBe(true)
  })
})

describe('独立游客显式Web移动详情：不偷偷改回Web默认或App', () => {
  it('guest.work web-mobile从起点保留模式，初始化2次后同身份详情1次', async () => {
    const requests: Array<Parameters<AxiosAdapter>[0]> = []
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      const phase = requests.length
      const data = phase <= 2 ? '' : { status_code: 0, aweme_detail: { aweme_id: ID, aweme_type: 68, is_25_story: 1 } }
      const headers =
        phase === 1
          ? { 'set-cookie': ['__ac_nonce=offline-n'] }
          : phase === 2
            ? { 'set-cookie': ['ttwid=offline-t', 'UIFID_TEMP=offline-u'] }
            : {}
      return { status: 200, statusText: 'OK', config, data, headers }
    }
    const client = createClient({
      request: { adapter, headers: { Cookie: 'sessionid=must-not-leak', Authorization: 'must-not-leak', Origin: 'https://wrong.invalid' } }
    })
    const guest = client.douyin.web.guest
    const params = { aweme_id: ID, request_mode: 'web-mobile', preserve_identity: true } as const
    // 变量传入兼容红阶段，不通过as any逃避最终公开类型检查。
    expect(await guest.work(params)).toMatchObject({ success: true, meta: { attempts: 3 } })
    expect(requests).toHaveLength(3)
    const detail = requests[2]
    const query = new URL(detail.url!).searchParams
    expect(query.get('browser_platform')).toBe('Linux armv8l')
    expect(query.get('os_name')).toBe('Android')
    expect(query.get('platform')).toBe('Android')
    expect(query.get('aid')).toBe('6383')
    expect(query.has('app_name')).toBe(false)
    expect(detail.headers.get('User-Agent')).toBe(WEB_MOBILE_WORK_UA)
    expect(detail.headers.get('Cookie')).not.toContain('must-not-leak')
    expect(detail.headers.get('Authorization')).toBeUndefined()
    expect(detail.headers.get('Origin')).toBeUndefined()
    expect(decode(query.get('a_bogus')!).browserInfo).toBe('360|715|360|800|360|800|360|800|Linux armv8l')
    expect(guest.status()).toMatchObject({ initialized: true, stopped: false })
  })
})

describe('移动网页同身份失败边界与默认兼容', () => {
  it.each(['work', 'videoWork', 'imageAlbumWork', 'slidesWork', 'textWork'] as const)(
    '%s保留移动query；账号空200只发1次',
    async (method) => {
      let calls = 0
      const urls: string[] = []
      const adapter: AxiosAdapter = async (config) => {
        calls++
        urls.push(config.url!)
        return { status: 200, statusText: 'OK', config, headers: {}, data: '' }
      }
      const result = await createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } }).douyin.web[method]({
        aweme_id: ID,
        request_mode: 'web-mobile'
      })
      expect(result).toMatchObject({ success: false, error: { code: 'EMPTY_RESPONSE' } })
      expect(calls).toBe(1)
      expect(new URL(urls[0]).searchParams.get('platform')).toBe('Android')
    }
  )

  it.each([200, 403, 429])('游客业务HTTP%s失败后仍停在同身份，不换App或再初始化', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      if (calls === 1) return { status: 200, statusText: 'OK', config, headers: { 'set-cookie': ['__ac_nonce=offline-n'] }, data: '' }
      if (calls === 2)
        return { status: 200, statusText: 'OK', config, headers: { 'set-cookie': ['ttwid=offline-t', 'UIFID_TEMP=offline-u'] }, data: '' }
      return { status, statusText: 'Rejected', config, headers: {}, data: '' }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const params = { aweme_id: ID, request_mode: 'web-mobile', preserve_identity: true } as const
    const first = await guest.work(params)
    expect(first.success).toBe(false)
    expect(calls).toBe(3)
    expect(guest.status().stopped).toBe(true)
    expect((await guest.work(params)).success).toBe(false)
    expect(calls).toBe(3)
  })

  it('默认普通Web仍保留PCquery和签名几何，不被移动预设污染', async () => {
    let sent: Parameters<AxiosAdapter>[0] | undefined
    const adapter: AxiosAdapter = async (config) => {
      sent = config
      return { status: 200, statusText: 'OK', config, headers: {}, data: { status_code: 0, aweme_detail: { aweme_id: ID } } }
    }
    expect(
      (
        await createClient({ douyin: { web: { cookie: COOKIE } }, request: { adapter } }).douyin.web.work({
          aweme_id: ID,
          preserve_identity: true
        })
      ).success
    ).toBe(true)
    const url = new URL(sent!.url!)
    expect(url.searchParams.get('platform')).toBe('PC')
    expect(url.searchParams.get('browser_platform')).toBe('Win32')
    expect(url.searchParams.get('screen_width')).toBe('1920')
    expect(decode(url.searchParams.get('a_bogus')!).browserInfo).toBe('1920|947|1920|1032|1920|1032|1920|1080|Win32')
  })
})

describe('官方platform Android对齐不能让AB退回桌面环境', () => {
  it('使用正确Android query直接签名，移动屏幕几何仍与query对应', async () => {
    const { webMobileWorkDetailRequest, workDetailSign } = await import('amagi/platforms/douyin/web/workDetailMode')
    const { AmagiHeaders } = await import('amagi/contracts/request')
    const built = webMobileWorkDetailRequest(ID, COOKIE)
    const url = new URL(built.url)
    url.searchParams.set('platform', 'Android')
    const context: Parameters<typeof workDetailSign>[1] = {
      clientId: 'offline-platform',
      platform: 'douyin',
      cookie: COOKIE,
      userAgent: WEB_MOBILE_WORK_UA,
      requestConfig: {},
      send: async () => {
        throw new Error('Offline signing test never sends HTTP')
      }
    }
    const signed = await workDetailSign({ ...built, url: url.toString() }, context)
    const params = new URL(signed.url).searchParams
    expect(params.get('platform')).toBe('Android')
    expect(new AmagiHeaders(signed.headers).get('User-Agent')).toBe(WEB_MOBILE_WORK_UA)
    expect(decode(params.get('a_bogus')!).browserInfo).toBe('360|715|360|800|360|800|360|800|Linux armv8l')
  })
})

describe('官方Android分支只适用精确移动Web作品详情', () => {
  it.each([
    { key: 'App详情域与路径', origin: 'https://aweme.snssdk.com', path: '/aweme/v1/aweme/detail/', os: 'Android', ua: WEB_MOBILE_WORK_UA },
    { key: 'Web评论', origin: 'https://www.douyin.com', path: '/aweme/v1/web/comment/list/', os: 'Android', ua: WEB_MOBILE_WORK_UA },
    { key: 'Web原声', origin: 'https://www.douyin.com', path: '/aweme/v1/web/music/detail/', os: 'Android', ua: WEB_MOBILE_WORK_UA },
    { key: '另一个域', origin: 'https://www.iesdouyin.com', path: '/aweme/v1/web/aweme/detail/', os: 'Android', ua: WEB_MOBILE_WORK_UA },
    { key: '不匹配的系统', origin: 'https://www.douyin.com', path: '/aweme/v1/web/aweme/detail/', os: 'Windows', ua: WEB_MOBILE_WORK_UA },
    {
      key: '不匹配的UA',
      origin: 'https://www.douyin.com',
      path: '/aweme/v1/web/aweme/detail/',
      os: 'Android',
      ua: 'Mozilla/5.0 Windows Chrome/142.0.0.0'
    }
  ])('$key不进入移动几何分支', async ({ origin, path, os, ua }) => {
    const { aBogus } = await import('amagi/platforms/douyin/web/sign/steps')
    const url = new URL(origin + path)
    url.search = new URLSearchParams({
      aweme_id: ID,
      aid: '6383',
      platform: 'Android',
      os_name: os,
      screen_width: '360',
      screen_height: '800',
      browser_platform: 'Linux armv8l'
    }).toString()
    const context: Parameters<NonNullable<ReturnType<typeof aBogus>['apply']>>[1] = {
      clientId: 'offline-boundary',
      platform: 'douyin',
      cookie: COOKIE,
      userAgent: ua,
      requestConfig: {},
      send: async () => {
        throw new Error('Offline boundary test cannot send HTTP')
      }
    }
    const signed = await aBogus().apply!({ method: 'GET', url: url.toString(), headers: { 'User-Agent': ua } }, context)
    expect(decode(new URL(signed.url).searchParams.get('a_bogus')!).browserInfo).toBe('1920|947|1920|1032|1920|1032|1920|1080|Win32')
  })
})
