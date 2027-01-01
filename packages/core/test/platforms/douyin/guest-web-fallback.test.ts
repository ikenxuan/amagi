import { createClient } from 'amagi/client/createClient'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '1234567890123456703'
const response = (
  config: Parameters<AxiosAdapter>[0],
  data: unknown,
  status = 200,
  headers: AxiosResponse['headers'] = {}
): AxiosResponse => ({ config, data, status, headers, statusText: 'fixture' })

const fixture = (business: (config: Parameters<AxiosAdapter>[0], index: number) => AxiosResponse | Promise<AxiosResponse>) => {
  const calls: Parameters<AxiosAdapter>[0][] = []
  let index = 0
  const adapter: AxiosAdapter = async (config) => {
    calls.push(config)
    if (config.url === 'https://www.douyin.com/') {
      if (calls.length === 1) return response(config, '', 200, { 'set-cookie': ['__ac_nonce=synthetic-fallback-nonce'] })
      return response(config, '', 200, { 'set-cookie': ['ttwid=synthetic-fallback-guest', 'UIFID_TEMP=synthetic-fallback-uifid'] })
    }
    return business(config, ++index)
  }
  const guest = createClient({ request: { adapter } }).douyin.web.guest
  return { guest, calls }
}

describe('游客 Web-App 显式一次同身份普通 Web 回退', () => {
  it('缺详情200在同串行调用内切普通Web6383签名，九图原始body不合并，attempts含握手', async () => {
    const body = { status_code: 0, aweme_detail: { aweme_id: ID, images: Array.from({ length: 9 }, (_, i) => ({ index: i })) } }
    const { guest, calls } = fixture((config, index) => response(config, index === 1 ? { status_code: 0 } : body))
    const result = await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true } as never)
    expect(result).toMatchObject({
      success: true,
      data: body,
      meta: {
        attempts: 4,
        douyinGuest: { source: 'web', requestedSource: 'web-app', fallback: { from: 'web-app', to: 'web', reason: 'NOT_FOUND' } }
      }
    })
    expect(calls).toHaveLength(4)
    const primary = new URL(calls[2].url!)
    const fallback = new URL(calls[3].url!)
    expect(primary.origin).toBe('https://aweme.snssdk.com')
    expect(primary.searchParams.get('aid')).toBe('1128')
    expect(fallback.origin).toBe('https://www.douyin.com')
    expect(fallback.pathname).toBe('/aweme/v1/web/aweme/detail/')
    expect(fallback.searchParams.get('aid')).toBe('6383')
    expect(fallback.searchParams.has('a_bogus')).toBe(true)
    expect(fallback.searchParams.get('device_platform')).toBe('webapp')
    expect(fallback.searchParams.get('version_code')).toBe('190500')
    expect(fallback.searchParams.get('version_name')).toBe('19.5.0')
    for (const key of ['app_name', 'manifest_version_code', 'device_id', 'iid', 'detail_source', 'detail_profile', 'fallback_to_web'])
      expect(fallback.searchParams.has(key)).toBe(false)
    expect(calls[3].headers.get('Cookie')).toBe(calls[2].headers.get('Cookie'))
    expect(JSON.stringify(result.meta)).not.toMatch(/synthetic-fallback|Cookie|msToken|a_bogus/)
    expect(guest.status().stopped).toBe(false)
  })
})

