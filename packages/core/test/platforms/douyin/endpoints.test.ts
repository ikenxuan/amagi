import { createFetcherFromRegistry } from 'amagi/client/fetcher'
import type { ClientCtx } from 'amagi/client/fetcher'
import { douyinRegistry } from 'amagi/platforms/douyin'
import { douyinJudge } from 'amagi/platforms/douyin/shared/judge'
import { parseDouyinCaptcha } from 'amagi/platforms/douyin/web/captcha'
import { SEARCH_TYPE_FIELD } from 'amagi/platforms/douyin/web/endpoints/search'
import { routePathsOf } from 'amagi/server/routes'
import { HttpClient } from 'amagi/transport/client'
import { TraceCollector } from 'amagi/transport/trace'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

import { unsignRegistry } from '../../helpers/unsign'
/**
 * 阶段门 3 判据：**每个端点各有一条端到端用例**（adapter 注入，不发真实请求）。
 * 下面第一组覆盖 25 个，`danmakuList` 在「分段」那组，`mixAweme` 在 mix-aweme.test.ts。
 * 另加：
 * - 分页专项 9 条（comments 7 + userVideoList 2，与 v6 行为逐条对应）
 * - `danmakuList` 分段：单段 / 多段 / 单段失败 tolerate / 按 offset_time 排序
 * - `search` 的 multi-JSON：粘连响应正确拆分合并 + 无合法块判反爬
 * - 路由唯一性：47 条路径互不重复（修 #47/#48/#54）
 */

const DY_COOKIE = 'sessionid=test; ttwid=abc'

/**
 * 注入 adapter 的 ClientCtx（不验签 —— 签名正确性由 sign.test.ts 锁）。
 * 不再注入恒等签名器：跳过签名靠 `stubbedRegistry`（sign:false）实现，
 * 而端点的 SignStep 清单不经 ctx.signers、注入恒等签名器早已拦不住（详见 helpers/unsign.ts）。
 */
const makeCtx = (adapter: AxiosAdapter, override: Partial<ClientCtx> = {}): ClientCtx => {
  const trace = new TraceCollector()
  const http = new HttpClient({ trace, requestConfig: { adapter } })
  return {
    clientId: 'client-1',
    platform: 'douyin',
    cookie: DY_COOKIE,
    userAgent: 'ua/1',
    requestConfig: {},
    trace,
    judge: undefined,
    send: (spec, reason) => http.send(spec, reason),
    ...override
  }
}

/**
 * 端到端只测链路、不验签（签名正确性由 sign.test.ts 锁）：把每个端点的签名摘掉。
 * SignStep 清单直接内联在端点声明里、不经 ctx.signers，旧的 passthrough signer 已拦不住；
 * 改成把 registry 的 sign 一律置 false 来实现直通。
 */
const stubbedRegistry = unsignRegistry(douyinRegistry)

/** 按 URL 分发响应的 adapter，记录请求 */
const routingAdapter = (
  responses: Record<string, unknown>
): { adapter: AxiosAdapter; requests: Array<{ method?: string; url: string; body?: unknown; headers: Record<string, unknown> }> } => {
  const requests: Array<{ method?: string; url: string; body?: unknown; headers: Record<string, unknown> }> = []
  return {
    adapter: async (config) => {
      const url = config.url ?? ''
      const path = new URL(url).pathname
      // header 名归一成小写：免鉴权那几条要断言「某个头确实没发出去」，
      // 而 axios 配置里的大小写取决于是谁写的（attachCookie 写的是 `Cookie`）
      const headers: Record<string, unknown> = {}
      for (const [name, value] of Object.entries(config.headers ?? {})) headers[name.toLowerCase()] = value
      requests.push({ method: config.method, url, body: config.data, headers })
      return {
        data: responses[path] ?? { data: {} },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: config as never
      }
    },
    requests
  }
}

const ok = { status_code: 0 }

