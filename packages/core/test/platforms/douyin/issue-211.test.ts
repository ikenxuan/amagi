import { errorMessageFor } from 'amagi/contracts/error'
import { douyinJudge, douyinSignatureRefusal } from 'amagi/platforms/douyin/shared/judge'
import {
  mintDouyinVisitorCookie,
  ensureDouyinVisitorCookie,
  resetDouyinVisitorCookieCache,
  type DouyinMintDiagnostic
} from 'amagi/platforms/douyin/web/mint'
import { describe, expect, it, vi } from 'vitest'

const nonce = '06ac3511900128cbdbb8c'
const diagnostics = () => {
  const events: DouyinMintDiagnostic[] = []
  return {
    events,
    onDiagnostic: (event: DouyinMintDiagnostic) => {
      events.push(event)
    }
  }
}

describe('issue #211：访客凭据缺失不是签名算法过期', () => {
  it('Argus点名缺UIFID给出明确auth错误，不重签、不说换cookie无用', () => {
    for (const raw of ['Blocked by ArgusSecurityPlugin Uifid Not Found', '403 blocked by argussecurityplugin uifid not found\n']) {
      expect(douyinJudge(raw, { status: 403 })).toMatchObject({ ok: false, kind: 'auth', code: 'VISITOR_ID_MISSING', retryable: false })
      expect(douyinSignatureRefusal(raw)).toBeUndefined()
    }
    expect(errorMessageFor('VISITOR_ID_MISSING')).toContain('访客')
    expect(errorMessageFor('VISITOR_ID_MISSING')).not.toContain('换 cookie 无用')
  })
  it('真正点名签名失败仍保持不可重试SIGNATURE_REFUSED', () => {
    for (const reason of ['Signature Not Found', 'Sign Invalid', 'Sign Expired'])
      expect(douyinJudge('Blocked by ArgusSecurityPlugin ' + reason, { status: 403 })).toMatchObject({
        code: 'SIGNATURE_REFUSED',
        retryable: false
      })
  })
  it('首页200但无nonce安全报告2397B和x-tt-system-error，不继续第二发', async () => {
    const observer = diagnostics()
    const getHome = vi.fn(async () => ({ setCookies: [], status: 200, contentLength: 2397, systemError: '3' }))
    expect(await mintDouyinVisitorCookie('UA', { getHome, onDiagnostic: observer.onDiagnostic })).toBeUndefined()
    expect(getHome).toHaveBeenCalledTimes(1)
    expect(observer.events).toEqual([
      { stage: 'first-home', reason: 'nonce-missing', status: 200, contentLength: 2397, systemError: 3, noncePresent: false }
    ])
  })
  it('第二发缺UIFID分别报告，不把扣发凭据称为坏签名', async () => {
    const observer = diagnostics()
    let calls = 0
    const getHome = async () =>
      ++calls === 1
        ? { setCookies: [`__ac_nonce=${nonce}`], status: 200 }
        : { setCookies: ['ttwid=synthetic-private'], status: 200, contentLength: 1000000 }
    expect(await mintDouyinVisitorCookie('UA', { getHome, onDiagnostic: observer.onDiagnostic })).toBeUndefined()
    expect(observer.events).toEqual([
      {
        stage: 'second-home',
        reason: 'visitor-id-missing',
        status: 200,
        contentLength: 1000000,
        ttwidPresent: true,
        visitorIdPresent: false
      }
    ])
    expect(JSON.stringify(observer.events)).not.toContain('synthetic-private')
    expect(JSON.stringify(observer.events)).not.toContain(nonce)
  })
  it('网络异常只给安全类型/数字头，不输出Error消息cookie或响应正文', async () => {
    const observer = diagnostics()
    const getHome = async () => {
      throw Object.assign(new Error('sessionid=SECRET'), {
        code: 'ETIMEDOUT',
        response: { status: 403, headers: { 'content-length': '2397', 'x-tt-system-error': '3' }, data: 'cookie=SECRET' }
      })
    }
    expect(await mintDouyinVisitorCookie('UA', { getHome, onDiagnostic: observer.onDiagnostic })).toBeUndefined()
    expect(observer.events).toEqual([{ stage: 'first-home', reason: 'request-failed', status: 403, contentLength: 2397, systemError: 3 }])
    expect(JSON.stringify(observer.events)).not.toContain('SECRET')
  })
  it('诊断观察者抛错不改变铸造失败语义；不拿未授权异常值做日志', async () => {
    const getHome = async () => ({ setCookies: [], status: 200, contentLength: NaN, systemError: 'sessionid=SECRET' })
    expect(
      await mintDouyinVisitorCookie('UA', {
        getHome,
        onDiagnostic: () => {
          throw new Error('observer')
        }
      })
    ).toBeUndefined()
    const observer = diagnostics()
    await mintDouyinVisitorCookie('UA', { getHome, onDiagnostic: observer.onDiagnostic })
    expect(observer.events).toEqual([{ stage: 'first-home', reason: 'nonce-missing', status: 200, noncePresent: false }])
  })
  it('同UA并发两账号只铸造一次，诊断各收到一份且账号不串台', async () => {
    resetDouyinVisitorCookieCache()
    const a = diagnostics()
    const b = diagnostics()
    const getHome = vi.fn(async () => ({ setCookies: [], status: 200, contentLength: 2397, systemError: 3 }))
    const common = { getHome, postTtwidRegister: async () => ({ setCookies: [], body: {} }) }
    const [first, second] = await Promise.all([
      ensureDouyinVisitorCookie('ttwid=A; sessionid=accountA', 'sameUA', { ...common, onDiagnostic: a.onDiagnostic }),
      ensureDouyinVisitorCookie('ttwid=B; sessionid=accountB', 'sameUA', { ...common, onDiagnostic: b.onDiagnostic })
    ])
    expect(first).toBe('ttwid=A; sessionid=accountA')
    expect(second).toBe('ttwid=B; sessionid=accountB')
    expect(getHome).toHaveBeenCalledTimes(1)
    expect(a.events).toHaveLength(1)
    expect(b.events).toEqual(a.events)
    expect(JSON.stringify(a.events)).not.toContain('account')
  })

  it('审计失败保留账号cookie原样，diagnostic不吞；已有UIFID零请求零诊断', async () => {
    resetDouyinVisitorCookieCache()
    const observer = diagnostics()
    const getHome = vi.fn(async () => ({ setCookies: [], status: 200, contentLength: 2397, systemError: 3 }))
    const deps = { getHome, onDiagnostic: observer.onDiagnostic, postTtwidRegister: async () => ({ setCookies: [], body: {} }) }
    expect(await ensureDouyinVisitorCookie('ttwid=owner; sessionid=account', 'UA', deps)).toBe('ttwid=owner; sessionid=account')
    expect(observer.events).toHaveLength(1)
    observer.events.length = 0
    expect(await ensureDouyinVisitorCookie('UIFID_TEMP=owner; sessionid=account', 'UA', deps)).toBe('UIFID_TEMP=owner; sessionid=account')
    expect(getHome).toHaveBeenCalledTimes(1)
    expect(observer.events).toHaveLength(0)
  })
})
