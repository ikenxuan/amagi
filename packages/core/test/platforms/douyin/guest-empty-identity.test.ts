import { createClient } from 'amagi/client/createClient'
import { resetDouyinWebidCache } from 'amagi/platforms/douyin/web/webid'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'

const id = '7717560275599626191'
const fp = 'verify_server_shape_1234567890ABCDEFG'

describe('游客空包防护：真实设备字段保留，同一匿名身份不过度重试', () => {
  it('首页下发s_v_web_id及配对webid时保留给同一游客签名，不借账号字段', async () => {
    resetDouyinWebidCache()
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const response = (data: unknown, headers: AxiosResponse['headers'] = {}) => ({ data, headers, status: 200, statusText: 'OK', config })
      if (calls === 1) return response('', { 'set-cookie': ['__ac_nonce=fixture-nonce'] })
      if (calls === 2)
        return response('', {
          'set-cookie': ['ttwid=fixture-guest', 'UIFID_TEMP=fixture-uifid', 's_v_web_id=' + fp, 'sessionid=must-not-inherit'],
          cookie_ttwidinfo_webid: '123456789012345'
        })
      const url = new URL(config.url!)
      expect(config.headers.get('Cookie')).toContain('s_v_web_id=' + fp)
      expect(config.headers.get('Cookie')).not.toContain('sessionid')
      expect(url.searchParams.get('verifyFp')).toBe(fp)
      expect(url.searchParams.get('fp')).toBe(fp)
      expect(url.searchParams.get('webid')).toBe('123456789012345')
      expect(url.searchParams.get('uifid')).toBe('fixture-uifid')
      expect(config.headers.get('uifid')).toBe('fixture-uifid')
      expect(config.headers.get('User-Agent')).toContain('Mobile Safari')
      return response({ status_code: 0, aweme_detail: { aweme_id: id, is_aigc_media: true } })
    }
    const result = await createClient({
      douyin: { web: { cookie: 'ttwid=owner; sessionid=owner' } },
      request: { adapter }
    }).douyin.web.guest.work({ aweme_id: id })
    expect(result.success).toBe(true)
    expect(calls).toBe(3)
  })
  it('未下发webid不借其他ttwid的缓存，不伪造服务端webid', async () => {
    resetDouyinWebidCache()
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const headers =
        calls === 1
          ? { 'set-cookie': ['__ac_nonce=fixture-nonce'] }
          : calls === 2
            ? { 'set-cookie': ['ttwid=other-guest', 'UIFID_TEMP=other-uifid'] }
            : {}
      if (calls < 3) return { data: '', headers, status: 200, statusText: 'OK', config }
      expect(new URL(config.url!).searchParams.has('webid')).toBe(false)
      return { data: { status_code: 0, aweme_detail: { aweme_id: id } }, headers, status: 200, statusText: 'OK', config }
    }
    expect((await createClient({ request: { adapter } }).douyin.web.guest.work({ aweme_id: id })).success).toBe(true)
  })
  it('业务空200保留真实状态及安全诊断，停在同身份不重新初始化', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      const headers =
        calls === 1
          ? { 'set-cookie': ['__ac_nonce=n'] }
          : calls === 2
            ? { 'set-cookie': ['ttwid=t', 'UIFID_TEMP=u'] }
            : { 'content-length': '0', 'x-tt-system-error': '3' }
      return { data: '', headers, status: 200, statusText: 'OK', config }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    expect(await guest.work({ aweme_id: id })).toMatchObject({ success: false, error: { code: 'EMPTY_RESPONSE', http: { status: 200 } } })
    expect(guest.status()).toMatchObject({
      stopped: true,
      stopCode: 'EMPTY_RESPONSE',
      lastResponse: { stage: 'business', status: 200, contentLength: 0, systemError: 3 }
    })
    await guest.work({ aweme_id: id })
    expect(calls).toBe(3)
    expect(JSON.stringify(guest.status())).not.toContain('UIFID_TEMP=u')
  })
  it('首页200无nonce空壳报告安全阶段信息且不假初始化成功', async () => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return {
        data: '<html>precollect</html>',
        headers: { 'content-length': '2397', 'x-tt-system-error': '3' },
        status: 200,
        statusText: 'OK',
        config
      }
    }
    const guest = createClient({ request: { adapter } }).douyin.web.guest
    const result = await guest.initialize()
    expect(result.success).toBe(false)
    expect(guest.status()).toMatchObject({
      initialized: false,
      lastResponse: { stage: 'bootstrap', status: 200, contentLength: 2397, systemError: 3 }
    })
    await guest.work({ aweme_id: id })
    expect(calls).toBe(1)
  })
})