describe('douyin 25 个端点端到端', () => {
  it('parseWork：GET + aweme_id 进查询参数', async () => {
    const h = routingAdapter({ '/aweme/v1/web/aweme/detail/': { status_code: 0, aweme_detail: { aweme_id: '1' } } })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.parseWork({ aweme_id: '1' })
    expect(result.success).toBe(true)
    expect(new URL(h.requests[0].url).pathname).toBe('/aweme/v1/web/aweme/detail/')
    expect(new URL(h.requests[0].url).searchParams.get('aweme_id')).toBe('1')
  })

  it('shortUrl：GET + target/belong 进查询参数，belong 默认 aweme', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/web_shorten/': { code: 0, message: 'success', now: 1, data: 'https://v.douyin.com/abc/' }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const target = 'https://www.iesdouyin.com/share/video/1/?region=CN'

    const explicit = await fetcher.fetchShortUrl({ target, belong: 'aweme' })
    expect(explicit.success).toBe(true)
    const explicitUrl = new URL(h.requests[0].url)
    expect(explicitUrl.pathname).toBe('/aweme/v1/web/web_shorten/')
    expect(explicitUrl.searchParams.get('target')).toBe(target)
    expect(explicitUrl.searchParams.get('belong')).toBe('aweme')

    const defaulted = await fetcher.fetchShortUrl({ target })
    expect(defaulted.success).toBe(true)
    expect(new URL(h.requests[1].url).searchParams.get('belong')).toBe('aweme')
  })

  it('shortUrl：HTTP 200 + code 0 的拒绝不能被当成成功', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/web_shorten/': { code: 0, message: 'error', reason: 'not allowed to shorten', now: 1 }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchShortUrl({ target: 'https://www.iesdouyin.com/share/video/1/', belong: 'other' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('forbidden')
      expect(result.error.code).toBe('PLATFORM_ERROR')
    }
  })

  it('shortUrl：签名校验失败判 SIGNATURE_REFUSED', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/web_shorten/': { code: 0, message: 'error', reason: 'Bad request: check failed', now: 1 }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchShortUrl({ target: 'https://www.iesdouyin.com/share/video/1/' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('SIGNATURE_REFUSED')
    }
  })

  it('videoWork / imageAlbumWork / slidesWork / textWork：各自独立路由', async () => {
    const h = routingAdapter({ '/aweme/v1/web/aweme/detail/': ok })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))

    for (const [method, params] of [
      ['fetchVideoWork', { aweme_id: '1' }],
      ['fetchImageAlbumWork', { aweme_id: '1' }],
      ['fetchSlidesWork', { aweme_id: '1' }],
      ['fetchTextWork', { aweme_id: '1' }]
    ] as const) {
      const result = await (fetcher as unknown as Record<string, (p: unknown) => Promise<unknown>>)[method](params)
      expect(result).toHaveProperty('success')
    }
    expect(h.requests).toHaveLength(4)
  })

  it('comments：翻页后返回 { ...最后一页, comments, cursor }', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/comment/list/': { status_code: 0, cursor: 5, has_more: 0, comments: [{ cid: 'c1' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchWorkComments({ aweme_id: '1' })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.comments).toEqual([{ cid: 'c1' }])
      expect(result.data.cursor).toBe(5)
    }
  })

  it('commentReplies：分页声明端到端（签名直通，x_bogus 正确性见 sign.test.ts）', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/comment/list/reply/': { status_code: 0, cursor: 0, has_more: 0, comments: [{ cid: 'r1' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchCommentReplies({ aweme_id: '1', comment_id: '2' })
    expect(result.success).toBe(true)
  })

  it('userProfile：Referer 注入用户主页', async () => {
    const h = routingAdapter({ '/aweme/v1/web/user/profile/other/': { status_code: 0, user: { sec_uid: 's1' } } })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchUserProfile({ sec_uid: 's1' })
    expect(result.success).toBe(true)
  })

  it('userVideoList / userFavoriteList / userRecommendList：翻页 + aweme_list', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/aweme/post/': { status_code: 0, has_more: 0, aweme_list: [{ id: 'w1' }] },
      '/aweme/v1/web/aweme/favorite/': { status_code: 0, has_more: 0, aweme_list: [{ id: 'w2' }] },
      '/aweme/v1/web/familiar/recommend/feed/': { status_code: 0, has_more: false, aweme_list: [{ id: 'w3' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    // 断言 pathname：桩写错时上面那条 `success` 仍会绿（适配器回落成默认体），
    // 只有核对 URL 才真的验证到路由没接错
    const cases: Array<[string, string]> = [
      ['fetchUserVideoList', '/aweme/v1/web/aweme/post/'],
      ['fetchUserFavoriteList', '/aweme/v1/web/aweme/favorite/'],
      ['fetchUserRecommendList', '/aweme/v1/web/familiar/recommend/feed/']
    ]
    for (const [method, path] of cases) {
      const result = await fetcher[method as 'fetchUserVideoList']({ sec_uid: 's1' })
      expect(result.success, method).toBe(true)
      expect(new URL(h.requests[h.requests.length - 1].url).pathname, method).toBe(path)
    }
    expect(h.requests).toHaveLength(3)
  })

  it('search：三种 type 的提取逻辑 + 首页校验', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/discover/search/': { status_code: 0, has_more: 0, user_list: [{ uid: 'u1' }] },
      '/aweme/v1/web/search/item/': { status_code: 0, has_more: 0, data: [{ id: 'v1' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))

    const user = await fetcher.searchContent({ query: 'q', type: 'user' })
    expect(user.success).toBe(true)
    if (user.success) expect(user.data.user_list).toEqual([{ uid: 'u1' }])

    const video = await fetcher.searchContent({ query: 'q', type: 'video' })
    expect(video.success).toBe(true)
    if (video.success) expect(video.data.data).toEqual([{ id: 'v1' }])
  })

  /**
   * 响应自述形态（`SEARCH_TYPE_FIELD`）：生成器按它开判别联合，下游按它收窄。
   *
   * 最后那条是**矛盾场景**：传 `type: 'user'` 但响应是 data 形状（缺 `user_list`）。
   * 这时必须记 `'general'` 而不是 `'user'` —— 记成 user 会让下游收窄到「有 `user_list`
   * 的那一支」，而那正是它没有的东西。
   */
  it('search：三种形态各自打上标记，user 以响应结构为准', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/discover/search/': { status_code: 0, has_more: 0, user_list: [{ uid: 'u1' }] },
      '/aweme/v1/web/search/item/': { status_code: 0, has_more: 0, data: [{ id: 'v1' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))

    const user = await fetcher.searchContent({ query: 'q', type: 'user' })
    if (user.success) expect((user.data as Record<string, unknown>)[SEARCH_TYPE_FIELD]).toBe('user')

    const video = await fetcher.searchContent({ query: 'q', type: 'video' })
    if (video.success) expect((video.data as Record<string, unknown>)[SEARCH_TYPE_FIELD]).toBe('video')

    // 矛盾：请求 user，回的却是 data 形状 —— 不记 user
    const lying = routingAdapter({
      '/aweme/v1/web/discover/search/': { status_code: 0, has_more: 0, data: [{ id: 'v9' }] }
    })
    const mismatched = await createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(lying.adapter)).searchContent({
      query: 'q',
      type: 'user'
    })
    expect(mismatched.success).toBe(true)
    if (mismatched.success) expect((mismatched.data as Record<string, unknown>)[SEARCH_TYPE_FIELD]).toBe('general')
  })

  /**
   * 回归 #192：抖音搜索按 `offset` 翻页，响应的 `cursor` 是下一页偏移。
   * 曾经 URL 里 `offset` 硬编码 0、翻页只推进 `search_id`，导致每页都从头取同一批 →
   * 结果重复。这里断言 offset 逐页推进、取回的 id 不重复。
   */
  it('search：翻页按 cursor 推进 offset，结果不重复', async () => {
    const offsets: number[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        const offset = Number(new URL(url).searchParams.get('offset') ?? '0')
        offsets.push(offset)
        // 每个 offset 返回一批不重复的 id，cursor 指向下一页偏移
        const data = Array.from({ length: 15 }, (_, i) => ({ id: `v${offset + i}` }))
        const page = { status_code: 0, cursor: offset + 15, has_more: offset + 15 < 30 ? 1 : 0, data }
        return { data: page, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )

    const result = await fetcher.searchContent({ query: 'q', type: 'video', number: 30 })
    expect(result.success).toBe(true)
    expect(offsets).toEqual([0, 15])
    if (result.success) {
      const ids = (result.data.data as { id: string }[]).map((d) => d.id)
      expect(ids).toHaveLength(30)
      expect(new Set(ids).size).toBe(30)
    }
  })

  it('suggestWords：Referer 注入搜索页', async () => {
    const h = routingAdapter({ '/aweme/v1/web/api/suggest_words/': { status_code: 0, data: ['词1'] } })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchSuggestWords({ query: '词' })
    expect(result.success).toBe(true)
    expect(new URL(h.requests[0].url).pathname).toBe('/aweme/v1/web/api/suggest_words/')
  })

  it('musicInfo / liveRoomInfo / loginQrcode / emojiList / dynamicEmojiList：单请求', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/music/detail/': { status_code: 0, music_info: { id: 'm1' } },
      '/webcast/room/web/enter/': { status_code: 0, data: { room: { id: 'r1' } } },
      '/get_qrcode/': { status_code: 0, data: { qrcode_index_url: 'https://x' } },
      '/aweme/v1/web/emoji/list': { status_code: 0, emoji_list: [] },
      '/aweme/v1/web/im/strategy/config': { status_code: 0, data: {} }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))

    // 三处桩路径曾经与 api.ts 的真实 URL 对不上（`/aweme/v1/web/room/info/`、
    // `/aweme/v1/web/qrcode/login/` 都是不存在的路径）。当时只断言 `success` 属性，
    // 而适配器对未命中的桩回落成默认体、照样算成功，所以一直没暴露。
    const calls: Array<[string, Record<string, unknown>, string]> = [
      ['fetchMusicInfo', { music_id: 'm1' }, '/aweme/v1/web/music/detail/'],
      ['fetchLiveRoomInfo', { web_rid: 'r1' }, '/webcast/room/web/enter/'],
      ['requestLoginQrcode', { verify_fp: 'fp1' }, '/get_qrcode/'],
      ['fetchEmojiList', {}, '/aweme/v1/web/emoji/list'],
      ['fetchDynamicEmojiList', {}, '/aweme/v1/web/im/strategy/config']
    ]
    for (const [method, params, path] of calls) {
      const result = await (fetcher as unknown as Record<string, (p: unknown) => Promise<unknown>>)[method](params)
      expect(result, method).toHaveProperty('success')
      expect(new URL(h.requests[h.requests.length - 1].url).pathname, method).toBe(path)
    }
    expect(h.requests).toHaveLength(5)
  })

  it('emojiList 走完整签名：tail 与作品详情同形', async () => {
    // 这条**刻意用真 registry**（不是 stubbedRegistry）—— 它断言的就是签名本身。
    // 原用例写的是「不带签名参数（sign: false）」，但 stubbedRegistry 已经把全表的
    // sign 置成 false 了，那个断言无论端点怎么声明都恒真，拦不住任何回归。
    //
    // 2026-10-05 抓包：浏览器的 `emoji/list` 端点段只有 `need_all`，tail 却是完整的
    // `webid,uifid,verifyFp,fp,msToken,a_bogus`。webid 冷启动缓存为空所以不发（不传安全、
    // 传错致命，见 webid.ts）；本用例的 ctx 也没有 cookie，所以 uifid 同样不发，剩四个。
    //
    // 顺序按 2026-10-06 复核（作品页 + 用户页 70 个端点一致）：`verifyFp` / `fp` 在
    // `msToken` / `a_bogus` **之前**，即被主签名覆盖。这里断言整段尾部而不只是集合 ——
    // 盯的是「与浏览器逐键一致」这个不变量本身。同日 A/B 验过：旧顺序打真实网络
    // 同样成功（抖音按收到的 query 重算签名），所以这条用例防的是形状漂移、
    // 不是防某个确定的失败。
    const h = routingAdapter({ '/aweme/v1/web/emoji/list': { status_code: 0, emoji_list: [] } })
    const fetcher = createFetcherFromRegistry('douyin', douyinRegistry, makeCtx(h.adapter))
    await fetcher.fetchEmojiList({})

    const keys = [...new URL(h.requests[0].url).searchParams.keys()]
    expect(keys.slice(-4)).toEqual(['verifyFp', 'fp', 'msToken', 'a_bogus'])
    expect(keys).not.toContain('webid')
    expect(keys).not.toContain('uifid')
  })

  it('musicAwemeList：签名版原声作品列表，带 cookie 与 a_bogus，翻页参数透传', async () => {
    // 真 registry：这条与 guestMusicAwemeList 的区别就在签名和 cookie
    const h = routingAdapter({ '/aweme/v1/web/music/aweme/': { status_code: 0, cursor: 10, has_more: 1, aweme_list: [] } })
    const fetcher = createFetcherFromRegistry('douyin', douyinRegistry, makeCtx(h.adapter))

    const first = await fetcher.fetchMusicAwemeList({ music_id: 'm1' })
    expect(first.success).toBe(true)
    const url = new URL(h.requests[0].url)
    expect(url.hostname).toBe('www.douyin.com')
    expect(url.pathname).toBe('/aweme/v1/web/music/aweme/')
    expect(url.searchParams.get('music_id')).toBe('m1')
    expect(url.searchParams.get('cursor')).toBe('0')
    expect(url.searchParams.get('count')).toBe('10')
    expect(url.searchParams.get('msToken')).toBeTruthy()
    expect(url.searchParams.get('a_bogus')).toBeTruthy()
    expect(h.requests[0].headers.cookie).toBe(DY_COOKIE)

    await fetcher.fetchMusicAwemeList({ music_id: 'm1', number: 5, cursor: 10 })
    const next = new URL(h.requests[1].url)
    expect(next.searchParams.get('cursor')).toBe('10')
    expect(next.searchParams.get('count')).toBe('5')
    expect(h.requests).toHaveLength(2)
  })

  it('四条免鉴权端点：各打各的 host，不发 cookie、不加签名', async () => {
    const h = routingAdapter({
      '/web/api/v2/user/info/': { status_code: 0, user_info: { sec_uid: 'MS4x' } },
      '/web/api/v2/music/info/': { status_code: 0, music_info: { mid: 'm1' } },
      '/web/api/v2/music/list/aweme/': { status_code: 0, aweme_list: [{ aweme_id: 'a1' }] },
      '/aweme/v1/im/resources/emoji/': { android_emoji_resource: { md5: 'abc', resource_url: 'https://x/e.zip' } }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))

    const calls: Array<[string, Record<string, unknown>, string]> = [
      ['fetchGuestUserInfo', { unique_id: 'ubb_up' }, 'www.iesdouyin.com'],
      ['fetchGuestMusicInfo', { music_id: 'm1' }, 'www.iesdouyin.com'],
      ['fetchGuestMusicAwemeList', { music_id: 'm1' }, 'www.iesdouyin.com'],
      ['fetchEmojiResourceMeta', {}, 'api.amemv.com']
    ]
    for (const [method, params, host] of calls) {
      const result = await (fetcher as unknown as Record<string, (p: unknown) => Promise<{ success: boolean }>>)[method](params)
      expect(result.success, method).toBe(true)
      const req = h.requests[h.requests.length - 1]
      expect(new URL(req.url).hostname, method).toBe(host)
      // ctx 上有 cookie（DY_COOKIE），dropHeaders 必须把 attachCookie 写的那个头删掉
      expect(req.headers.cookie, method + ' 不该发 cookie').toBeUndefined()
      expect(req.headers.referer, method + ' 不该发 douyin.com 的 referer').toBeUndefined()
      expect(new URL(req.url).searchParams.get('a_bogus'), method).toBeNull()
      expect(new URL(req.url).searchParams.get('X-Bogus'), method).toBeNull()
    }
    expect(h.requests).toHaveLength(4)
  })

  it('emojiResourceMeta 用 Android UA，且不带自相矛盾的桌面头', async () => {
    const h = routingAdapter({ '/aweme/v1/im/resources/emoji/': { android_emoji_resource: { md5: 'abc' } } })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    await fetcher.fetchEmojiResourceMeta({})

    const headers = h.requests[0].headers
    expect(headers['user-agent']).toContain('Android')
    for (const name of ['sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform']) {
      expect(headers[name], name + ' 与 Android UA 自相矛盾，应当删掉').toBeUndefined()
    }
  })

  it('免鉴权端点即使调用方单次传了 cookie 也不发 —— dropHeaders 在合并之后执行', async () => {
    const h = routingAdapter({ '/web/api/v2/user/info/': { status_code: 0, user_info: { sec_uid: 'MS4x' } } })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    await fetcher.fetchGuestUserInfo({ unique_id: 'ubb_up' }, { headers: { Cookie: 'sessionid=other' } })
    expect(h.requests[0].headers.cookie).toBeUndefined()
  })
})

