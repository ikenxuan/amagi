import { createFetcherFromRegistry } from 'amagi/client/fetcher'
import type { ClientCtx } from 'amagi/client/fetcher'
import { douyinRegistry } from 'amagi/platforms/douyin'
import { douyinSign } from 'amagi/platforms/douyin/web/sign'
import { HttpClient } from 'amagi/transport/client'
import type { AxiosAdapter } from 'axios'
import { expect, it, vi } from 'vitest'

const mobileUa = 'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'

it('web-mobile 使用发送的移动浏览器 UA 签名，默认回复仍用 X-Bogus', async () => {
  const ab = vi.spyOn(douyinSign, 'AB').mockReturnValue('signed-ab')
  const xb = vi.spyOn(douyinSign, 'XB').mockReturnValue('signed-xb')
  const requests: Array<{ url: URL; ua: unknown }> = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push({ url: new URL(config.url!), ua: config.headers.get('User-Agent') })
    return { data: { status_code: 0, comments: [], has_more: 0, cursor: 0 }, status: 200, statusText: 'OK', headers: {}, config }
  }
  const http = new HttpClient({ headers: { 'User-Agent': 'desktop-test' }, requestConfig: { adapter } })
  const ctx: ClientCtx = {
    clientId: 'test',
    platform: 'douyin',
    cookie: '',
    userAgent: 'desktop-test',
    requestConfig: {},
    send: (spec, reason) => http.send(spec, reason)
  }
  const fetcher = createFetcherFromRegistry('douyin', douyinRegistry, ctx)
  const result = await fetcher.fetchCommentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'web-mobile' })
  expect(result.success).toBe(true)
  expect(ab).toHaveBeenCalledWith(expect.any(String), mobileUa)
  expect(xb).not.toHaveBeenCalled()
  expect(requests[0].ua).toBe(mobileUa)
  expect(requests[0].url.searchParams.get('a_bogus')).toBe('signed-ab')
  await fetcher.fetchCommentReplies({ aweme_id: '1', comment_id: '2' })
  expect(xb).toHaveBeenCalledWith(expect.any(String), 'desktop-test')
  expect(requests[1].url.searchParams.get('X-Bogus')).toBe('signed-xb')
  expect(requests[1].ua).toBe('desktop-test')
})
