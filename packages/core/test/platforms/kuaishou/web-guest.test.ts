import amagi from 'amagi/index'
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it } from 'vitest'

const photoId = '3xguestfixture'
const shareUrl = `https://c.kuaishou.com/fw/photo/${photoId}?kpn=NEBULA&cc=share-fixture&shareToken=fixture-token&userId=not-forwarded`

describe('公开快手作品按需 Web 游客兜底', () => {
  it('result=1 空详情且有官方分享上下文时补一次当前 H5 请求，返回该原始 JSON', async () => {
    const requests: InternalAxiosRequestConfig[] = []
    const payload = {
      result: 1,
      photo: { photoId, caption: 'fixture', ext_params: '{"atlas":{"list":["a.webp"]}}' },
      atlas: { list: ['a.webp'] },
      futureField: { untouched: true }
    }
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      return { status: 200, statusText: 'OK', headers: {}, config, data: requests.length === 1 ? { result: 1, oldOnly: true } : payload }
    }
    const result = await amagi({ request: { adapter }, debug: true }).kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(true)
    expect(requests).toHaveLength(2)
    expect(result.data).toEqual(payload)
    expect(result.data).not.toHaveProperty('oldOnly')
    expect(result.meta.attempts).toBe(2)
    expect(requests[0]!.data).toBe(JSON.stringify({ photoId }))
    expect(requests[1]!.url).toBe('https://c.kuaishou.com/rest/wd/ugH5App/photo/simple/info?kpn=NEBULA')
    expect(requests[1]!.data).toBe(
      JSON.stringify({ photoId, isLongVideo: false, shareToken: 'fixture-token', kpn: 'NEBULA', shareChannel: 'share-fixture' })
    )
  })
})

describe('公开SDK短链按需展开与单发停止', () => {
  it('空详情才一次GET短链拿302，不读HTML，随后一次游客POST', async () => {
    const requests: InternalAxiosRequestConfig[] = []
    const payload = { result: 1, photo: { photoId }, atlas: { list: ['fixture.webp'] } }
    let destroyed = false
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      if (requests.length === 2) {
        return {
          status: 302,
          statusText: 'Found',
          headers: { Location: shareUrl, 'Set-Cookie': 'session=ignored' },
          config,
          data: {
            destroy: () => {
              destroyed = true
            }
          }
        }
      }
      return { status: 200, statusText: 'OK', headers: {}, config, data: requests.length === 1 ? { result: 1 } : payload }
    }
    const result = await amagi({ request: { adapter }, debug: true }).kuaishou.work({
      photoId,
      shareUrl: 'https://v.kuaishou.com/fixtureShort'
    })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(payload)
    expect(requests.map((r) => r.method)).toEqual(['post', 'get', 'post'])
    expect(requests[1]!.url).toBe('https://v.kuaishou.com/fixtureShort')
    expect(requests[1]!.maxRedirects).toBe(0)
    expect(requests[1]!.responseType).toBe('stream')
    expect(destroyed).toBe(true)
    expect(result.meta.attempts).toBe(3)
    expect(result.meta.trace?.map((r) => r.reason)).toEqual(['initial', 'prepare', 'prepare'])
    expect(JSON.stringify(result.meta.trace)).not.toContain('fixture-token')
    expect(requests[2]!.headers.get('Cookie')).toBeUndefined()
  })

  it.each([429, 503])('主请求HTTP %s仅一发停止，不退避也不游客切换', async (status) => {
    let sends = 0
    const adapter: AxiosAdapter = async (config) => {
      sends += 1
      const response = { status, statusText: 'Refused', headers: {}, config, data: { result: 1 } }
      throw new AxiosError('HTTP refusal fixture', AxiosError.ERR_BAD_RESPONSE, config, undefined, response)
    }
    const result = await amagi({ request: { adapter }, debug: true }).kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(sends).toBe(1)
    expect(result.meta.attempts).toBe(1)
    expect(result.error?.http?.status).toBe(status)
  })
})

