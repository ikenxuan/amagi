import { createClient } from 'amagi/client/createClient'
import { resolveDouyinMusic } from 'amagi/platforms/douyin/resolve-music'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '7716191762217209103'
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
const MOBILE = 'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'
const reply = (
  config: Parameters<AxiosAdapter>[0],
  data: unknown,
  headers: AxiosResponse['headers'] = {},
  status = 200
): AxiosResponse => ({ status, statusText: 'OK', config, headers, data })

describe('显式匿名 Web 客户端', () => {
  it('从调用起点PC初始化再使用移动UA签详情，不继承宿主账号或open来源', async () => {
    const calls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config.url!)
      expect(config.maxRedirects).toBe(0)
      expect(config.headers.get('Authorization')).toBeUndefined()
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.url).not.toContain('PRIVATE')
      if (calls.length === 1) {
        expect(config.headers.get('User-Agent')).toBe(PC)
        expect(config.headers.get('Cookie')).toBeUndefined()
        return reply(config, '', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
      }
      if (calls.length === 2) {
        expect(config.headers.get('User-Agent')).toBe(PC)
        expect(config.headers.get('Cookie')).toContain('__ac_nonce=synthetic-n')
        expect(config.headers.get('Cookie')).toContain('__ac_signature=')
        return reply(config, '', {
          'set-cookie': ['ttwid=synthetic-t', 'UIFID_TEMP=synthetic-u', 'web_sign_token=synthetic-w', 'enter_pc_once=1']
        })
      }
      const url = new URL(config.url!)
      expect(config.headers.get('User-Agent')).toBe(MOBILE)
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.get('Cookie')).toBe('ttwid=synthetic-t; UIFID_TEMP=synthetic-u; web_sign_token=synthetic-w; enter_pc_once=1')
      expect(url.searchParams.get('aid')).toBe('6383')
      expect(url.searchParams.get('uifid')).toBe('synthetic-u')
      expect(config.headers.get('uifid')).toBe('synthetic-u')
      expect(url.searchParams.has('a_bogus')).toBe(true)
      expect(url.searchParams.has('x-secsdk-web-signature')).toBe(true)
      return reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })
    }
    const client = createClient({
      douyin: { web: { cookie: 'sessionid=PRIVATE-ACCOUNT' } },
      request: {
        adapter,
        auth: { username: 'PRIVATE', password: 'PRIVATE' },
        params: { private: 'PRIVATE' },
        headers: { Cookie: 'sessionid=PRIVATE-OVERRIDE', Authorization: 'Bearer PRIVATE', Origin: 'https://open.douyin.com' }
      }
    })
    const result = await client.douyin.web.guest.work({ aweme_id: ID })
    expect(result.success).toBe(true)
    expect(calls).toHaveLength(3)
    expect(client.douyin.web.guest.status()).toMatchObject({
      initialized: true,
      initializationMode: 'pc-public-bootstrap-mobile-detail',
      stopped: false
    })
  })
})

