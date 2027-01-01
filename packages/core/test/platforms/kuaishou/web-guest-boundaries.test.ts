import { createRequire } from 'node:module'

import amagi from 'amagi/index'
import { createKuaishouRoutes } from 'amagi/platforms/kuaishou/routes'
import { TransportError } from 'amagi/transport/client'
import type { AxiosAdapter } from 'axios'
import type { Request as ExpressRequest, Response as ExpressResponse } from 'express'
import { describe, expect, it } from 'vitest'

const photoId = '3xBoundaryFixture'
const ticket = 'synthetic-boundary-ticket'
const shareUrl = `https://c.kuaishou.com/fw/photo/${photoId}?shareToken=${ticket}`
const photo = { result: 1, photo: { photoId } }

const fixture = (pages: unknown[]) => {
  let sends = 0
  const adapter: AxiosAdapter = async (config) => ({
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data: pages[sends++]
  })
  return { client: amagi({ request: { adapter }, debug: true }), sends: () => sends }
}

describe('审查 R1：增强失败诊断完整脱敏', () => {
  it.each(['main', 'guest'] as const)('%s 验证码和字符串业务码不回显票据或 raw', async (where) => {
    for (const failure of [
      { result: 2001, captchaConfig: JSON.stringify({ url: `https://captcha.zt.kuaishou.com/iframe/index.html?shareToken=${ticket}` }) },
      { result: 2, code: ticket, error_msg: ticket }
    ]) {
      const h = fixture(where === 'main' ? [failure] : [{ result: 1 }, failure])
      const result = await h.client.kuaishou.work({ photoId, shareUrl })
      expect(result.success).toBe(false)
      expect(result.error?.challenge).toBeUndefined()
      expect(result.error?.platform).toBeUndefined()
      expect(result.error?.raw).toBeUndefined()
      expect(JSON.stringify(result)).not.toContain(ticket)
      expect(h.sends()).toBe(where === 'main' ? 1 : 2)
    }
  })

  it.each(['identity', 'later-judge'] as const)('%s getter 异常不回显原 message/cause', async (kind) => {
    let reads = 0
    const raw =
      kind === 'identity'
        ? {
            result: 1,
            get photo(): unknown {
              throw new Error(ticket)
            }
          }
        : {
            result: 1,
            photo: { photoId },
            get code(): unknown {
              if (++reads > 1) throw new Error(ticket)
              return undefined
            }
          }
    const h = fixture([raw])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result)).not.toContain(ticket)
    expect(h.sends()).toBe(1)
  })
  it.each(['forged-transport', 'throwing-proxy'] as const)('%s identity throwable 必须安全失败', async (kind) => {
    const cause =
      kind === 'forged-transport'
        ? new TransportError({ kind: 'network', code: 'NETWORK_ERROR', message: ticket, attempts: 1, url: shareUrl })
        : new Proxy(
            {},
            {
              getPrototypeOf() {
                throw new Error(ticket)
              }
            }
          )
    const h = fixture([
      {
        result: 1,
        get photo(): unknown {
          throw cause
        }
      }
    ])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result)).not.toContain(ticket)
    expect(h.sends()).toBe(1)
  })
})

describe('审查 R2：仅增强模式增加显式验证码判定', () => {
  it.each([undefined, false])('旧模式 guestFallback=%s 保留非空配置的旧成功契约', async (guestFallback) => {
    const raw = { ...photo, captchaConfig: { url: 'https://captcha.zt.kuaishou.com/config' } }
    const h = fixture([raw])
    const result = await h.client.kuaishou.work({ photoId, guestFallback })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(raw)
    expect(h.sends()).toBe(1)
  })

  it.each([true, 'true'])('显式验证码标记 %s 停止请求', async (captchaConfig) => {
    const h = fixture([{ result: 1, captchaConfig }, photo])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(h.sends()).toBe(1)
    expect(result.error?.code).toBe('CAPTCHA_REQUIRED')
  })

  it.each([{}, false, null, '', ' {} ', 'false', []].map((captchaConfig) => ({ captchaConfig })))(
    '增强模式空配置 $captchaConfig 不误杀有效详情',
    async ({ captchaConfig }) => {
      const raw = { ...photo, captchaConfig }
      const h = fixture([raw])
      const result = await h.client.kuaishou.work({ photoId, shareUrl })
      expect(result.success).toBe(true)
      expect(result.data).toEqual(raw)
      expect(h.sends()).toBe(1)
    }
  )
})