describe('回退准入与串行边界', () => {
  it.each(['comments', 'commentReplies'] as const)('%s 缺数组回退一次，九图和原始字段保留，不翻页', async (name) => {
    const body = {
      status_code: 0,
      comments: [{ cid: '123', image_list: Array.from({ length: 9 }, (_, index) => ({ index })) }],
      has_more: 1
    }
    const { guest, calls } = fixture((config, index) => response(config, index === 1 ? { status_code: 0 } : body))
    const params = { aweme_id: ID, comment_id: '123', request_mode: 'web-app', fallback_to_web: true, number: 50 } as const
    const result = await (name === 'comments' ? guest.comments(params) : guest.commentReplies(params))
    expect(result).toMatchObject({
      success: true,
      data: body,
      meta: { attempts: 4, douyinGuest: { source: 'web', requestedSource: 'web-app', fallback: { reason: 'EMPTY_RESPONSE' } } }
    })
    expect(calls).toHaveLength(4)
    expect(new URL(calls[2].url!).searchParams.get('aid')).toBe('1128')
    const web = new URL(calls[3].url!)
    expect(web.searchParams.get('aid')).toBe('6383')
    expect(web.searchParams.get('device_platform')).toBe('webapp')
    expect(web.searchParams.has(name === 'comments' ? 'a_bogus' : 'X-Bogus')).toBe(true)
    expect(web.searchParams.has('fallback_to_web')).toBe(false)
    expect(calls[3].headers.get('Cookie')).toBe(calls[2].headers.get('Cookie'))
    expect(guest.status().stopped).toBe(false)
  })

  it.each(['webCookieWork', 'comments', 'commentReplies'] as const)('%s 的 200 空正文属于鉴权失败，不回退', async (name) => {
    const { guest, calls } = fixture((config) => response(config, ''))
    const params = { aweme_id: ID, fallback_to_web: true } as const
    const result = await (name === 'webCookieWork'
      ? guest.webCookieWork(params)
      : guest[name]({ ...params, comment_id: '123', request_mode: 'web-app' }))
    expect(calls).toHaveLength(3)
    expect(result).toMatchObject({ success: false, error: { kind: 'auth', code: 'EMPTY_RESPONSE' }, meta: { attempts: 3 } })
    expect(result.meta.douyinGuest).not.toHaveProperty('fallback')
    expect(guest.status().stopped).toBe(true)
  })

  it.each([{ status_code: 0 }, { status_code: 0, aweme_detail: null }] as const)(
    '缺详情 %j 可回退，初始化后精确两个业务attempts',
    async (empty) => {
      const { guest, calls } = fixture((config, index) =>
        response(config, index === 1 ? empty : { status_code: 0, aweme_detail: { aweme_id: ID } })
      )
      expect(await guest.initialize()).toMatchObject({ success: true, meta: { attempts: 2 } })
      expect(
        await guest.webCookieWork({ aweme_id: ID, detail_source: 'app', detail_profile: 'default', fallback_to_web: true })
      ).toMatchObject({ success: true, meta: { attempts: 2, douyinGuest: { source: 'web' } } })
      expect(calls).toHaveLength(4)
    }
  )

  it.each(['comments', 'commentReplies'] as const)('%s 有效空数组是成功App，不触发无评论回退', async (name) => {
    const { guest, calls } = fixture((config) => response(config, { status_code: 0, comments: [], has_more: 1 }))
    const params = { aweme_id: ID, comment_id: '123', request_mode: 'web-app', fallback_to_web: true } as const
    const result = await (name === 'comments' ? guest.comments(params) : guest.commentReplies(params))
    expect(result).toMatchObject({ success: true, meta: { attempts: 3, douyinGuest: { source: 'web-app', requestedSource: 'web-app' } } })
    expect(calls).toHaveLength(3)
  })

  it.each([
    ['webCookieWork', { aweme_id: ID, fallback_to_web: 'true' }],
    ['webCookieWork', { aweme_id: ID, fallback_to_web: null }],
    ['work', { aweme_id: ID, fallback_to_web: true }],
    ['work', { aweme_id: ID, request_mode: 'web-mobile', fallback_to_web: false }],
    ['music', { music_id: ID, fallback_to_web: true }],
    ['comments', { aweme_id: ID, fallback_to_web: true }],
    ['comments', { aweme_id: ID, request_mode: 'web', fallback_to_web: true }],
    ['commentReplies', { aweme_id: ID, comment_id: '123', request_mode: 'web', fallback_to_web: false }],
    ['webCookieWork', { aweme_id: ID, detail_source: 'web', fallback_to_web: true }],
    ['webCookieWork', { aweme_id: ID, detail_profile: 'story38', fallback_to_web: true }],
    ['webCookieWork', { aweme_id: '', fallback_to_web: true }]
  ] as const)('%s 非法flag/非App/其他方法零请求拒绝 %j', async (name, params) => {
    const { guest, calls } = fixture((config) => response(config, ''))
    const result = await (name === 'webCookieWork'
      ? guest.webCookieWork(params as never)
      : name === 'comments'
        ? guest.comments(params as never)
        : name === 'commentReplies'
          ? guest.commentReplies(params as never)
          : name === 'music'
            ? guest.music(params as never)
            : guest.work(params as never))
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
    expect(calls).toHaveLength(0)
    expect(guest.status().stopped).toBe(false)
  })

  it.each([
    ['', 403, {}, 'EMPTY_RESPONSE'],
    ['', 429, {}, 'EMPTY_RESPONSE'],
    ['', 200, { 'x-tt-verify-passport-decision': '{}' }, 'CAPTCHA_REQUIRED'],
    [{ status_code: 0, verify_center_decision_conf: 'verify_hit' }, 200, {}, 'CAPTCHA_REQUIRED'],
    [{ status_code: 0, status_msg: '请先登录' }, 200, {}, 'LOGIN_REQUIRED'],
    [{ status_code: 0, filter_detail: { aweme_id: ID, filter_reason: 'private_filter' } }, 200, {}, 'PRIVATE'],
    [{ status_code: 0, filter_detail: { aweme_id: ID, filter_reason: 'base_charge_limit_source' } }, 200, {}, 'SOURCE_RESTRICTED'],
    [{ status_code: 0, filter_list: [{ aweme_id: ID, filter_reason: 1 }] }, 200, {}, 'PRIVATE'],
    [{ status_code: 0, aweme_detail: { aweme_id: '999' } }, 200, {}, 'NOT_FOUND'],
    [{ status_code: 0, risk_error: 'deny' }, 200, {}, 'RISK_CONTROL']
  ] as const)('拒绝或wrongID绝不回退 %j %s', async (body, status, headers, code) => {
    const { guest, calls } = fixture((config) => response(config, body, status, headers))
    expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true })).toMatchObject({
      success: false,
      error: { code },
      meta: { attempts: 3, douyinGuest: { source: 'web-app', requestedSource: 'web-app' } }
    })
    expect(calls).toHaveLength(3)
  })
})

