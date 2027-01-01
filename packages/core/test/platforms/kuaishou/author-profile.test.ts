import amagi, { createBoundKuaishouFetcher, type KuaishouAuthorProfileFields, kuaishouFetcher } from 'amagi/index'
import { createKuaishouRoutes } from 'amagi/platforms/kuaishou/routes'
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import express from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { closeAllServers, listenOnRandomPort } from '../../helpers/listen'

const params = { principalId: 'fixtureAuthorEid' }
const userProfile = { userDefineId: 'fixtureHandle', ownerCount: { like: 0, fan: '12' } } satisfies KuaishouAuthorProfileFields
const payload = { result: 1, userProfile, extra: { untouched: true } }
const fixture = (data: unknown, status = 200) => {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config)
    return { status, statusText: '', headers: {}, config, data }
  }
  return { adapter, requests }
}

afterEach(closeAllServers)

describe('快手 PC 作者主页', () => {
  it.each(['client', 'static', 'bound', 'http'] as const)('%s 单次 POST 作者 eid，原样保留零值和缺键', async (mode) => {
    const { adapter, requests } = fixture(payload)
    if (mode === 'http') {
      const app = express()
      app.use('/api/kuaishou', createKuaishouRoutes('', { adapter }))
      const { base } = await listenOnRandomPort(app)
      const url = `${base}/api/kuaishou/fetch_author_profile`
      const missing = await fetch(url)
      expect(await missing.json()).toMatchObject({ success: false, error: { kind: 'validation' } })
      expect(requests).toHaveLength(0)
      const response = await fetch(`${url}?${new URLSearchParams(params)}`)
      expect(response.status).toBe(200)
      const result = await response.json()
      expect(result.success).toBe(true)
      expect(result.data).toEqual(payload)
    } else {
      const result =
        mode === 'client'
          ? await amagi().kuaishou.authorProfile(params, { adapter })
          : mode === 'static'
            ? await kuaishouFetcher.fetchAuthorProfile(params, '', { adapter })
            : await createBoundKuaishouFetcher('').fetchAuthorProfile(params, { adapter })
      expect(result.success).toBe(true)
      expect(result.data).toEqual(payload)
      expect(result.meta).toMatchObject({ endpoint: 'kuaishou.authorProfile', attempts: 1 })
    }
    expect(requests).toHaveLength(1)
    const request = requests[0]!
    const url = new URL(request.url!)
    expect(url.origin + url.pathname).toBe('https://www.kuaishou.com/rest/v/profile/user')
    expect(request.method).toBe('post')
    expect(request.data).toBe(JSON.stringify({ user_id: params.principalId }))
  })

  it.each(['', '   '])('空作者 ID 不发送请求：%j', async (principalId) => {
    const { adapter, requests } = fixture(payload)
    const result = await amagi().kuaishou.authorProfile({ principalId }, { adapter })
    expect(result).toMatchObject({ success: false, error: { kind: 'validation' } })
    expect(requests).toHaveLength(0)
  })

  it.each([
    [2, 'RATE_LIMITED'],
    [50, 'INTERNAL_ERROR'],
    [2001, 'CAPTCHA_REQUIRED']
  ] as const)('result=%i 停止，不切换到其他主页接口', async (result, code) => {
    const { adapter, requests } = fixture({ result })
    expect(await amagi().kuaishou.authorProfile(params, { adapter })).toMatchObject({ success: false, error: { code } })
    expect(requests).toHaveLength(1)
  })

  it.each([403, 429, 503])('HTTP %i 不重试', async (status) => {
    const { adapter, requests } = fixture({}, status)
    expect((await amagi().kuaishou.authorProfile(params, { adapter })).success).toBe(false)
    expect(requests).toHaveLength(1)
  })

  it('网络错误不重试', async () => {
    const adapter = vi.fn<AxiosAdapter>().mockRejectedValue(new AxiosError('offline', 'ECONNRESET'))
    expect((await amagi().kuaishou.authorProfile(params, { adapter })).success).toBe(false)
    expect(adapter).toHaveBeenCalledTimes(1)
  })
})