describe('分页专项（与 v6 行为逐条对应）', () => {
  it('comments：单页足够时只请求一次', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/comment/list/': { status_code: 0, cursor: 0, has_more: 0, comments: [{ cid: 'c1' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 1 })
    expect(result.success).toBe(true)
    expect(h.requests).toHaveLength(1)
  })

  it('comments：跨页累积并按 number 截断', async () => {
    const requests: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        requests.push(url)
        const cursor = Number(new URL(url).searchParams.get('cursor') ?? '0')
        const page =
          cursor === 0
            ? { status_code: 0, cursor: 10, has_more: 1, comments: [{ cid: 'a' }, { cid: 'b' }] }
            : { status_code: 0, cursor: 20, has_more: 0, comments: [{ cid: 'c' }] }
        return { data: page, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )

    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 3 })
    expect(result.success).toBe(true)
    expect(requests).toHaveLength(2)
    if (result.success) expect(result.data.comments).toEqual([{ cid: 'a' }, { cid: 'b' }, { cid: 'c' }])
  })

  it('comments：has_more 为 0 时提前停止', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/comment/list/': { status_code: 0, cursor: 0, has_more: 0, comments: [{ cid: 'a' }] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 50 })
    expect(result.success).toBe(true)
    expect(h.requests).toHaveLength(1)
    if (result.success) expect(result.data.comments).toEqual([{ cid: 'a' }])
  })

  it('comments：返回空列表时立即停止', async () => {
    const h = routingAdapter({
      '/aweme/v1/web/comment/list/': { status_code: 0, cursor: 0, has_more: 1, comments: [] }
    })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 50 })
    expect(result.success).toBe(true)
    expect(h.requests).toHaveLength(1)
  })

  it('comments：翻页时把上一页 cursor 带入下一次请求', async () => {
    const cursors: number[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        cursors.push(Number(new URL(url).searchParams.get('cursor') ?? '0'))
        const cursor = cursors[cursors.length - 1]
        const page =
          cursor === 0
            ? { status_code: 0, cursor: 7, has_more: 1, comments: [{ cid: 'a' }] }
            : { status_code: 0, cursor: 0, has_more: 0, comments: [{ cid: 'b' }] }
        return { data: page, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 2 })
    expect(result.success).toBe(true)
    expect(cursors).toEqual([0, 7])
  })

  it('comments：单次请求的 count 参数被 maxPageSize (50) 夹住', async () => {
    const counts: number[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        counts.push(Number(new URL(url).searchParams.get('count') ?? '0'))
        return {
          data: { status_code: 0, cursor: 0, has_more: 1, comments: [{ cid: 'a' }] },
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 120 })
    expect(result.success).toBe(true)
    expect(counts[0]).toBe(50)
  })

  it('comments：最后一页只请求剩余数量', async () => {
    const counts: number[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        counts.push(Number(new URL(url).searchParams.get('count') ?? '0'))
        const count = counts[counts.length - 1]
        const page =
          count === 50
            ? { status_code: 0, cursor: 1, has_more: 1, comments: [{ cid: 'a' }, { cid: 'b' }, { cid: 'c' }] }
            : { status_code: 0, cursor: 0, has_more: 0, comments: [{ cid: 'd' }, { cid: 'e' }] }
        return { data: page, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )
    const result = await fetcher.fetchWorkComments({ aweme_id: '1', number: 5 })
    expect(result.success).toBe(true)
    expect(counts).toEqual([5]) // 目标 5 ≤ maxPageSize 50：一次请求取 5 条
  })

  it('userVideoList：max_cursor 带入下一次请求', async () => {
    const cursors: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        cursors.push(new URL(url).searchParams.get('max_cursor') ?? '')
        const cursor = cursors[cursors.length - 1]
        const page =
          cursor === '0'
            ? { status_code: 0, max_cursor: '100', has_more: 1, aweme_list: [{ id: 'a' }] }
            : { status_code: 0, max_cursor: '0', has_more: 0, aweme_list: [{ id: 'b' }] }
        return { data: page, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )
    const result = await fetcher.fetchUserVideoList({ sec_uid: 's1', number: 2 })
    expect(result.success).toBe(true)
    expect(cursors).toEqual(['0', '100'])
  })

  it('userRecommendList：has_more === true 才继续（v6 逐字保留）', async () => {
    const requests: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        requests.push(url)
        // has_more 是 1（数字）时 v6 判为 false —— 只请求一次
        return {
          data: { status_code: 0, max_cursor: '1', has_more: 1, aweme_list: [{ id: 'a' }] },
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.fetchUserRecommendList({ sec_uid: 's1', number: 100 })
    expect(result.success).toBe(true)
    expect(requests).toHaveLength(1)
  })
})

