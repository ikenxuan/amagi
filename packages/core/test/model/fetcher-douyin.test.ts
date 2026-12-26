import { createBoundDouyinFetcher, douyinFetcher } from 'amagi/model/fetchers/douyin'
/**
 * 抖音 fetcher 入口契约（阶段 6 改写版）。
 *
 * 阶段 6 起 `douyinFetcher`（静态）与 `createBoundDouyinFetcher` 从
 * `douyinRegistry` 派生，不再走 v6 的手写方法层（internal → getdata）。
 * 本文件锁定入口形态层面的契约（端点级细节由
 * `test/platforms/douyin/endpoints.test.ts` 锁）：
 * - 静态形态保持 v6 三参签名 `(options, cookie?, requestConfig?)`，返回 v7 信封
 * - 绑定形态 `(options, requestConfig?)`，cookie 在实例上
 * - 平台基线（UA 等）注入 + 单次调用覆盖生效（含用于签名）
 * - 失败全部是信封（不抛），业务码保留在 error 里
 * @see 06-migration.md「四种调用形态全部保留」
 */
import { describe, expect, it } from 'vitest'

import { constantAdapter, type AdapterHandle } from '../helpers/adapter'
import { AWEME_ID, douyinOk } from '../helpers/fixtures'

const COOKIE = 'sessionid=test; ttwid=abc'

/** 大小写无关地读请求头（axios 会按写入大小写保留，平台默认头用小写） */
const headerOf = (h: AdapterHandle, name: string): string | undefined => {
  const req = h.last()
  const key = Object.keys(req.headers).find((k) => k.toLowerCase() === name)
  return key === undefined ? undefined : (req.headers[key] as string | undefined)
}

describe('douyin 静态 fetcher（三参签名保持）', () => {
  it('返回 v7 成功信封，请求带上 aweme_id / a_bogus / Cookie', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: { aweme_id: AWEME_ID, desc: 'hi' } }))
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.aweme_detail?.desc).toBe('hi')
      expect(result.meta.endpoint).toBe('douyin.videoWork')
    }
    expect(h.last().query.aweme_id).toBe(AWEME_ID)
    expect(h.last().query.a_bogus).toBeTruthy()
    expect(headerOf(h, 'cookie')).toBe(COOKIE)
  })

  it('不传 cookie 也可调用（匿名），请求不带 Cookie 头', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: {} }))
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, undefined, { adapter: h.adapter })

    expect(result.success).toBe(true)
    expect(headerOf(h, 'cookie')).toBeUndefined()
  })

  it('平台基线注入浏览器 UA（集中维护的 DEFAULT_UA）', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: {} }))
    await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(headerOf(h, 'user-agent')).toContain('Chrome/142')
    expect(headerOf(h, 'user-agent')).not.toContain('Edg')
  })

  it('单次调用 requestConfig 生效：UA 覆盖进请求头（并用于签名）', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: {} }))
    await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, {
      adapter: h.adapter,
      headers: { 'User-Agent': 'MyAgent/1.0' }
    })

    expect(headerOf(h, 'user-agent')).toBe('MyAgent/1.0')
    expect(h.last().query.a_bogus).toBeTruthy() // 用覆盖后的 UA 签名没有炸
  })

  it('单次调用 headers.Cookie 覆盖绑定 cookie（大小写无关）', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: {} }))
    await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, 'bound-ck', {
      adapter: h.adapter,
      headers: { cookie: 'override-ck' }
    })

    expect(headerOf(h, 'cookie')).toBe('override-ck')
  })
})