const bootstrapped = (
  respond: (config: Parameters<AxiosAdapter>[0]) => ReturnType<AxiosAdapter>,
  onRequest?: (config: Parameters<AxiosAdapter>[0]) => void
): AxiosAdapter => {
  let count = 0
  return async (config) => {
    count++
    onRequest?.(config)
    if (count === 1) return reply(config, '', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
    if (count === 2)
      return reply(config, '', {
        'set-cookie': ['ttwid=synthetic-t', 'UIFID_TEMP=synthetic-u', 'web_sign_token=synthetic-w', 'enter_pc_once=1']
      })
    return respond(config)
  }
}

describe('游客渠道有界策略', () => {
  it('参数无效不发握手，之后合法调用仍可初始化', async () => {
    let count = 0
    const client = createClient({
      request: {
        adapter: bootstrapped(
          (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
          () => count++
        )
      }
    })
    expect((await client.douyin.web.guest.work({ aweme_id: '' })).success).toBe(false)
    expect(count).toBe(0)
    expect(client.douyin.web.guest.status().stopped).toBe(false)
    expect((await client.douyin.web.guest.work({ aweme_id: ID })).success).toBe(true)
    expect(count).toBe(3)
  })

  it.each([
    ['验证码头优先空正文', '', { 'x-tt-verify-passport-decision': '{}' }, 200, 'CAPTCHA_REQUIRED'],
    ['验证JSON优先业务码', { status_code: 10000, verify_center_decision_conf: { verify_hit: true } }, {}, 200, 'CAPTCHA_REQUIRED'],
    ['403即止', { status_code: 0, aweme_detail: { aweme_id: ID } }, {}, 403, 'RISK_CONTROL'],
    ['429即止', { status_code: 0, aweme_detail: { aweme_id: ID } }, {}, 429, 'RATE_LIMITED'],
    ['重定向不跟随', '', { location: 'https://open.douyin.com/' }, 302, 'EMPTY_RESPONSE'],
    ['空200失败', '', {}, 200, 'EMPTY_RESPONSE'],
    ['明确登录提示拒绝', { status_code: 0, status_msg: '请先登录', aweme_detail: { aweme_id: ID } }, {}, 200, 'LOGIN_REQUIRED']
  ] as const)('%s且后续调用不再联网', async (_label, data, headers, status, code) => {
    let count = 0
    const client = createClient({
      request: {
        adapter: bootstrapped(
          (config) => Promise.resolve(reply(config, data, headers, status)),
          () => count++
        )
      }
    })
    const result = await client.douyin.web.guest.work({ aweme_id: ID })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatchObject({ code, retryable: false })
    expect(count).toBe(3)
    expect(client.douyin.web.guest.status().stopped).toBe(true)
    expect((await client.douyin.web.guest.comments({ aweme_id: ID, number: 1 })).success).toBe(false)
    expect(count).toBe(3)
  })

  it.each([
    ['NOT_FOUND', { status_code: 0, aweme_detail: { aweme_id: 'other' } }],
    ['PRIVATE', { status_code: 0, aweme_detail: { aweme_id: ID }, filter_list: [{ aweme_id: ID, filter_reason: 1 }] }]
  ] as const)('%s 只影响当前作品，后续作品复用同一游客', async (code, data) => {
    const adapter = bootstrapped(async (config) =>
      reply(config, new URL(config.url!).searchParams.get('aweme_id') === ID ? data : { status_code: 0, aweme_detail: { aweme_id: '123' } })
    )
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect(await guest.work({ aweme_id: ID })).toMatchObject({ success: false, error: { code, retryable: false } })
    expect(guest.status().stopped).toBe(false)
    expect(await guest.work({ aweme_id: '123' })).toMatchObject({ success: true, meta: { attempts: 1 } })
  })

  it('游客音乐详情缺少播放地址时只读一页，并匹配音乐 ID', async () => {
    const url = 'https://example.com/test.mp3'
    const adapter = bootstrapped(async (config) => {
      if (new URL(config.url!).pathname.includes('music/detail')) return reply(config, { status_code: 0, music_info: { id_str: ID } })
      return reply(config, { status_code: 0, aweme_list: [{ aweme_id: '123', music: { id_str: ID, play_url: { url_list: [url] } } }] })
    })
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect(await resolveDouyinMusic(guest, ID)).toMatchObject({ source: 'music-aweme-list', urls: [url], reason: null })
    expect(guest.status()).toMatchObject({ stopped: false, httpAttempts: 4 })
  })

  it('错误音乐 ID 不影响同一通道的下一首歌', async () => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0, music_info: { id_str: ID } }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect(await guest.music({ music_id: '123' })).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
    expect(await guest.music({ music_id: ID })).toMatchObject({ success: true, meta: { attempts: 1 } })
  })

  it.each(['music', 'musicWorks', 'comments'] as const)('%s 缺少响应字段时归为解析错误', async (method) => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0 }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = method === 'comments' ? await guest.comments({ aweme_id: ID }) : await guest[method]({ music_id: ID })
    expect(result).toMatchObject({ success: false, error: { kind: 'parse', code: 'EMPTY_RESPONSE' } })
  })

  it('游客通道拒绝冲突模式，不初始化或偷偷改写选项', async () => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0, music_info: { id_str: ID } }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const params = { music_id: ID, request_mode: 'web-mobile' } as const
    expect(await guest.music(params as never)).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' } })
    expect(await guest.musicWorks({ music_id: ID, preserve_identity: false } as never)).toMatchObject({
      success: false,
      error: { code: 'PARAM_INVALID' }
    })
    expect(guest.status().httpAttempts).toBe(0)
  })

  it('首首页验证码即停，不执行第二握手', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      return reply(config, '<html>验证码中间页 TTGCaptcha</html>', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
    }
    const client = createClient({ request: { adapter } })
    const result = await client.douyin.web.guest.initialize()
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('CAPTCHA_REQUIRED')
    expect(count).toBe(1)
  })

  it('同一匿名身份复用音乐、列表、合集、评论，声明式列表只读一页', async () => {
    const paths: string[] = []
    const adapter = bootstrapped(async (config) => {
      const url = new URL(config.url!)
      paths.push(url.pathname)
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.headers.get('Cookie')).toContain('UIFID_TEMP=synthetic-u')
      expect(url.searchParams.get('aid')).toBe('6383')
      if (url.pathname.includes('music/detail')) return reply(config, { status_code: 0, music_info: { id_str: ID, id: ID } })
      if (url.pathname.includes('music/aweme')) return reply(config, { status_code: 0, aweme_list: [], has_more: 1 })
      if (url.pathname.includes('mix/aweme'))
        return reply(config, { status_code: 0, aweme_list: [{ aweme_id: ID, mix_info: { mix_id: ID } }], has_more: 1, cursor: 1 })
      return reply(config, { status_code: 0, comments: [], has_more: 1, cursor: 1 })
    })
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect((await guest.music({ music_id: ID })).success).toBe(true)
    expect((await guest.musicWorks({ music_id: ID, number: 2 })).success).toBe(true)
    expect((await guest.mixWorks({ mix_id: ID, number: 2 })).success).toBe(true)
    expect((await guest.comments({ aweme_id: ID, number: 2 })).success).toBe(true)
    expect(paths).toHaveLength(4)
    expect(guest.status()).toMatchObject({ initialized: true, stopped: false, httpAttempts: 6 })
  })

  it('初始化后禁止切换transport，不把拒绝当已发HTTP', async () => {
    let count = 0
    const adapter = bootstrapped(
      (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
      () => count++
    )
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect((await guest.work({ aweme_id: ID })).success).toBe(true)
    const other: AxiosAdapter = async (config) => {
      throw new Error(`不该到达 ${new URL(config.url!).pathname}`)
    }
    const result = await guest.work({ aweme_id: ID }, { adapter: other })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('PARAM_INVALID')
    expect(result.meta.attempts).toBe(0)
    expect(count).toBe(3)
    expect((await guest.work({ aweme_id: ID })).success).toBe(true)
    expect(count).toBe(4)
  })

  it('失败信封不导出服务端过滤原文、token或完整签名URL', async () => {
    const guest = createClient({
      debug: true,
      request: {
        adapter: bootstrapped((config) =>
          Promise.resolve(reply(config, { status_code: 0, status_msg: 'PRIVATE-TEXT', filter_detail: { filter_reason: 'PRIVATE-FILTER' } }))
        )
      }
    }).douyin.web.guest
    const result = await guest.work({ aweme_id: ID })
    const text = JSON.stringify(result)
    expect(result.success).toBe(false)
    expect(text).not.toMatch(/PRIVATE-TEXT|PRIVATE-FILTER|synthetic-u|synthetic-t|a_bogus|msToken/)
    expect(result.meta.trace).toBeUndefined()
  })
})