describe('danmakuList 分段', () => {
  const danmaku = (offset: number) => ({
    status_code: 0,
    danmaku_list: [{ offset_time: offset }],
    extra: { e: offset },
    log_pb: { l: offset }
  })

  it('单段：总时长 ≤ 32000ms 只发一个请求', async () => {
    const h = routingAdapter({ '/aweme/v1/web/danmaku/get_v2/': danmaku(5) })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration: 30000 })
    expect(result.success).toBe(true)
    expect(h.requests).toHaveLength(1)
    if (result.success) {
      expect(result.data.danmaku_list).toEqual([{ offset_time: 5 }])
      expect(result.data.total).toBe(1)
    }
  })

  it('多段：按 32000ms 切段并发，合并后按 offset_time 排序', async () => {
    const segments: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        segments.push(url)
        const start = Number(new URL(url).searchParams.get('start_time'))
        // 第二段 offset 更小，验证合并后排序
        return {
          data: danmaku(start === 0 ? 10 : start === 32000 ? 5 : 7),
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration: 70000 })
    expect(result.success).toBe(true)
    expect(segments).toHaveLength(3) // 0-32000 / 32000-64000 / 64000-70000
    if (result.success) {
      expect(result.data.danmaku_list.map((d) => d.offset_time)).toEqual([5, 7, 10])
      expect(result.data.total).toBe(3)
    }
  })

  it('单段失败 tolerate：其余段照常合并', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        const start = Number(new URL(url).searchParams.get('start_time'))
        if (start === 32000) throw new Error('segment-2 network down')
        return {
          data: danmaku(start === 0 ? 1 : 3),
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration: 70000 })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.danmaku_list.map((d) => d.offset_time)).toEqual([1, 3])
      expect(result.data.total).toBe(2)
    }
  })

  it('duration 超过 7 天保险丝时拒绝且不发请求', async () => {
    const h = routingAdapter({ '/aweme/v1/web/danmaku/get_v2/': danmaku(1) })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration: 604_800_001 })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error.kind).toBe('validation')
    expect(result.error.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'duration', message: expect.stringContaining('7 天') })])
    )
    expect(h.requests).toHaveLength(0)
  })

  it.each([
    ['7 天边界', 604_800_000, 604_768_000, 604_800_000],
    ['27 小时回放末段', 97_200_000, 97_168_000, 97_200_000]
  ])('%s 允许在 3 小时后的短区间获取弹幕', async (_label, duration, start_time, end_time) => {
    const h = routingAdapter({ '/aweme/v1/web/danmaku/get_v2/': danmaku(1) })
    const fetcher = createFetcherFromRegistry('douyin', stubbedRegistry, makeCtx(h.adapter))
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration, start_time, end_time })
    expect(result.success).toBe(true)
    expect(h.requests).toHaveLength(1)
    expect(result.success && result.data.total).toBe(1)
  })

  it('全部段都失败：返回失败信封（execute 的 tolerate 语义）', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async () => {
        throw new Error('network down')
      })
    )
    const result = await fetcher.fetchDanmakuList({ aweme_id: '1', duration: 70000 })
    expect(result.success).toBe(false)
  })
})