const sdkFixture = (pages: unknown[]) => {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config)
    return { status: 200, statusText: 'OK', headers: {}, config, data: pages[requests.length - 1] }
  }
  return { requests, client: amagi({ request: { adapter }, debug: true }) }
}

describe('公开SDK输入与作品自身身份', () => {
  it.each([
    'https://attacker.invalid/fw/photo/3xguestfixture',
    'http://c.kuaishou.com/fw/photo/3xguestfixture',
    'https://user:pass@c.kuaishou.com/fw/photo/3xguestfixture',
    'https://c.kuaishou.com:443/fw/photo/3xguestfixture',
    'https://c.kuaishou.com/fw/photo/3xguestfixture#fragment',
    'https://c.kuaishou.com/fw/photo/3xguestfixture?photoId=other',
    'https://v.kuaishou.com/fixture?shareToken=secret',
    'https://c.kuaishou.com/fw/photo/3xguestfixture?kpn=BAD%0AKPN',
    'https://c.kuaishou.com/fw/photo/3xguestfixture?shareToken=a&shareToken=b',
    'https://c.kuaishou.com/fw/photo/../photo/3xguestfixture'
  ])('不合法分享来源在本地拒绝：%s', async (invalid) => {
    const h = sdkFixture([{ result: 1, photo: { photoId } }])
    const result = await h.client.kuaishou.work({ photoId, shareUrl: invalid })
    expect(result.success).toBe(false)
    expect(result.error?.kind).toBe('validation')
    expect(h.requests).toHaveLength(0)
    expect(JSON.stringify(result)).not.toContain('user:pass')
  })

  it.each(['', ' ', ' 123', '123 ', '1/2', '1?x=2', '1#fragment', '1\n2'])('photoId非法字符串 %j 零请求', async (invalid) => {
    const h = sdkFixture([])
    const result = await h.client.kuaishou.work({ photoId: invalid })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(0)
  })

  it('显式增强模式只认作品自己的ID，音轨/关联作品ID不能触发成功或额外请求', async () => {
    const h = sdkFixture([{ result: 1, photo: { photoId: 'other', soundTrack: { photoId } }, unrelated: { photoId } }])
    const result = await h.client.kuaishou.work({ photoId, guestFallback: true })
    expect(result.success).toBe(false)
    expect(result.error?.code).toBe('DECODE_FAILED')
    expect(h.requests).toHaveLength(1)
  })

  it('大整数字面量通过安全解析精确匹配；正常详情带短链也一发结束', async () => {
    const h = sdkFixture([
      '{"result":1,"photo":{"photoId":1234567890123456789,"ext_params":"{\\"photoId\\":9007199254740993}"},"rawField":null}'
    ])
    const result = await h.client.kuaishou.work({ photoId: '1234567890123456789', shareUrl: 'https://v.kuaishou.com/fixtureShort' })
    expect(result.success).toBe(true)
    expect(result.data?.photo?.photoId).toBe('1234567890123456789')
    expect(result.data?.photo?.ext_params).toBe('{"photoId":9007199254740993}')
    expect(h.requests).toHaveLength(1)
  })

  it('photo.share_info提供当前作品的精确短ID对应，不拿caption猜匹配', async () => {
    const raw = {
      result: 1,
      photo: { photoId: '1234567890123456789', share_info: `userId=ignored&photoId=${photoId}`, caption: 'different' }
    }
    const h = sdkFixture([raw])
    const result = await h.client.kuaishou.work({ photoId, shareUrl: 'https://v.kuaishou.com/fixtureShort' })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(raw)
    expect(h.requests).toHaveLength(1)
  })

  it('result缺失不兜底且不能作为成功详情', async () => {
    const h = sdkFixture([{ photo: { photoId } }])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(1)
  })

  it('result=1带显式captcha不能换游客', async () => {
    const h = sdkFixture([{ result: 1, photo: null, captchaConfig: '{"url":"https://captcha.zt.kuaishou.com/config"}' }])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(result.error?.code).toBe('CAPTCHA_REQUIRED')
    expect(h.requests).toHaveLength(1)
  })
})

