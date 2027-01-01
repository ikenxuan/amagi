import { createClient } from 'amagi/client/createClient'
import { resolveDouyinWork } from 'amagi/platforms/douyin/resolve-work'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const id = '1234567890123456789'
const webCookie = 'sessionid=web-fixture; ttwid=web-identity; UIFID_TEMP=web-uifid; UIFID=web-uifid'
const workUa =
  'com.ss.android.ugc.aweme/400700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'
const appUa =
  'com.ss.android.ugc.aweme/40709900 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'
const response = (config: Parameters<AxiosAdapter>[0], data: unknown, status = 200, headers = {}) => ({
  config,
  data,
  status,
  statusText: 'OK',
  headers
})

describe('Web-App 评论使用网页身份，不注册原生 App', () => {
  it.each(['comments', 'commentReplies'] as const)('%s保留多张图与AI原值，实际使用App UA和同一网页Cookie签名', async (method) => {
    const calls: string[] = []
    const images = [
      { origin_url: { url_list: ['https://example.test/one.jpg'] }, is_ai_image: false },
      {
        origin_url: { url_list: ['https://example.test/two.jpg'] },
        is_ai_image: true,
        ai_source_type: 0,
        ai_url: { uri: 'fixture', url_list: ['https://example.test/ai.jpg'], width: 100, height: 100 }
      }
    ]
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      calls.push(url.pathname)
      expect(url.hostname).toBe('www.douyin.com')
      expect(config.headers.get('User-Agent')).toBe(appUa)
      expect(config.headers.get('Cookie')).toBe(webCookie)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.has('Origin')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('version_code')).toBe('400700')
      expect(url.searchParams.get('device_platform')).toBe('android')
      expect(url.searchParams.has('a_bogus')).toBe(true)
      expect(url.searchParams.has('X-Bogus')).toBe(false)
      return response(config, { status_code: 0, comments: [{ cid: '1', image_list: images, is_ai_image: true }], has_more: 0, cursor: 0 })
    }
    const client = createClient({ douyin: { web: { cookie: webCookie } }, request: { adapter } })
    const params = { aweme_id: id, comment_id: '2', number: 1, request_mode: 'web-app' as const }
    const result = await client.douyin.web[method](params)
    expect(result).toMatchObject({ success: true, data: { comments: [{ image_list: images, is_ai_image: true }] } })
    expect(calls).toHaveLength(1)
  })

  it.each([403, 429])('Web-App评论HTTP%s只一次，不换身份或App接口', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return response(config, {}, status)
    }
    const result = await createClient({ douyin: { web: { cookie: webCookie } }, request: { adapter } }).douyin.web.comments({
      aweme_id: id,
      request_mode: 'web-app'
    })
    expect(result).toMatchObject({ success: false, error: { http: { status } } })
    expect(calls).toBe(1)
  })
})

describe('高层作品解析显式 Web-App 来源', () => {
  it.each(
    (['web-cookie', 'web-guest'] as const).flatMap((webAppSource) => [
      { webAppSource, media: '视频', aweme_type: 0, images: null },
      { webAppSource, media: '图集', aweme_type: 68, images: [{ url_list: ['https://example.test/image.jpg'] }] },
      {
        webAppSource,
        media: '实况图集',
        aweme_type: 68,
        images: [{ url_list: ['https://example.test/image.jpg'], video: { play_addr: { url_list: ['https://example.test/live.mp4'] } } }]
      },
      { webAppSource, media: '动态图片图集', aweme_type: 68, images: [{ url_list: ['https://example.test/animated.webp'] }] }
    ])
  )('$webAppSource 保留 $media 的真实Web-App发布地与原媒体，不合并网页来源', async ({ webAppSource, aweme_type, images }) => {
    const raw = {
      status_code: 0,
      aweme_detail: {
        aweme_id: id,
        aweme_type,
        region: 'CN',
        city: '510600',
        province: '四川省',
        ip_attribution: '四川',
        author: { city: '000000', ip_location: 'IP属地：示例作者地区' },
        music: { id, id_str: id, play_url: { url_list: ['https://example.test/music.mp3'] } },
        video: {
          play_addr: { url_list: ['https://example.test/video.mp4'] },
          animated_cover: { url_list: ['https://example.test/animated.webp'] },
          dynamic_cover: { url_list: ['https://example.test/dynamic.webp'] }
        },
        images
      }
    }
    const paths: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      paths.push(url.pathname)
      if (url.pathname === '/') {
        expect(config.headers.get('Cookie')).toBeUndefined()
        return response(config, '', 200, { 'set-cookie': ['ttwid=guest-fixture', 'UIFID_TEMP=guest-uifid'] })
      }
      expect(url.hostname).toBe('aweme.snssdk.com')
      expect(url.pathname).toBe('/aweme/v1/aweme/detail/')
      expect(config.headers.get('User-Agent')).toBe(workUa)
      expect(config.headers.get('Cookie')).toBe(webAppSource === 'web-cookie' ? webCookie : 'ttwid=guest-fixture; UIFID_TEMP=guest-uifid')
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.has('Origin')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      expect(url.searchParams.get('aweme_id')).toBe(id)
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('version_code')).toBe('400700')
      expect(url.searchParams.get('device_platform')).toBe('android')
      expect(url.searchParams.has('a_bogus')).toBe(false)
      expect(url.searchParams.has('X-Bogus')).toBe(false)
      return response(config, raw)
    }
    const client = createClient({ douyin: { web: { cookie: webCookie } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, id, { webAppSource })
    const source = webAppSource === 'web-cookie' ? 'web-cookie-app' : 'guest-web-app'
    expect(result.result.success).toBe(true)
    expect(result.result.data).toEqual(raw)
    expect(result.detail).toEqual(raw.aweme_detail)
    expect(result.detail).toHaveProperty('city', '510600')
    expect(result.detail).not.toHaveProperty('location')
    expect(result.source).toBe(source)
    expect(result.steps).toEqual([{ source, success: true }])
    expect(paths).toEqual(webAppSource === 'web-cookie' ? ['/aweme/v1/aweme/detail/'] : ['/', '/aweme/v1/aweme/detail/'])
  })
})