describe('游客严格判据补充', () => {
  it('验证码与VMP标记共现仍优先CAPTCHA_REQUIRED，不把它当可解nonce页', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      return reply(config, '<html>_$jsvmprt TTGCaptcha</html>', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
    }
    const result = await createClient({ request: { adapter } }).douyin.web.guest.work({ aweme_id: ID })
    expect(result).toMatchObject({ success: false, error: { code: 'CAPTCHA_REQUIRED' } })
    expect(count).toBe(1)
  })
  it('明确不属于目标的filter_detail不误拦正常详情', async () => {
    const guest = createClient({
      request: {
        adapter: bootstrapped((config) =>
          Promise.resolve(
            reply(config, {
              status_code: 0,
              aweme_detail: { aweme_id: ID },
              filter_detail: { aweme_id: 'OTHER-ID', filter_reason: 'unrelated' }
            })
          )
        )
      }
    }).douyin.web.guest
    expect((await guest.work({ aweme_id: ID })).success).toBe(true)
  })
  it('已取消的调用不发HTTP、不污染匿名渠道，下一次合法调用仍可初始化', async () => {
    let count = 0
    const controller = new AbortController()
    controller.abort()
    const guest = createClient({
      request: {
        adapter: bootstrapped(
          (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
          () => count++
        )
      }
    }).douyin.web.guest
    const result = await guest.work({ aweme_id: ID }, { signal: controller.signal })
    expect(result.success).toBe(false)
    expect(result.meta.attempts).toBe(0)
    expect(count).toBe(0)
    expect(guest.status().stopped).toBe(false)
    expect((await guest.work({ aweme_id: ID })).success).toBe(true)
  })
  it('并发调用串行复用单一匿名身份，不重复握手', async () => {
    let count = 0
    const guest = createClient({
      request: {
        adapter: bootstrapped(
          (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
          () => count++
        )
      }
    }).douyin.web.guest
    const results = await Promise.all([guest.work({ aweme_id: ID }), guest.work({ aweme_id: ID })])
    expect(results.every((result) => result.success)).toBe(true)
    expect(results.map((result) => result.meta.attempts)).toEqual([3, 1])
    expect(count).toBe(4)
  })
})

describe('游客身份保持与不明确过滤保守拒绝', () => {
  it('过滤ID不能精确判断时仍拒绝目标访问，不把null当作明确无关', async () => {
    const guest = createClient({
      request: {
        adapter: bootstrapped((config) =>
          Promise.resolve(
            reply(config, {
              status_code: 0,
              aweme_detail: { aweme_id: ID },
              filter_detail: { aweme_id: null, filter_reason: { unknown: true } }
            })
          )
        )
      }
    }).douyin.web.guest
    expect(await guest.work({ aweme_id: ID })).toMatchObject({ success: false, error: { code: 'PRIVATE' } })
  })
  it('同一个proxy配置对象被外部改动也不允许复用已初始化身份切出口', async () => {
    let count = 0
    const proxy = { host: 'fixture-proxy-a', port: 8080 }
    const guest = createClient({
      request: {
        adapter: bootstrapped(
          (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
          () => count++
        )
      }
    }).douyin.web.guest
    expect((await guest.work({ aweme_id: ID }, { proxy })).success).toBe(true)
    proxy.host = 'fixture-proxy-b'
    const result = await guest.work({ aweme_id: ID }, { proxy })
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
    expect(count).toBe(3)
  })
})

describe('游客初始化本地失败与传输错误归因', () => {
  it('取消initialize零HTTP且不封停，参数错误保留validation分类', async () => {
    let count = 0
    const adapter = bootstrapped(
      (config) => Promise.resolve(reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })),
      () => count++
    )
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const controller = new AbortController()
    controller.abort()
    const result = await guest.initialize({ signal: controller.signal })
    expect(result).toMatchObject({ success: false, error: { kind: 'validation', code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
    expect(guest.status().stopped).toBe(false)
    expect(count).toBe(0)
    expect((await guest.work({ aweme_id: ID })).success).toBe(true)
  })
})