describe('search 的 multi-JSON', () => {
  it('粘连响应正确拆分合并：多个块按 data 合并', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        const url = config.url ?? ''
        const count = Number(new URL(url).searchParams.get('count') ?? '0')
        // general 搜索返回粘连 JSON（反爬形态）；第二页 count=1（目标 3 剩 1）
        const raw =
          count > 1
            ? '{"status_code":0,"has_more":1,"cursor":1,"data":[{"id":"a"}]}{"status_code":0,"has_more":1,"cursor":1,"data":[{"id":"b"}]}'
            : '{"status_code":0,"has_more":0,"cursor":0,"data":[{"id":"c"}]}'
        return { data: raw, status: 200, statusText: 'OK', headers: {}, config: config as never }
      })
    )
    const result = await fetcher.searchContent({ query: 'q', type: 'general', number: 3 })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.data).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
      // 粘连字符串是 general 独有的形态，标记据此判定（不靠 params）
      expect((result.data as Record<string, unknown>)[SEARCH_TYPE_FIELD]).toBe('general')
    }
  })

  it('无合法块时判反爬（kind: auth / COOKIE_EXPIRED）', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        return {
          data: '{"garbage":1}{"noise":2}', // 没有 cursor/has_more/data 的块
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.searchContent({ query: 'q', type: 'general' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('auth')
      expect(result.error.code).toBe('COOKIE_EXPIRED')
    }
  })

  it('user 搜索缺 user_list 判反爬（首页校验）', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        return {
          data: { status_code: 0, has_more: 0 }, // 缺 user_list
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.searchContent({ query: 'q', type: 'user' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('auth')
      expect(result.error.code).toBe('COOKIE_EXPIRED')
    }
  })

  it('Argus 拦截判 risk / ANTIBOT_PAGE，不再报成 cookie 失效', async () => {
    // searchJudge 绕开了 douyinJudge 的 verdictFromNonJsonBody（搜索的响应本来就
    // 可能是字符串），所以它必须自己认一次 Argus —— 否则风控拦截落进「非对象 → auth」
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(async (config) => {
        return {
          data: 'Blocked by ArgusSecurityPlugin Uifid Not Found',
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.searchContent({ query: 'q', type: 'general' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('auth')
      expect(result.error.code).toBe('VISITOR_ID_MISSING')
      expect(result.error.retryable).toBe(false)
    }
  })

  it('搜索撞验证页判 risk / CAPTCHA_REQUIRED，不再报成 cookie 失效', async () => {
    // 验证页既没有 user_list 也没有 data，不先认一次就会落进上面那条
    // 「两个数组都没有 → COOKIE_EXPIRED」，与 Argus 那次是同一类误判
    const fetcher = createFetcherFromRegistry(
      'douyin',
      douyinRegistry,
      makeCtx(async (config) => {
        return {
          data: { status_code: 0, verify_center_decision_conf: '{"verify_center":1}' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config: config as never
        }
      })
    )
    const result = await fetcher.searchContent({ query: 'q', type: 'general' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('CAPTCHA_REQUIRED')
      expect(result.error.retryable).toBe(false)
    }
  })

  // 验证中心只在响应头上下指令：HTTP 200，body 照常。这两条走完整 fetcher 链路，
  // 钉住 execute 真的把 headers 递给了 judge —— 只测 judge 本身看不出这一环断没断。
  // 显式挂 douyinJudge：makeCtx 默认不带平台 judge，不挂就是「2xx 即成功」
  const slideHeader = { 'x-vc-bdturing-parameters': Buffer.from('{"subtype":"slide","region":"cn"}').toString('base64') }
  const withHeaders = (data: unknown, headers: Record<string, string>) =>
    makeCtx(async (config) => ({ data, status: 200, statusText: 'OK', headers, config: config as never }), { judge: douyinJudge })

  it('作品详情：只有响应头说要验证 → risk / CAPTCHA_REQUIRED', async () => {
    const fetcher = createFetcherFromRegistry(
      'douyin',
      douyinRegistry,
      withHeaders({ status_code: 0, aweme_detail: { aweme_id: '1' } }, slideHeader)
    )
    const result = await fetcher.parseWork({ aweme_id: '1' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('risk')
      expect(result.error.code).toBe('CAPTCHA_REQUIRED')
      expect(result.error.retryable).toBe(false)
    }
  })

  it('搜索：只有响应头说要验证 → risk / CAPTCHA_REQUIRED', async () => {
    const fetcher = createFetcherFromRegistry('douyin', douyinRegistry, withHeaders({ status_code: 0, data: [], has_more: 0 }, slideHeader))
    const result = await fetcher.searchContent({ query: 'q', type: 'general' })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('CAPTCHA_REQUIRED')
  })

  it('验证参数带 fp / aid 时，验证页地址进 error.challenge（不开 debug）', async () => {
    // 钉住 execute 把 headers 也递给了 challenge 钩子：实测验证响应的 body 是 0 字节，
    // 只靠 body 的话这里拿不到任何东西
    const params = JSON.stringify({ code: 10000, subtype: 'slide', region: 'cn', fp: 'verify_synthetic_fp', aid: 6383 })
    const ctx = makeCtx(
      async (config) => ({
        data: '',
        status: 200,
        statusText: 'OK',
        headers: { 'x-vc-bdturing-parameters': Buffer.from(params).toString('base64') },
        config: config as never
      }),
      { judge: douyinJudge, challenge: parseDouyinCaptcha }
    )
    const result = await createFetcherFromRegistry('douyin', douyinRegistry, ctx).parseWork({ aweme_id: '1' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.code).toBe('CAPTCHA_REQUIRED')
      expect(result.error.challenge?.url).toContain('https://rmc.bytedance.com/verifycenter/captcha/v2?')
      expect(result.error.challenge?.type).toBe('slide')
      expect(result.error.challenge?.result).toBe(10000)
      expect('raw' in result.error).toBe(false)
    }
  })
})

describe('Argus 换参重试（retryOn + retryFresh，#188）', () => {
  /** 不真等：退避是 1s/2s/4s，注入空 sleep 让用例跑得完 */
  const noSleep = async (): Promise<void> => {}

  it('恒被拦：重试到上限（1 + 3 次）后返回失败信封', async () => {
    const urls: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(
        async (config) => {
          urls.push(config.url ?? '')
          return {
            // 一般拦截（不点名签名）才走 retryOn：判成 ANTIBOT_PAGE 且可重试
            data: 'Blocked by ArgusSecurityPlugin',
            status: 403,
            statusText: 'Forbidden',
            headers: {},
            config: config as never
          }
        },
        { judge: douyinJudge, sleep: noSleep }
      )
    )

    const result = await fetcher.fetchMusicInfo({ music_id: 'm1' })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.code).toBe('ANTIBOT_PAGE')
    expect(urls).toHaveLength(4) // DEFAULT_MAX_RETRIES(3) + 首次
  })

  it('点名签名的拦截（SIGNATURE_REFUSED）不重试 —— 重签补不出缺失的访客 id', async () => {
    // `Blocked by ArgusSecurityPlugin Uifid Not Found` 是 amagi 侧的签名问题
    // （cookie 里没有访客 id），retryFresh 换 msToken / a_bogus 对它无效，
    // 退避 1s/2s/4s 纯属浪费 —— 立即失败，把原因交给调用方
    const urls: string[] = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(
        async (config) => {
          urls.push(config.url ?? '')
          return {
            data: 'Blocked by ArgusSecurityPlugin Uifid Not Found',
            status: 403,
            statusText: 'Forbidden',
            headers: {},
            config: config as never
          }
        },
        { judge: douyinJudge, sleep: noSleep }
      )
    )

    const result = await fetcher.fetchMusicInfo({ music_id: 'm1' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.kind).toBe('auth')
      expect(result.error.code).toBe('VISITOR_ID_MISSING')
      expect(result.error.retryable).toBe(false)
    }
    expect(urls).toHaveLength(1) // 与上一条对比：不进退避循环
  })

  it('retryFresh：每次重试都换一整套参数（msToken 逐次不同）', async () => {
    const tokens: Array<string | null> = []
    const fetcher = createFetcherFromRegistry(
      'douyin',
      douyinRegistry,
      makeCtx(
        async (config) => {
          tokens.push(new URL(config.url ?? '').searchParams.get('msToken'))
          return { data: 'Blocked by ArgusSecurityPlugin', status: 403, statusText: 'Forbidden', headers: {}, config: config as never }
        },
        { judge: douyinJudge, sleep: noSleep }
      )
    )

    await fetcher.fetchMusicInfo({ music_id: 'm1' })
    expect(tokens).toHaveLength(4)
    expect(tokens.every((t) => typeof t === 'string' && t.length > 0)).toBe(true)
    // 这一条才是 retryFresh 的判据：原样重放的话四个 token 会一模一样，
    // 而 Argus 按单次请求的 token 组判定 —— 重放必然同样被拦
    expect(new Set(tokens).size).toBe(4)
  })

  it('第二次就通过时返回成功，不再往后重试', async () => {
    let calls = 0
    const fetcher = createFetcherFromRegistry(
      'douyin',
      stubbedRegistry,
      makeCtx(
        async (config) => {
          calls++
          const blocked = calls === 1
          return {
            data: blocked ? 'Blocked by ArgusSecurityPlugin' : { status_code: 0, music_info: { mid: 'm1' } },
            status: blocked ? 403 : 200,
            statusText: 'OK',
            headers: {},
            config: config as never
          }
        },
        { judge: douyinJudge, sleep: noSleep }
      )
    )

    const result = await fetcher.fetchMusicInfo({ music_id: 'm1' })
    expect(result.success).toBe(true)
    expect(calls).toBe(2)
  })

  it('没声明 retryOn 的端点（emojiList / 四条免鉴权）撞 Argus 只发一次', async () => {
    for (const method of ['fetchEmojiList', 'fetchGuestUserInfo'] as const) {
      let calls = 0
      const fetcher = createFetcherFromRegistry(
        'douyin',
        stubbedRegistry,
        makeCtx(
          async (config) => {
            calls++
            return { data: 'Blocked by ArgusSecurityPlugin', status: 403, statusText: 'Forbidden', headers: {}, config: config as never }
          },
          { judge: douyinJudge, sleep: noSleep }
        )
      )
      const result = await (fetcher as unknown as Record<string, (p: unknown) => Promise<{ success: boolean }>>)[method]({ unique_id: 'x' })
      expect(result.success, method).toBe(false)
      expect(calls, method).toBe(1)
    }
  })
})

describe('路由唯一性（修 #47/#48/#54）', () => {
  it('47 条路径互不重复', () => {
    const paths = routePathsOf(douyinRegistry)
    expect(paths).toHaveLength(47)
    expect(new Set(paths).size).toBe(47)
    expect(paths).toContain('/fetch_slides_info')
    expect(paths).toContain('/app_fetch_web_cookie_work')
  })

  it('parseWork 保留原路径 /fetch_one_work，其余 4 个作品端点各占新路径', () => {
    const paths = routePathsOf(douyinRegistry)
    expect(paths).toContain('/fetch_one_work')
    for (const p of ['/fetch_video_work', '/fetch_image_album_work', '/fetch_slides_work', '/fetch_text_work']) {
      expect(paths, p).toContain(p)
    }
    expect(paths.filter((p) => p === '/fetch_one_work')).toHaveLength(1)
  })
})