describe('审查 R3：只取短链头，销毁或取消所有支持的流', () => {
  it.each([0, 1500])('内置 fetch adapter timeout=%s 取消 WHATWG 流，不读取 HTML', async (timeout) => {
    let sends = 0
    let cancelled = 0
    let consumed = 0
    const redirects: RequestRedirect[] = []
    const credentials: RequestCredentials[] = []
    const fakeFetch = async (input: Request | URL | string, init?: RequestInit) => {
      const request = new Request(input, init)
      redirects.push(request.redirect)
      credentials.push(request.credentials)
      sends += 1
      if (request.method === 'GET') {
        return new globalThis.Response(
          new ReadableStream(
            {
              pull() {
                consumed += 1
              },
              cancel() {
                cancelled += 1
              }
            },
            { highWaterMark: 0 }
          ),
          { status: 302, headers: { Location: shareUrl } }
        )
      }
      return new globalThis.Response(JSON.stringify(sends === 1 ? { result: 1 } : photo), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }
    const result = await amagi({
      request: { adapter: 'fetch', env: { fetch: fakeFetch }, timeout, withCredentials: true },
      debug: true
    }).kuaishou.work({
      photoId,
      shareUrl: 'https://v.kuaishou.com/boundaryShort'
    })
    expect(result.success).toBe(true)
    expect(sends).toBe(3)
    expect.soft(redirects).toEqual(['manual', 'manual', 'manual'])
    expect.soft(credentials).toEqual(['omit', 'omit', 'omit'])
    expect.soft(JSON.stringify(result.meta)).not.toContain('boundaryShort')
    expect(cancelled).toBe(1)
    // Headers-only transport cancels the original before Axios can pre-pull a wrapper.
    expect(consumed).toBe(0)
  })

  it.each(['destroy', 'cancel'] as const)('%s 清理失败安全停止，不补游客', async (method) => {
    let sends = 0
    const adapter: AxiosAdapter = async (config) => ({
      status: ++sends === 1 ? 200 : 302,
      statusText: 'OK',
      headers: { Location: shareUrl },
      config,
      data:
        sends === 1
          ? { result: 1 }
          : {
              [method]: () => {
                throw new Error(ticket)
              }
            }
    })
    const result = await amagi({ request: { adapter }, debug: true }).kuaishou.work({
      photoId,
      shareUrl: 'https://v.kuaishou.com/boundaryShort'
    })
    expect(result.success).toBe(false)
    expect(sends).toBe(2)
    expect(JSON.stringify(result)).not.toContain(ticket)
  })
})

const require = createRequire(import.meta.url)
const expressRequire = createRequire(require.resolve('express/package.json'))
const qs = expressRequire('qs') as { parse: (value: string) => ExpressRequest['query'] }

describe('审查 R4：支持的扩展 query parser 路径脱敏', () => {
  it.each(['shareUrl', 'shareUrl[]', 'shareUrl[0]', 'shareUrl[1]'])('%s 解析成分享上下文后 requestPath 仍脱敏', async (key) => {
    const h = fixture([{ result: 1 }, photo])
    let sends = 0
    const adapter: AxiosAdapter = async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: ++sends === 1 ? { result: 1 } : photo
    })
    const router = createKuaishouRoutes('', { adapter })
    type Layer = { route?: { path: string; stack: { handle: (req: ExpressRequest, res: ExpressResponse) => Promise<void> }[] } }
    const layer = (router.stack as Layer[]).find((item) => item.route?.path === '/fetch_one_work')!
    const query = new URLSearchParams({ photoId, [key]: shareUrl }).toString()
    let output: unknown
    const response = {
      json(value: unknown) {
        output = value
        return response
      }
    }
    await layer.route!.stack[0]!.handle(
      { query: qs.parse(query), originalUrl: `/api/kuaishou/fetch_one_work?${query}` } as ExpressRequest,
      response as unknown as ExpressResponse
    )
    expect((output as { success: boolean }).success).toBe(true)
    expect(sends).toBe(2)
    expect(JSON.stringify(output)).not.toContain(ticket)
    expect(h.sends()).toBe(0)
  })
})