describe('游客兜底限定停止条件与错误不泄露输入票据', () => {
  it.each([2, 50, 2001])('业务拒绝 result=%s 不兜底、不换身份', async (resultCode) => {
    const h = sdkFixture([{ result: resultCode }])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(1)
    expect(result.meta.attempts).toBe(1)
  })

  it('guestFallback:false 关闭上下文增强，不发短链也保留旧响应', async () => {
    const raw = { result: 1, photo: { photoId: 'legacy-mismatch' } }
    const h = sdkFixture([raw])
    const result = await h.client.kuaishou.work({ photoId, shareUrl: 'https://v.kuaishou.com/fixture', guestFallback: false })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(raw)
    expect(h.requests).toHaveLength(1)
  })

  it.each([
    'https://attacker.invalid/fw/photo/3xguestfixture',
    'https://v.kuaishou.com/anotherShort',
    'https://c.kuaishou.com/fw/photo/other'
  ])('短链302不合法 Location 到此停止：%s', async (location) => {
    const requests: InternalAxiosRequestConfig[] = []
    let destroyed = false
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      return requests.length === 1
        ? { status: 200, statusText: 'OK', headers: {}, config, data: { result: 1 } }
        : {
            status: 302,
            statusText: 'Found',
            headers: { location },
            config,
            data: {
              destroy: () => {
                destroyed = true
              }
            }
          }
    }
    const result = await amagi({ request: { adapter } }).kuaishou.work({ photoId, shareUrl: 'https://v.kuaishou.com/fixture' })
    expect(result.success).toBe(false)
    expect(requests).toHaveLength(2)
    expect(destroyed).toBe(true)
  })

  it('增强成功响应必须自身精确ID匹配，游客不递归认关联id', async () => {
    const h = sdkFixture([{ result: 1 }, { result: 1, photo: { photoId: 'other', related: { photoId } } }])
    const result = await h.client.kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(result.error?.code).toBe('DECODE_FAILED')
    expect(h.requests).toHaveLength(2)
  })

  it('正常详情也不能把舍入的number大ID匹配为精确字符串', async () => {
    const h = sdkFixture([{ result: 1, photo: { photoId: Number('1234567890123456789') } }])
    const result = await h.client.kuaishou.work({ photoId: '1234567890123456789', guestFallback: true })
    expect(result.success).toBe(false)
    expect(h.requests).toHaveLength(1)
  })

  it('网络错误即停止且cause/message不回显adapter携带的分享票据', async () => {
    let sends = 0
    const adapter: AxiosAdapter = async (config) => {
      sends += 1
      throw new AxiosError(`fixture-token ${shareUrl}`, 'ECONNRESET', config)
    }
    const result = await amagi({ request: { adapter }, debug: true }).kuaishou.work({ photoId, shareUrl })
    expect(result.success).toBe(false)
    expect(result.error?.kind).toBe('network')
    expect(sends).toBe(1)
    expect(JSON.stringify(result)).not.toContain('fixture-token')
    expect(JSON.stringify(result)).not.toContain(shareUrl)
  })

  it('异常getter只读一个快照不泄露输入值；HTTP stream错误仍立即销毁响应', async () => {
    let destroyed = false
    const adapter: AxiosAdapter = async (config) => ({
      status: 200,
      statusText: 'OK',
      config,
      headers: {},
      data:
        config.method === 'get'
          ? {
              destroy: () => {
                destroyed = true
              }
            }
          : { result: 1 }
    })
    const result = await amagi({ request: { adapter } }).kuaishou.work({ photoId, shareUrl: 'https://v.kuaishou.com/fixture' })
    expect(result.success).toBe(false)
    expect(destroyed).toBe(true)
  })
})