describe('douyin 失败路径（信封语义，不抛）', () => {
  it('status_code 非 0 → 失败信封，业务码保留', async () => {
    const h = constantAdapter({ status_code: 2154, status_msg: '风控拦截' })
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBeDefined()
      expect(result.error.platform?.code).toBe(2154)
    }
  })

  // 超时放宽到 15s：`EMPTY_RESPONSE` 进了 `DOUYIN_RISK_RETRY` 之后这条会退避重试
  // 3 次（1s + 2s + 4s ≈ 7s）才落定。等待本身就是被断言的行为之一。
  it('响应为空字符串 → auth / EMPTY_RESPONSE，且退避重试到次数用尽', async () => {
    const h = constantAdapter('')
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('auth')
      expect(result.error.code).toBe('EMPTY_RESPONSE')
      // 三种成因都点名：v6 只说「你的抖音ck可能已经失效」，把排查带偏过两次
      expect(result.error.message).toContain('cookie 会话不匹配')
      // 首次 + 3 次重试。锁住「空 body 会重试」这条 —— 之前只列 ANTIBOT_PAGE 时
      // 它是零重试，而空 body 走的是 judge 的 `raw === ''` 分支、根本到不了那个码
      expect(result.meta.attempts).toBe(4)
    }
  }, 15_000)

  it('filter_detail 私密原因 → forbidden / PRIVATE', async () => {
    const h = constantAdapter({ status_code: 0, filter_detail: { filter_reason: 'private_filter' } })
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatchObject({ kind: 'forbidden', code: 'PRIVATE' })
  })

  it('filter_detail 来源限制 → forbidden / SOURCE_RESTRICTED', async () => {
    const h = constantAdapter({ status_code: 0, filter_detail: { filter_reason: 'base_charge_limit_source' } })
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toMatchObject({
        kind: 'forbidden',
        code: 'SOURCE_RESTRICTED',
        message: '当前请求来源受限，无法获取作品详情'
      })
    }
  })

  it('参数校验失败 → validation 失败信封（v6 这里抛错）', async () => {
    const result = await douyinFetcher.fetchVideoWork({ aweme_id: '' }, COOKIE)

    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.kind).toBe('validation')
  })
})

describe('douyin 分页累积（fetchWorkComments）', () => {
  it('跨页累积评论，第二页的 cursor 带进请求', async () => {
    let page = 0
    const h = constantAdapter(() => {
      page += 1
      if (page === 1) return douyinOk({ cursor: 5, has_more: 1, comments: [{ cid: 'c1' }] })
      return douyinOk({ cursor: 0, has_more: 0, comments: [{ cid: 'c2' }] })
    })
    const result = await douyinFetcher.fetchWorkComments({ aweme_id: AWEME_ID, number: 10 }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(true)
    if (result.success) {
      expect((result.data.comments as Array<{ cid: string }>).map((c) => c.cid)).toEqual(['c1', 'c2'])
    }
    expect(h.count).toBe(2)
  })

  it('has_more 为 0 时单页即止', async () => {
    const h = constantAdapter(douyinOk({ cursor: 0, has_more: 0, comments: [{ cid: 'c1' }] }))
    const result = await douyinFetcher.fetchWorkComments({ aweme_id: AWEME_ID, number: 10 }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(true)
    expect(h.count).toBe(1)
  })
})

describe('douyin 绑定 fetcher 与无参端点', () => {
  it('createBoundDouyinFetcher：cookie 绑在实例上，方法签名无 cookie 参', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: {} }))
    const bound = createBoundDouyinFetcher(COOKIE)
    const result = await bound.fetchVideoWork({ aweme_id: AWEME_ID }, { adapter: h.adapter })

    expect(result.success).toBe(true)
    expect(headerOf(h, 'cookie')).toBe(COOKIE)
  })

  it('fetchEmojiList 无参：静态形态可不带 options，只传 cookie', async () => {
    const h = constantAdapter({ status_code: 0, emoji_list: [] })
    const result = await douyinFetcher.fetchEmojiList(undefined, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(true)
  })
})

/**
 * 回归：HTTP 403 + 非 JSON 拦截页必须判失败。
 *
 * 真实现场（kkk 迁 v7 时撞到）：`parseWork` 拿到 HTTP 403，body 是一句纯文本
 * `Blocked by ArgusSecurityPlugin Uifid Not Found`，信封却是 `success: true`、
 * `data` 就是那句话。两个缺陷叠出来的：
 *
 * 1. `execute` 里「HTTP 2xx 即成功」只是**没有 judge 时**的兜底，四个平台都有
 *    judge，status 递进去就被丢掉（四个 judge 的签名当时都只写了 `(raw)`）。
 * 2. `douyinJudge` 有一句「非对象一律判成功，交给 normalize」，本意放过 `null`，
 *    实际放过了一切非对象 body —— 而 WAF 页恰好就是这个形状。
 *
 * 调用方因此在 `data.aweme_detail` 上才炸，报错点离原因隔着好几层。
 */
