import { createClient } from 'amagi/client/createClient'
import { resolveDouyinWork } from 'amagi/platforms/douyin/resolve-work'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '7716191762217209103'
const reply = (
  config: Parameters<AxiosAdapter>[0],
  data: unknown,
  headers: AxiosResponse['headers'] = {},
  status = 200
): AxiosResponse => ({ status, statusText: 'OK', config, headers, data })

describe('作品resolver使用真正匿名签名Web入口', () => {
  it('未提供 guest 的旧客户端继续使用注入的 work', async () => {
    const adapter: AxiosAdapter = async (config) => reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })
    const { web, app } = createClient({ request: { adapter } }).douyin
    const result = await resolveDouyinWork({ web: { work: web.work, slidesInfo: web.slidesInfo }, app }, ID, {
      requestConfig: { adapter },
      guestSlidesInfo: false,
      webCookieFallback: false
    })
    expect(result.detail?.aweme_id).toBe(ID)
  })

  it('默认先PC公开初始化再移动重签，不使用旧完整Android免签或已有账号', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Authorization')).toBeUndefined()
      if (count === 1) {
        expect(config.headers.get('Cookie')).toBeUndefined()
        return reply(config, '', { 'set-cookie': ['__ac_nonce=synthetic-n'] })
      }
      if (count === 2) return reply(config, '', { 'set-cookie': ['ttwid=synthetic-t', 'UIFID_TEMP=synthetic-u'] })
      const url = new URL(config.url!)
      expect(url.pathname).toBe('/aweme/v1/web/aweme/detail/')
      expect(url.searchParams.get('aid')).toBe('6383')
      expect(url.searchParams.has('a_bogus')).toBe(true)
      expect(config.headers.get('Cookie')).not.toContain('BOUND')
      return reply(config, { status_code: 0, aweme_detail: { aweme_id: ID } })
    }
    const client = createClient({
      douyin: { web: { cookie: 'sessionid=BOUND' } },
      request: { adapter, headers: { Authorization: 'Bearer BOUND', Origin: 'https://open.douyin.com' } }
    })
    const result = await resolveDouyinWork(client.douyin, ID)
    expect(result.result.success).toBe(true)
    expect(result.detail).toMatchObject({ aweme_id: ID })
    expect(result.source).toBe('guest-web')
    expect(count).toBe(3)
  })

  it('默认匿名路线验证码后不尝试slidesinfo或已有CK App', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      return reply(config, '', { 'x-tt-verify-passport-decision': '{}' })
    }
    const client = createClient({ douyin: { web: { cookie: 'sessionid=BOUND' } }, request: { adapter } })
    const result = await resolveDouyinWork(client.douyin, ID)
    expect(result.result).toMatchObject({ success: false, error: { code: 'CAPTCHA_REQUIRED' } })
    expect(result.steps).toHaveLength(1)
    expect(count).toBe(1)
  })
})