describe('匿名网页游客复用到Web-App作品与评论', () => {
  it('App详情不安全数值ID即使字符串恰好相等也不能当作同作品', async () => {
    const unsafe = Number.MAX_SAFE_INTEGER + 1
    const adapter: AxiosAdapter = async (config) =>
      new URL(config.url!).pathname === '/'
        ? response(config, '', 200, { 'set-cookie': ['ttwid=guest-web', 'UIFID_TEMP=guest-uifid'] })
        : response(config, { status_code: 0, aweme_detail: { aweme_id: unsafe } })
    const result = await createClient({ request: { adapter } }).douyin.web.guest.webCookieWork({ aweme_id: String(unsafe) })
    expect(result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
  })

  it('回复空体失败后不重新初始化或换Cookie请求作品', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return new URL(config.url!).pathname === '/'
        ? response(config, '', 200, { 'set-cookie': ['ttwid=guest-web', 'UIFID_TEMP=guest-uifid'] })
        : response(config, '')
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = await guest.commentReplies({ aweme_id: id, comment_id: 'root', request_mode: 'web-app' })
    expect(result).toMatchObject({ success: false, error: { code: 'EMPTY_RESPONSE' } })
    expect(guest.status().stopped).toBe(true)
    expect(await guest.webCookieWork({ aweme_id: id })).toMatchObject({ success: false, meta: { attempts: 0 } })
    expect(calls).toBe(2)
  })

  it('同一次真实bootstrap身份发送App UA作品与Web-App评论，不继承账户Cookie', async () => {
    const paths: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      paths.push(url.pathname)
      if (url.pathname === '/') {
        expect(config.headers.get('Cookie')).toBeUndefined()
        return response(config, '', 200, { 'set-cookie': ['ttwid=guest-web', 'UIFID_TEMP=guest-uifid', 'sessionid=do-not-inherit'] })
      }
      expect(config.headers.get('User-Agent')).toBe(url.hostname === 'aweme.snssdk.com' ? workUa : appUa)
      expect(config.headers.get('Cookie')).toBe('ttwid=guest-web; UIFID_TEMP=guest-uifid')
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.has('Origin')).toBe(false)
      expect(config.headers.has('Authorization')).toBe(false)
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('version_code')).toBe('400700')
      expect(url.searchParams.get('device_platform')).toBe('android')
      expect(url.searchParams.has('X-Bogus')).toBe(false)
      if (url.hostname === 'aweme.snssdk.com') {
        expect(url.pathname).toBe('/aweme/v1/aweme/detail/')
        expect(url.searchParams.has('a_bogus')).toBe(false)
        return response(config, { status_code: 0, aweme_detail: { aweme_id: id, region: 'CN', city: '510600', ip_attribution: '四川' } })
      }
      expect(url.hostname).toBe('www.douyin.com')
      expect(url.searchParams.get('a_bogus')).toEqual(expect.any(String))
      expect(url.searchParams.get('a_bogus')).not.toBe('')
      expect(url.pathname).toBe('/aweme/v1/web/comment/list/')
      return response(config, { status_code: 0, comments: [], has_more: 0, cursor: 0 })
    }
    const guest = createClient({ douyin: { web: { cookie: 'sessionid=account' } }, request: { adapter } }).douyin.web.guest
    const work = await guest.webCookieWork({ aweme_id: id })
    expect(work).toMatchObject({ success: true, data: { aweme_detail: { region: 'CN', city: '510600', ip_attribution: '四川' } } })
    expect(work.data?.aweme_detail).toHaveProperty('city', '510600')
    expect(await guest.comments({ aweme_id: id, request_mode: 'web-app' })).toMatchObject({ success: true })
    expect(paths).toEqual(['/', '/aweme/v1/aweme/detail/', '/aweme/v1/web/comment/list/'])
  })
})

describe('Web-App 单作品过滤不影响同一游客的其他作品', () => {
  it.each([
    ['base_charge_limit_source', 'SOURCE_RESTRICTED'],
    ['fixture_content_filter', 'CONTENT_FILTERED']
  ])('%s只返回当前作品的%s', async (filter_reason, code) => {
    const nextId = '9876543210987654321'
    const requested: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      if (url.pathname === '/') return response(config, '', 200, { 'set-cookie': ['ttwid=guest-fixture', 'UIFID_TEMP=guest-uifid'] })
      const awemeId = url.searchParams.get('aweme_id')!
      requested.push(awemeId)
      expect(config.headers.get('Cookie')).toBe('ttwid=guest-fixture; UIFID_TEMP=guest-uifid')
      return response(
        config,
        awemeId === id
          ? { status_code: 0, filter_detail: { aweme_id: id, filter_reason } }
          : { status_code: 0, aweme_detail: { aweme_id: nextId } }
      )
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const filtered = await guest.webCookieWork({ aweme_id: id })
    const next = await guest.webCookieWork({ aweme_id: nextId })
    expect(filtered).toMatchObject({ success: false, error: { code } })
    expect(next).toMatchObject({ success: true, data: { aweme_detail: { aweme_id: nextId } }, meta: { attempts: 1 } })
    expect(requested).toEqual([id, nextId])
    expect(guest.status().stopped).toBe(false)
  })
})
