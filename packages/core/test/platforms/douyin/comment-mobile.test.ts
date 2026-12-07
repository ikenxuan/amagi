import { createFetcherFromRegistry } from 'amagi/client/fetcher'
import type { ClientCtx } from 'amagi/client/fetcher'
import { douyinRegistry } from 'amagi/platforms/douyin'
import { HttpClient } from 'amagi/transport/client'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

import { unsignRegistry } from '../../helpers/unsign'

const mobileUa = 'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'
const makeFetcher = (response: unknown) => {
  const requests: Array<{ url: URL; headers: Record<string, unknown> }> = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push({
      url: new URL(config.url!),
      headers: Object.fromEntries(Object.entries(config.headers).map(([k, v]) => [k.toLowerCase(), v]))
    })
    return { status: 200, statusText: 'OK', headers: {}, config, data: response }
  }
  const http = new HttpClient({ requestConfig: { adapter } })
  const ctx: ClientCtx = {
    clientId: 'test',
    platform: 'douyin',
    cookie: 'sessionid=test',
    userAgent: 'desktop-test',
    requestConfig: {},
    send: (spec, reason) => http.send(spec, reason)
  }
  return { fetcher: createFetcherFromRegistry('douyin', unsignRegistry(douyinRegistry), ctx), requests }
}

describe('Web 评论可选 web-mobile 请求模式', () => {
  it('一级评论保留 Web URL，切换完整参数、移动头和指定评论定位', async () => {
    const h = makeFetcher({ status_code: 0, comments: [], has_more: 0, cursor: 0 })
    const result = await h.fetcher.fetchWorkComments({
      aweme_id: '7713485319828411882',
      request_mode: 'web-mobile',
      insert_ids: ['7714550435768501049']
    })
    expect(result.success).toBe(true)
    const { url, headers } = h.requests[0]
    expect(url.origin + url.pathname).toBe('https://www.douyin.com/aweme/v1/web/comment/list/')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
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
      region: 'CN',
      insert_ids: '7714550435768501049'
    })
    expect(url.searchParams.has('pc_client_type')).toBe(false)
    expect(url.searchParams.has('request_mode')).toBe(false)
    expect(headers).toMatchObject({
      'user-agent': mobileUa,
      origin: 'https://open.douyin.com',
      referer: 'https://open.douyin.com/',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"'
    })
  })

  it('二级回复保留两张不同图片，不把空文字过滤掉', async () => {
    const resource = (uri: string) => ({ uri, width: 100, height: 100, url_list: ['https://example.invalid/' + uri] })
    const images = ['image-1', 'image-2'].map((uri) => ({
      origin_url: resource(uri),
      crop_url: resource(uri),
      medium_url: resource(uri),
      download_url: resource(uri)
    }))
    const h = makeFetcher({
      status_code: 0,
      comments: [{ cid: '7714564170880107283', text: '', reply_id: '7713576785611572027', image_list: images }],
      has_more: 0,
      cursor: 50
    })
    const result = await h.fetcher.fetchCommentReplies({
      aweme_id: '7713485319828411882',
      comment_id: '7713576785611572027',
      request_mode: 'web-mobile',
      number: 5
    })
    expect(result.success).toBe(true)
    expect(h.requests[0].url.pathname).toBe('/aweme/v1/web/comment/list/reply/')
    expect(h.requests[0].url.searchParams.get('aid')).toBe('1128')
    expect(h.requests[0].headers['user-agent']).toBe(mobileUa)
    if (result.success) expect(result.data.comments[0]).toMatchObject({ text: '', image_list: images })
  })

  it('默认模式仍为普通 Web 查询，不污染后续请求', async () => {
    const h = makeFetcher({ status_code: 0, comments: [], has_more: 0, cursor: 0 })
    await h.fetcher.fetchWorkComments({ aweme_id: '1', request_mode: 'web-mobile' })
    await h.fetcher.fetchWorkComments({ aweme_id: '1' })
    expect(h.requests[1].url.searchParams.get('aid')).toBe('6383')
    expect(h.requests[1].url.searchParams.get('device_platform')).toBe('webapp')
    expect(h.requests[1].headers['user-agent']).not.toBe(mobileUa)
  })

  it('未填或空的 insert_ids 不添加字段，普通模式保留原查询顺序', async () => {
    const h = makeFetcher({ status_code: 0, comments: [], has_more: 0, cursor: 0 })
    await h.fetcher.fetchWorkComments({ aweme_id: '1', insert_ids: [] })
    expect(h.requests[0].url.searchParams.has('insert_ids')).toBe(false)
    expect([...h.requests[0].url.searchParams.keys()].slice(0, 10)).toEqual([
      'device_platform',
      'aid',
      'channel',
      'aweme_id',
      'cursor',
      'count',
      'item_type',
      'whale_cut_token',
      'cut_version',
      'rcFT'
    ])
  })

  it('未知模式校验失败且不发送请求', async () => {
    const h = makeFetcher({ status_code: 0, comments: [] })
    // @ts-expect-error 故意非法输入，同时验证公开类型和运行期校验
    const result = await h.fetcher.fetchCommentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'unknown' })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(0)
  })

  it('旧 mobile-app 名称被拒绝且不发送请求', async () => {
    const h = makeFetcher({ status_code: 0, comments: [] })
    // @ts-expect-error 旧名称已从 Web 请求公开类型中移除
    const result = await h.fetcher.fetchCommentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'mobile-app' })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(0)
  })
})
