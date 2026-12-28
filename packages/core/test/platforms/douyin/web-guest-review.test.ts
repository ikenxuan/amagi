import { createClient } from 'amagi/client/createClient'
import axios from 'axios'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '7716191762217209103'
const reply = (
  config: Parameters<AxiosAdapter>[0],
  data: unknown,
  headers: AxiosResponse['headers'] = {},
  status = 200
): AxiosResponse => ({ status, statusText: 'OK', config, headers, data })
const bootstrapped = (respond: AxiosAdapter, onRequest?: () => void): AxiosAdapter => {
  let count = 0
  return async (config) => {
    count++
    onRequest?.()
    if (count === 1) return reply(config, '', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
    if (count === 2) return reply(config, '', { 'set-cookie': ['ttwid=synthetic-t', 'UIFID_TEMP=synthetic-u'] })
    return respond(config)
  }
}

describe('独立Standards审查四项缺口回归', () => {
  it.each([
    ['nonce', ['__ac_nonce=synthetic-n']],
    ['完整匿名Cookie', ['ttwid=synthetic-t', 'UIFID_TEMP=synthetic-u']]
  ])('首页text JSON验证码带%s仍第一GET即停', async (_label, cookies) => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      return reply(config, '{"status_code":10000,"verify_center_decision_conf":{"verify_hit":true}}', { 'set-cookie': cookies })
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = await guest.work({ aweme_id: ID })
    expect(result).toMatchObject({ success: false, error: { code: 'CAPTCHA_REQUIRED' } })
    expect(count).toBe(1)
    expect((await guest.initialize()).success).toBe(false)
    expect(count).toBe(1)
  })

  it.each([null, undefined, Number.MAX_SAFE_INTEGER + 2, {}, true])('filter_list无法精确归属ID %j有理由即拒绝', async (awemeId) => {
    const adapter = bootstrapped(async (config) =>
      reply(config, { status_code: 0, aweme_detail: { aweme_id: ID }, filter_list: [{ aweme_id: awemeId, filter_reason: 1 }] })
    )
    const result = await createClient({ request: { adapter } }).douyin.web.guest.work({ aweme_id: ID })
    expect(result).toMatchObject({ success: false, error: { code: 'PRIVATE' } })
  })

  it('明确OTHER-ID过滤对照不误拦也不删除响应字段', async () => {
    const data = { status_code: 0, aweme_detail: { aweme_id: ID }, filter_list: [{ aweme_id: 'OTHER-ID', filter_reason: 1 }] }
    const adapter = bootstrapped(async (config) => reply(config, data))
    const result = await createClient({ request: { adapter } }).douyin.web.guest.work({ aweme_id: ID })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data).toEqual(data)
  })

  it.each(['comments', 'commentReplies'] as const)('%s为null不冒充公开数组类型成功', async (method) => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0, comments: null, has_more: 0, cursor: 0 }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result =
      method === 'comments' ? await guest.comments({ aweme_id: ID }) : await guest.commentReplies({ aweme_id: ID, comment_id: '1' })
    expect(result).toMatchObject({ success: false, error: { code: 'EMPTY_RESPONSE' } })
  })

  it('全局proxy从A改B不能让已初始化游客身份切换出口', async () => {
    const previous = axios.defaults.proxy
    let count = 0
    try {
      axios.defaults.proxy = { host: 'fixture-global-a', port: 8080 }
      const adapter = bootstrapped(
        async (config) => reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } }),
        () => count++
      )
      const guest = createClient({ request: { adapter } }).douyin.web.guest
      expect((await guest.work({ aweme_id: ID })).success).toBe(true)
      axios.defaults.proxy = { host: 'fixture-global-b', port: 8080 }
      const result = await guest.work({ aweme_id: ID })
      expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
      expect(count).toBe(3)
    } finally {
      axios.defaults.proxy = previous
    }
  })

  it('全局httpsAgent变更同样不能绕过有效transport快照', async () => {
    const previous = axios.defaults.httpsAgent
    let count = 0
    try {
      axios.defaults.httpsAgent = { label: 'fixture-a' }
      const adapter = bootstrapped(
        async (config) => reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } }),
        () => count++
      )
      const guest = createClient({ request: { adapter } }).douyin.web.guest
      expect((await guest.work({ aweme_id: ID })).success).toBe(true)
      axios.defaults.httpsAgent = { label: 'fixture-b' }
      const result = await guest.work({ aweme_id: ID })
      expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
      expect(count).toBe(3)
    } finally {
      axios.defaults.httpsAgent = previous
    }
  })
})

// Added separately so the header-first invariant is exercised even for malformed JSON text.
describe('首页验证头优先安全解析异常', () => {
  it('验证头加破损JSON仍是CAPTCHA_REQUIRED且只一个GET', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      return reply(config, '{broken-json', { 'x-tt-verify-passport-decision': '{}' })
    }
    const result = await createClient({ request: { adapter } }).douyin.web.guest.initialize()
    expect(result).toMatchObject({ success: false, error: { code: 'CAPTCHA_REQUIRED' } })
    expect(count).toBe(1)
  })
})

describe('Spec最终复核游客作品列表最小身份', () => {
  it.each([
    ['musicWorks', [null]],
    ['musicWorks', [{ music: { id_str: ID } }]],
    ['mixWorks', [{ mix_info: { mix_id: ID } }]],
    ['mixWorks', [{ aweme_id: Number.MAX_SAFE_INTEGER + 2, mix_info: { mix_id: ID } }]]
  ] as const)('%s条目无精确作品ID不假成功', async (method, list) => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0, aweme_list: list, has_more: 0 }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = method === 'musicWorks' ? await guest.musicWorks({ music_id: ID }) : await guest.mixWorks({ mix_id: ID })
    expect(result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
  })
  it('合法空音乐/合集列表仍成功，合法条目原样保留', async () => {
    const adapter = bootstrapped(async (config) => reply(config, { status_code: 0, aweme_list: [], has_more: 0 }))
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect((await guest.musicWorks({ music_id: ID })).success).toBe(true)
    expect((await guest.mixWorks({ mix_id: ID })).success).toBe(true)
    const data = { status_code: 0, aweme_list: [{ aweme_id: ID, mix_info: { mix_id: ID } }], has_more: 0 }
    const valid = createClient({ request: { adapter: bootstrapped(async (config) => reply(config, data)) } }).douyin.web.guest
    const result = await valid.mixWorks({ mix_id: ID })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data).toEqual(data)
  })
})