describe('回归：非 JSON 拦截页与非 2xx 状态', () => {
  /** 一般拦截（不点名签名）—— 点名签名的归类见 ⑥ 与下方 SIGNATURE_REFUSED 专项 */
  const ARGUS = 'Blocked by ArgusSecurityPlugin'

  it('403 + 纯文本拦截页 → 失败信封 risk / ANTIBOT_PAGE，data 不再是那句话', async () => {
    // 用 emojiList 而不是 parseWork：#188 之后签名类端点声明了
    // `retryOn: ['ANTIBOT_PAGE'] + retryFresh`，恒 Argus 的 adapter 会让它退避
    // 1s/2s/4s 共 7 秒。这一条要验的是**归类**，重试机制另有专项
    // （`endpoints.test.ts` 那边能注入 sleep）。
    const h = constantAdapter(ARGUS, 403)
    const result = await douyinFetcher.fetchEmojiList({}, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('ANTIBOT_PAGE')
      expect(result.error.http?.status).toBe(403)
    }
    // 关键：拦截页的文本不能作为 data 透出去
    expect(result.data).toBeUndefined()
    expect(h.requests).toHaveLength(1) // 没声明 retryOn 的端点不重试
  })

  it('200 + 纯文本拦截页同样判失败（WAF 也会用 200）', async () => {
    const h = constantAdapter(ARGUS, 200)
    const result = await douyinFetcher.fetchEmojiList({}, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('ANTIBOT_PAGE')
  })

  /**
   * `responseType: 'text'` 的豁免**只对 `client.<平台>.request` 这条路有意义**，
   * 端点一律不受影响。
   *
   * 端点的 `responseType` 由它自己的 `build` 决定（抖音 19 条签名端点一条都不写，
   * 等于 `'json'`），调用方给不了。所以 JSON 端点收到一张 HTML 照旧是失败 ——
   * 这一条钉住「豁免没有顺着 judge 漏到端点上」。
   */
  it('JSON 端点收到 HTML 仍判失败（text 豁免不适用于端点）', async () => {
    const h = constantAdapter(`<!doctype html><html><body>${'x'.repeat(2048)}</body></html>`, 200)
    const result = await douyinFetcher.fetchEmojiList({}, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('ANTIBOT_PAGE')
    expect(result.data).toBeUndefined()
  })

  it('签名类端点撞 Argus 会换参重试：第二次成功就返回成功信封', async () => {
    // 只错一次 → 只退避 1s，用例不至于慢到要改超时
    let calls = 0
    const result = await douyinFetcher.parseWork({ aweme_id: AWEME_ID }, COOKIE, {
      adapter: async (config) => {
        calls++
        const first = calls === 1
        return {
          data: first ? ARGUS : douyinOk({ aweme_detail: { aweme_id: AWEME_ID } }),
          status: first ? 403 : 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      }
    })

    expect(calls).toBe(2)
    expect(result.success).toBe(true)
  })

  it('点名签名的拦截 → SIGNATURE_REFUSED，重试机制不启动（重签补不出访客 id）', async () => {
    // parseWork 声明了 `retryOn: ['ANTIBOT_PAGE']`；SIGNATURE_REFUSED 不在那个
    // 名单里，所以同一条恒被拦的 adapter 只发一次、不进退避循环 ——
    // 那种拦截重签一万次结果一样（成因是 cookie 里没有访客 id，不是令牌过期）
    const h = constantAdapter('Blocked by ArgusSecurityPlugin Uifid Not Found', 403)
    const result = await douyinFetcher.parseWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('SIGNATURE_REFUSED')
      expect(result.error.retryable).toBe(false)
      // 兜底文案直接指出方向：这是 amagi 侧的签名问题，换 cookie 无用
      expect(result.error.message).toContain('换 cookie 无用')
    }
    expect(h.requests).toHaveLength(1)
  })

  it('403 + 合法 JSON 但无业务码 → risk / RISK_CONTROL', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: { aweme_id: AWEME_ID } }), 403)
    const result = await douyinFetcher.parseWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('RISK_CONTROL')
    }
  })

  it('200 + 合法 JSON 仍然成功（不误伤正常路径）', async () => {
    const h = constantAdapter(douyinOk({ aweme_detail: { aweme_id: AWEME_ID, desc: 'ok' } }))
    const result = await douyinFetcher.parseWork({ aweme_id: AWEME_ID }, COOKIE, { adapter: h.adapter })

    expect(result.success).toBe(true)
    if (result.success) expect(result.data.aweme_detail?.desc).toBe('ok')
  })
})
