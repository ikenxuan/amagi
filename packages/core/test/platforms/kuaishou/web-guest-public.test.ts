import amagi, { createBoundKuaishouFetcher, kuaishouFetcher } from 'amagi/index'
import { createKuaishouRoutes } from 'amagi/platforms/kuaishou/routes'
import { KuaishouVideoParamsSchema } from 'amagi/validation/kuaishou'
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import express from 'express'
import { afterEach, describe, expect, it } from 'vitest'

import { closeAllServers, listenOnRandomPort } from '../../helpers/listen'

const photoId = '3xpublicFixture'
const shareUrl = `https://fixture.m.chenzhongtech.com/fw/photo/${photoId}?kpn=NEBULA&shareToken=share-context-secret&cc=fixture`
const payload = { result: 1, photo: { photoId }, atlas: { list: ['a.webp'] }, untouched: [null, false] }
const fixture = (pages: unknown[]) => {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config)
    return { status: 200, statusText: 'OK', headers: {}, config, data: pages[requests.length - 1] }
  }
  return { adapter, requests }
}

afterEach(closeAllServers)

describe('游客兜底的公开 Fetcher 和 HTTP 入口', () => {
  it.each(['static', 'bound', 'client'] as const)('%s Fetcher 沿单次网络配置，保留选中 JSON 不合并', async (mode) => {
    const h = fixture([{ result: 1, old: true }, payload])
    const call = { adapter: h.adapter, timeout: 2456, proxy: false as const }
    const options = { photoId, shareUrl }
    const result =
      mode === 'static'
        ? await kuaishouFetcher.fetchVideoWork(options, 'account=not-forwarded', call)
        : mode === 'bound'
          ? await createBoundKuaishouFetcher('account=not-forwarded').fetchVideoWork(options, call)
          : await amagi().kuaishou.work(options, call)
    expect(result.success).toBe(true)
    expect(result.data).toEqual(payload)
    expect(h.requests).toHaveLength(2)
    expect(result.meta.attempts).toBe(2)
    for (const request of h.requests) {
      expect(request.timeout).toBe(2456)
      expect(request.proxy).toBe(false)
      expect(request.headers.get('Cookie')).toBeUndefined()
    }
    expect(h.requests[1]!.url).toBe('https://fixture.m.chenzhongtech.com/rest/wd/ugH5App/photo/simple/info?kpn=NEBULA')
    expect(h.requests[1]!.headers.get('Referer')).toBe(`https://fixture.m.chenzhongtech.com/fw/photo/${photoId}`)
  })

  it('旧兼容 schema 不丢新选项，并将 HTTP false 精确转换', () => {
    expect(KuaishouVideoParamsSchema.parse({ methodType: 'videoWork', photoId, shareUrl, guestFallback: 'false' })).toEqual({
      methodType: 'videoWork',
      photoId,
      shareUrl,
      guestFallback: false
    })
  })

  it.each(['true', 'false'] as const)('既有 /fetch_one_work 接收 guestFallback=%s，不新增路由', async (value) => {
    const h = fixture([{ result: 1 }, payload])
    const app = express()
    app.use('/api/kuaishou', createKuaishouRoutes('account=ignored', { adapter: h.adapter }))
    const { base } = await listenOnRandomPort(app)
    const query = new URLSearchParams({ photoId, shareUrl, guestFallback: value })
    const response = await fetch(`${base}/api/kuaishou/fetch_one_work?${query}`)
    const result = await response.json()
    expect(response.status).toBe(200)
    expect(result.success).toBe(true)
    expect(result.data).toEqual(value === 'true' ? payload : { result: 1 })
    expect(h.requests).toHaveLength(value === 'true' ? 2 : 1)
    expect(result.meta.endpoint).toBe('kuaishou.videoWork')
    expect(result.requestPath).not.toContain('share-context-secret')
  })

  it('非布尔 HTTP 开关本地失败且不发平台请求', async () => {
    const h = fixture([])
    const app = express()
    app.use('/api/kuaishou', createKuaishouRoutes('', { adapter: h.adapter }))
    const { base } = await listenOnRandomPort(app)
    const response = await fetch(`${base}/api/kuaishou/fetch_one_work?photoId=${photoId}&guestFallback=0`)
    const result = await response.json()
    expect(result.success).toBe(false)
    expect(result.error.kind).toBe('validation')
    expect(h.requests).toHaveLength(0)
  })
})

describe('新增匿名上下文隔离，不改变旧默认成功和重试', () => {
  it('完整请求不继承实例/单次 headers、auth、params 或 transform，保留 signal', async () => {
    const h = fixture([{ result: 1 }, payload])
    const controller = new AbortController()
    const result = await amagi({
      request: {
        adapter: h.adapter,
        headers: { Cookie: 'cookie-secret', Authorization: 'auth-secret', 'X-App-Sign': 'sign-secret' },
        auth: { username: 'account-secret', password: 'password-secret' },
        params: { token: 'query-secret' },
        transformRequest: () => 'transform-secret'
      },
      debug: true
    }).kuaishou.work(
      { photoId, shareUrl },
      {
        signal: controller.signal,
        timeout: 3456,
        proxy: false,
        headers: { Cookie: 'percall-secret' },
        params: { did: 'not-sent' }
      }
    )
    expect(result.success).toBe(true)
    for (const request of h.requests) {
      expect(request.headers.get('Cookie')).toBeUndefined()
      expect(request.headers.get('Authorization')).toBeUndefined()
      expect(request.headers.get('X-App-Sign')).toBeUndefined()
      expect(request.auth).toBeUndefined()
      expect(request.params).toBeUndefined()
      expect(request.signal).toBe(controller.signal)
      expect(request.timeout).toBe(3456)
      expect(request.data).not.toBe('transform-secret')
    }
    expect(JSON.stringify(result.meta)).not.toContain('share-context-secret')
  })

  it('旧默认缺少 photoId 的 fixture 仍原样返回，不自动启用增强身份校验', async () => {
    const raw = { result: 1, photo: { id: 'legacy' } }
    const h = fixture([raw])
    const result = await amagi({ request: { adapter: h.adapter } }).kuaishou.work({ photoId })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(raw)
    expect(h.requests).toHaveLength(1)
  })

  it('旧默认传输退避不因添加游客模式被全局禁用', async () => {
    let sends = 0
    const adapter: AxiosAdapter = async (config) => {
      sends += 1
      if (sends === 1) throw new AxiosError('fixture transient', 'ECONNRESET', config)
      return { status: 200, statusText: 'OK', headers: {}, config, data: payload }
    }
    const result = await amagi({ request: { adapter } }).kuaishou.work({ photoId })
    expect(result.success).toBe(true)
    expect(sends).toBe(2)
  })
})
