import { createClient } from 'amagi/client/createClient'
import { createFetcherFromRegistry } from 'amagi/client/fetcher'
import type { ClientCtx } from 'amagi/client/fetcher'
import { douyinRegistry } from 'amagi/platforms/douyin'
import { HttpClient } from 'amagi/transport/client'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

import { createDouyinAppSessionSnapshot, signedAppResponse } from '../../helpers/douyin-app-session'
import { unsignRegistry } from '../../helpers/unsign'

const images = ['image-1', 'image-2'].map((uri) => {
  const resource = { uri, height: 100, width: 100, url_list: ['https://example.invalid/' + uri, 'https://example.invalid/backup/' + uri] }
  return { origin_url: resource, crop_url: resource, medium_url: resource, download_url: resource }
})
const rows = [
  { cid: 'r0', text: '无图', image_list: null },
  { cid: 'r1', text: '单图', image_list: images.slice(0, 1) },
  { cid: 'r2', text: '', image_list: images },
  { cid: 'r3', text: '空数组', image_list: [] }
]

it('App 回复原有返回逻辑保留无图、单图、多图和空文字', async () => {
  const signerBaseUrl = 'http://127.0.0.1:8793'
  const adapter: AxiosAdapter = async (config) => ({
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data:
      config.url === signerBaseUrl + '/v1/app/sign'
        ? signedAppResponse(config.data, { 'X-Khan': 'test-signature' })
        : { status_code: 0, comments: rows, cursor: 20, has_more: 0, total: 4 }
  })
  const result = await createClient({
    douyin: { app: { signerBaseUrl, session: createDouyinAppSessionSnapshot() } },
    request: { adapter }
  }).douyin.app.commentReplies({ aweme_id: '1', comment_id: '2', number: 4 })
  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.comments).toEqual(rows)
    expect(result.data.comments[2].image_list).toHaveLength(2)
    expect(result.data.comments[2].image_list?.[1].origin_url.uri).toBe('image-2')
  }
})

describe('Web 回复分页保留每条评论的整个图片数组', () => {
  it.each(['web', 'web-mobile'] as const)('%s 模式连续分页后图片和父楼关联不变', async (request_mode) => {
    const cursors: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const cursor = new URL(config.url!).searchParams.get('cursor')!
      cursors.push(cursor)
      const second = cursor !== '0'
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          status_code: 0,
          comments: (second ? rows.slice(3) : rows.slice(0, 3)).map((row) => ({ ...row, reply_id: 'parent' })),
          cursor: second ? 90 : 37,
          has_more: second ? 0 : 1,
          total: 4
        }
      }
    }
    const http = new HttpClient({ requestConfig: { adapter } })
    const ctx: ClientCtx = {
      clientId: 'test',
      platform: 'douyin',
      cookie: 'sessionid=test',
      userAgent: 'test-ua',
      requestConfig: {},
      send: (spec, reason) => http.send(spec, reason)
    }
    const result = await createFetcherFromRegistry('douyin', unsignRegistry(douyinRegistry), ctx).fetchCommentReplies({
      aweme_id: '1',
      comment_id: 'parent',
      number: 4,
      request_mode
    })
    expect(result.success).toBe(true)
    expect(cursors).toEqual(['0', '37'])
    if (result.success) {
      expect(result.data.comments).toEqual(rows.map((row) => ({ ...row, reply_id: 'parent' })))
      expect(result.data.comments[2].image_list?.map((image) => image.origin_url.uri)).toEqual(['image-1', 'image-2'])
      expect(result.data.cursor).toBe(90)
    }
  })
})

// 回归来自同CIDJSON的字段形态，不把类型补充变成响应值填充或删减。
it.each(['web', 'web-mobile'] as const)('%s 正式返回保留新增字段、空值和缺省图片资源，不伪填', async (request_mode) => {
  const resource = images[0].origin_url
  const row = {
    cid: 'reply',
    reply_id: 'parent',
    text: '',
    ...(request_mode === 'web-mobile' ? { comment_token: 'fixture-token' } : {}),
    reply_to_username: '目标',
    reply_to_userid: 'user',
    reply_to_user_sec_id: 'sec',
    image_list: [
      { origin_url: resource, crop_url: resource, medium_url: resource, ...(request_mode === 'web' ? { thumb_url: resource } : {}) }
    ],
    user: {
      cover_url: null,
      ban_user_functions: [],
      follow_area: null,
      ...(request_mode === 'web'
        ? { aweme_control: { can_comment: true, can_forward: false, can_share: true, can_show_comment: true }, follow_status: 0 }
        : {})
    }
  }
  const adapter: AxiosAdapter = async (config) => ({
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data: { status_code: 0, comments: [row], cursor: 1, has_more: 0, total: 1 }
  })
  const http = new HttpClient({ requestConfig: { adapter } })
  const ctx: ClientCtx = {
    clientId: 'test',
    platform: 'douyin',
    cookie: '',
    userAgent: 'test-ua',
    requestConfig: {},
    send: (spec, reason) => http.send(spec, reason)
  }
  const result = await createFetcherFromRegistry('douyin', unsignRegistry(douyinRegistry), ctx).fetchCommentReplies({
    aweme_id: 'work',
    comment_id: 'parent',
    number: 1,
    request_mode
  })
  expect(result.success).toBe(true)
  if (!result.success) return
  expect(result.data.comments).toEqual([row])
  expect(Object.hasOwn(result.data.comments[0].image_list![0], 'download_url')).toBe(false)
  expect(Object.hasOwn(result.data.comments[0], 'comment_token')).toBe(request_mode === 'web-mobile')
})
