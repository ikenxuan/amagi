import { createClient } from 'amagi/client/createClient'
import { createDouyinApiUrls } from 'amagi/platforms/douyin/web/api'
import { normalizeDouyinCookie } from 'amagi/platforms/douyin/web/cookie'
import { douyinSign } from 'amagi/platforms/douyin/web/sign'
import { WEB_MOBILE_WORK_UA } from 'amagi/platforms/douyin/web/workDetailMode'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it, vi } from 'vitest'

const identity = 'ttwid=fixture; UIFID_TEMP=fixture-device; sessionid=fixture-account'
const methods = ['work', 'videoWork', 'imageAlbumWork', 'slidesWork', 'textWork'] as const

describe('移动UA属于Web6383请求，游客与登录态保留独立身份', () => {
  it.each(methods)('%s 移动模式使用发送UA签Web参数，不走1128裸详情', async (method) => {
    const ab = vi.spyOn(douyinSign, 'AB').mockReturnValue('fixture-ab')
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const url = new URL(config.url!)
      expect(url.searchParams.get('aid')).toBe('6383')
      expect(url.searchParams.get('device_platform')).toBe('webapp')
      expect(url.searchParams.get('request_source')).toBe('600')
      expect(url.searchParams.get('origin_type')).toBe('video_page')
      expect(url.searchParams.get('app_name')).toBeNull()
      expect(url.searchParams.get('a_bogus')).toBe('fixture-ab')
      expect(url.searchParams.has('x-secsdk-web-signature')).toBe(true)
      expect(config.headers.get('User-Agent')).toBe(WEB_MOBILE_WORK_UA)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Authorization')).toBeUndefined()
      expect(config.headers.get('Cookie')).toBe(normalizeDouyinCookie(identity).cookie)
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { status_code: 0, aweme_detail: { aweme_id: 'fixture', is_aigc_media: true } }
      }
    }
    const client = createClient({
      douyin: { web: { cookie: identity } },
      request: { adapter, headers: { 'User-Agent': 'desktop-fixture', Origin: 'https://wrong.test', Authorization: 'must-not-leak' } }
    })
    const result = await client.douyin.web[method]({ aweme_id: 'fixture', request_mode: 'web-mobile' })
    expect(result.success).toBe(true)
    expect(calls).toBe(1)
    expect(ab).toHaveBeenCalledWith(expect.any(String), WEB_MOBILE_WORK_UA, {
      browserInfo: '360|715|360|800|360|800|360|800|Linux armv8l'
    })
  })
  it.each(['comments', 'commentReplies'] as const)('%s 使用Web6383参数和同UA签名，评论与回复都不铸造或重试', async (method) => {
    const ab = vi.spyOn(douyinSign, 'AB').mockReturnValue('fixture-ab')
    const xb = vi.spyOn(douyinSign, 'XB').mockReturnValue('fixture-xb')
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const url = new URL(config.url!)
      expect(url.searchParams.get('aid')).toBe('6383')
      expect(url.searchParams.get('device_platform')).toBe('webapp')
      expect(url.searchParams.get('device_type')).toBeNull()
      expect(config.headers.get('User-Agent')).toBe(WEB_MOBILE_WORK_UA)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Cookie')).toBe(normalizeDouyinCookie(identity).cookie)
      expect(url.searchParams.get(method === 'comments' ? 'a_bogus' : 'X-Bogus')).toBe(method === 'comments' ? 'fixture-ab' : 'fixture-xb')
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          status_code: 0,
          comments: [
            {
              cid: 'fixture',
              is_ai_image: true,
              image_list: [{ is_ai_image: true, ai_source_type: 1, ai_url: 'https://example.test/info' }]
            }
          ],
          has_more: 0,
          cursor: 50
        }
      }
    }
    const client = createClient({ douyin: { web: { cookie: identity } }, request: { adapter } })
    const result =
      method === 'comments'
        ? await client.douyin.web.comments({ aweme_id: 'fixture', request_mode: 'web-mobile', number: 1 })
        : await client.douyin.web.commentReplies({ aweme_id: 'fixture', comment_id: 'parent', request_mode: 'web-mobile', number: 1 })
    expect(result.success).toBe(true)
    expect(calls).toBe(1)
    expect(method === 'comments' ? ab : xb).toHaveBeenCalledWith(expect.any(String), WEB_MOBILE_WORK_UA)
  })
  it('纯构造与旧成功Web参数一致，默认请求保持原字节且不泄漏移动模式', () => {
    const api = createDouyinApiUrls(WEB_MOBILE_WORK_UA)
    const mobile = new URL(api.getWorkDetail({ aweme_id: 'fixture', request_mode: 'web-mobile' }))
    const ordinary = new URL(api.getWorkDetail({ aweme_id: 'fixture', request_mode: 'web' }))
    expect(mobile.searchParams.get('platform')).toBe('Android')
    expect(mobile.searchParams.get('os_name')).toBe('Android')
    expect(mobile.searchParams.has('pc_libra_divert')).toBe(false)
    expect(ordinary.searchParams.get('platform')).toBe('PC')
    expect(ordinary.searchParams.get('browser_platform')).toBe('Win32')
    expect(api.getWorkDetail({ aweme_id: 'fixture', request_mode: 'web' })).toBe(api.getWorkDetail({ aweme_id: 'fixture' }))
    expect(api.getComments({ aweme_id: 'fixture', request_mode: 'web-mobile' })).toBe(api.getComments({ aweme_id: 'fixture' }))
  })
  it.each([403, 429])('移动评论HTTP%s只发一次，保持失败不切身份', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status, statusText: 'Rejected', headers: {}, config, data: 'Blocked by ArgusSecurityPlugin' }
    }
    const result = await createClient({ douyin: { web: { cookie: identity } }, request: { adapter } }).douyin.web.comments({
      aweme_id: 'fixture',
      request_mode: 'web-mobile'
    })
    expect(result.success).toBe(false)
    expect(calls).toBe(1)
  })
})