describe('原停机规则与同队列调用隔离', () => {
  it('无flag旧App空包停止，后续带flag也不得复活', async () => {
    const { guest, calls } = fixture((config) => response(config, ''))
    expect(await guest.webCookieWork({ aweme_id: ID })).toMatchObject({
      success: false,
      error: { code: 'EMPTY_RESPONSE' },
      meta: { attempts: 3 }
    })
    expect(guest.status().stopped).toBe(true)
    expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true })).toMatchObject({ success: false, meta: { attempts: 0 } })
    expect(calls).toHaveLength(3)
  })

  it('flag=false保留原行为且控制参数不进入URL', async () => {
    const { guest, calls } = fixture((config) => response(config, ''))
    expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: false })).toMatchObject({ success: false, meta: { attempts: 3 } })
    expect(new URL(calls[2].url!).searchParams.has('fallback_to_web')).toBe(false)
    expect(guest.status().stopped).toBe(true)
  })

  it.each(['', { status_code: 0, risk_error: 'deny' }] as const)(
    '回退遇到鉴权或风控 %j 最多两个业务请求并停止所有后续App调用',
    async (body) => {
      const { guest, calls } = fixture((config, index) => response(config, index === 1 ? { status_code: 0 } : body))
      expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true })).toMatchObject({
        success: false,
        meta: { attempts: 4, douyinGuest: { source: 'web', fallback: { reason: 'NOT_FOUND' } } }
      })
      expect(guest.status().stopped).toBe(true)
      expect(await guest.comments({ aweme_id: ID, request_mode: 'web-app', fallback_to_web: true })).toMatchObject({
        success: false,
        meta: { attempts: 0 }
      })
      expect(calls).toHaveLength(4)
    }
  )

  it.each([
    [{ status_code: 0 }, 'NOT_FOUND'],
    [{ status_code: 0, aweme_detail: { aweme_id: '999' } }, 'NOT_FOUND'],
    [{ status_code: 0, filter_detail: { filter_reason: 'private_filter' } }, 'PRIVATE'],
    [{ status_code: 0, filter_detail: { filter_reason: 'base_charge_limit_source' } }, 'SOURCE_RESTRICTED'],
    [{ status_code: 0, filter_detail: { filter_reason: 'other' } }, 'CONTENT_FILTERED']
  ] as const)('回退后资源错误 %j 不再重试，也不阻断另一作品', async (body, code) => {
    const next = { status_code: 0, aweme_detail: { aweme_id: '1234567890123456789' } }
    const { guest, calls } = fixture((config, index) => response(config, index === 1 ? { status_code: 0 } : index === 2 ? body : next))
    expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true })).toMatchObject({
      success: false,
      error: { code },
      meta: { attempts: 4, douyinGuest: { source: 'web', fallback: { reason: 'NOT_FOUND' } } }
    })
    expect(calls).toHaveLength(4)
    expect(guest.status().stopped).toBe(false)
    expect(await guest.work({ aweme_id: next.aweme_detail.aweme_id })).toMatchObject({ success: true, data: next, meta: { attempts: 1 } })
    expect(calls).toHaveLength(5)
  })

  it('App成功及普通Web/mobile成功按实际来源标注，泛型body不变', async () => {
    const body = { status_code: 0, aweme_detail: { aweme_id: ID }, fixture: 'unchanged' }
    const { guest, calls } = fixture((config) => response(config, body))
    expect(await guest.webCookieWork<typeof body>({ aweme_id: ID, fallback_to_web: true })).toMatchObject({
      success: true,
      data: body,
      meta: { attempts: 3, douyinGuest: { source: 'web-app', requestedSource: 'web-app' } }
    })
    expect(await guest.work({ aweme_id: ID })).toMatchObject({ success: true, meta: { attempts: 1, douyinGuest: { source: 'web' } } })
    expect(await guest.work({ aweme_id: ID, request_mode: 'web-mobile' })).toMatchObject({
      success: true,
      meta: { attempts: 1, douyinGuest: { source: 'web-mobile' } }
    })
    expect(calls).toHaveLength(5)
  })

  it('并发调用串行完成primary+fallback后再下个作品，不串filter token或metadata', async () => {
    const events: string[] = []
    const { guest, calls } = fixture(async (config, index) => {
      const url = new URL(config.url!)
      const id = url.searchParams.get('aweme_id')!
      events.push(id + ':' + url.searchParams.get('aid'))
      await Promise.resolve()
      if (index === 1) return response(config, { status_code: 0 })
      if (id === '2') return response(config, { status_code: 0, filter_detail: { aweme_id: id, filter_reason: 'private_filter' } })
      return response(config, { status_code: 0, aweme_detail: { aweme_id: id } })
    })
    const [first, second, third] = await Promise.all([
      guest.webCookieWork({ aweme_id: ID, fallback_to_web: true }),
      guest.webCookieWork({ aweme_id: '2', fallback_to_web: true }),
      guest.webCookieWork({ aweme_id: '3', fallback_to_web: true })
    ])
    expect(first).toMatchObject({ success: true, meta: { attempts: 4, douyinGuest: { source: 'web' } } })
    expect(second).toMatchObject({ success: false, error: { code: 'PRIVATE' }, meta: { attempts: 1, douyinGuest: { source: 'web-app' } } })
    expect(third).toMatchObject({ success: true, meta: { attempts: 1, douyinGuest: { source: 'web-app' } } })
    expect(JSON.stringify(third)).not.toContain('private_filter')
    expect(events).toEqual([ID + ':1128', ID + ':6383', '2:1128', '3:1128'])
    expect(calls).toHaveLength(6)
  })

  it('初始化拒绝时零业务请求，不进行fallback', async () => {
    let attempts = 0
    const adapter: AxiosAdapter = async (config) => {
      attempts++
      return response(config, '', 200, { 'x-tt-verify-passport-decision': '{}' })
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect(await guest.webCookieWork({ aweme_id: ID, fallback_to_web: true })).toMatchObject({
      success: false,
      error: { code: 'CAPTCHA_REQUIRED' },
      meta: { attempts: 1, douyinGuest: { source: 'web-app' } }
    })
    expect(attempts).toBe(1)
  })
})
