import { createClient } from 'amagi/client/createClient'
import { callEndpoint, type ClientCtx } from 'amagi/client/fetcher'
import { makeClientCtx } from 'amagi/client/runtime'
import type { EndpointCtx } from 'amagi/contracts/endpoint'
import { AmagiHeaders, type RequestSpec } from 'amagi/contracts/request'
import { webCookieWork } from 'amagi/platforms/douyin/app/endpoints/cookieWork'
import { parseWork } from 'amagi/platforms/douyin/app/endpoints/parseWork'
import { prepareWebCookieWork, webCookieWorkRequest } from 'amagi/platforms/douyin/app/webCookieWork'
import { AxiosError, type AxiosAdapter } from 'axios'
import { describe, expect, it, vi } from 'vitest'

const AWEME_ID = '7713272565683157491'
const WEB_COOKIE = 'sessionid=fixture%2Bunchanged; ttwid=fixture; opaque=a=b=='
const DETAIL = { status_code: 0, aweme_detail: { aweme_id: AWEME_ID, is_story: 1, is_25_story: 1 } }
const APP_URL = 'https://aweme.snssdk.com/aweme/v1/aweme/detail/'
const APP_UA =
  'com.ss.android.ugc.aweme/400700 (Linux; U; Android 13; zh_CN; SM-G998B; Build/TP1A.220624.014; Cronet/TTNetVersion:5.1.137.0)'
const EXPECTED_QUERY = {
  aweme_id: AWEME_ID,
  aid: '1128',
  app_name: 'aweme',
  version_code: '400700',
  version_name: '40.7.0',
  update_version_code: '40709900',
  device_platform: 'android',
  os: 'android',
  os_version: '13',
  channel: 'googleplay',
  device_type: 'SM-G998B',
  device_brand: 'samsung',
  language: 'zh',
  region: 'CN'
}

// Only offline fixtures for explicit legacy App mode; success is not a live www.douyin.com story result.
const fixtureContext = (cookie = WEB_COOKIE, body: unknown = DETAIL, status = 200, headers = {}) => {
  const send = vi.fn<EndpointCtx['send']>(async (spec) => ({
    url: spec.url,
    status,
    headers: new AmagiHeaders(headers),
    body,
    durationMs: 0
  }))
  const ctx: ClientCtx = {
    clientId: 'web-cookie-work-offline',
    platform: 'douyin',
    cookie,
    userAgent: 'injected-desktop-UA',
    requestConfig: {},
    send
  }
  return { ctx, send }
}

const expectContract = (spec: RequestSpec, cookie = WEB_COOKIE) => {
  const url = new URL(spec.url)
  expect(spec.method).toBe('GET')
  expect(url.origin + url.pathname).toBe(APP_URL)
  expect(Object.fromEntries(url.searchParams)).toEqual(EXPECTED_QUERY)
  expect(Array.from(url.searchParams.keys())).toHaveLength(Object.keys(EXPECTED_QUERY).length)
  expect(spec.headers).toEqual({
    'User-Agent': APP_UA,
    Cookie: cookie,
    Referer: 'https://www.douyin.com/',
    Accept: 'application/json, text/plain, */*'
  })
  expect(spec.complete).toBe(true)
  expect(spec.responseType).toBe('json')
  expect(spec.body).toBeUndefined()
}

describe('Web Cookie work request builder with explicit legacy App source', () => {
  it('keeps the exact 40.7/native-UA unsigned App detail contract when source is app', () => {
    expectContract(webCookieWorkRequest(AWEME_ID, WEB_COOKIE, 'app'))
  })

  it('encodes the ID as one value without adding injected query fields', () => {
    const url = new URL(webCookieWorkRequest('1&aid=6383&source=web', WEB_COOKIE, 'app').url)
    expect(url.searchParams.get('aweme_id')).toBe('1&aid=6383&source=web')
    expect(url.searchParams.get('aid')).toBe('1128')
    expect(url.searchParams.has('source')).toBe(false)
  })

  it('trims outer whitespace only and neither decodes nor rewrites Cookie values', () => {
    expectContract(webCookieWorkRequest(AWEME_ID, `  ${WEB_COOKIE}  `, 'app'))
    expect(webCookieWorkRequest(AWEME_ID, 'unexamined_key=fixture', 'app').headers).toMatchObject({ Cookie: 'unexamined_key=fixture' })
  })

  it('prepares a caller-supplied Web Cookie with no network operation', async () => {
    const { ctx, send } = fixtureContext(`  ${WEB_COOKIE}  `)
    expect(await prepareWebCookieWork(ctx)).toEqual({ cookie: WEB_COOKIE, userAgent: APP_UA })
    expect(send).not.toHaveBeenCalled()
  })
})

describe('Web Cookie detail endpoint with explicit legacy App source, without registry wiring', () => {
  it.each(['', '  ', '\t', 'not-a-cookie', 'sessionid=', 'Cookie: sessionid=fixture', 'sessionid=fixture\r\nX-Khan: injected'])(
    'rejects missing or malformed Cookie locally with zero requests: %j',
    async (cookie) => {
      const { ctx, send } = fixtureContext(cookie)
      const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
      expect(result).toMatchObject({
        success: false,
        error: { kind: 'validation', code: 'PARAM_INVALID', retryable: false },
        meta: { attempts: 0 }
      })
      expect(send).not.toHaveBeenCalled()
      expect(JSON.stringify(result)).not.toContain('fixture')
    }
  )

  it.each(['', '   '])('rejects an empty work ID before any request: %j', async (aweme_id) => {
    const { ctx, send } = fixtureContext()
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id, detail_source: 'app' })
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' } })
    expect(send).not.toHaveBeenCalled()
  })

  it('uses one exact App request even with native App session and Web signer resources available', async () => {
    const { ctx, send } = fixtureContext()
    const ensure = vi.fn(async () => undefined)
    const sign = vi.fn(async (spec: RequestSpec) => spec)
    const webSigner = vi.fn(async (spec: RequestSpec) => spec)
    ctx.douyinApp = { signerBaseUrl: 'https://signer.invalid' }
    ctx.douyinAppSession = { ensure, sign }
    ctx.signers = { 'a-bogus': webSigner, 'x-bogus': webSigner }
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: `  ${AWEME_ID}  `, detail_source: 'app' })
    expect(result).toMatchObject({ success: true, data: DETAIL, meta: { endpoint: 'douyin.appWebCookieWork' } })
    expect(send).toHaveBeenCalledTimes(1)
    expectContract(send.mock.calls[0][0])
    expect(ensure).not.toHaveBeenCalled()
    expect(sign).not.toHaveBeenCalled()
    expect(webSigner).not.toHaveBeenCalled()
  })

  it('accepts the historical aweme fallback and returns the original payload unchanged', async () => {
    const body = { status_code: 0, aweme_detail: null, aweme: DETAIL.aweme_detail }
    const { ctx, send } = fixtureContext(WEB_COOKIE, body)
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result).toMatchObject({ success: true, data: body })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each([
    { status_code: 0 },
    { status_code: 0, aweme_detail: null },
    { status_code: 0, aweme_detail: {} },
    { status_code: 0, aweme_detail: { aweme_id: '' } },
    { status_code: 0, aweme_detail: [] },
    ''
  ])('does not call HTTP 200/status0 an available detail when detail is empty: %j', async (body) => {
    const { ctx, send } = fixtureContext(WEB_COOKIE, body)
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result).toMatchObject({ success: false, error: { code: 'EMPTY_RESPONSE', retryable: false } })
    expect(send).toHaveBeenCalledTimes(1)
    expect(result).not.toHaveProperty('data')
  })

  it('treats a mismatched work ID as upstream not-found, not an SDK internal failure', async () => {
    const { ctx, send } = fixtureContext(WEB_COOKIE, { status_code: 0, aweme_detail: { aweme_id: '7714269612851295227' } })
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result).toMatchObject({ success: false, error: { kind: 'not_found', code: 'NOT_FOUND', retryable: false } })
    expect(send).toHaveBeenCalledTimes(1)
    expect(result).not.toHaveProperty('data')
  })
})

describe('Web Cookie work with explicit legacy App source preserves the supplied identity', () => {
  it('does not audit, mint or replace Cookie after prepare', async () => {
    const { ctx, send } = fixtureContext()
    const ensureCookie = vi.fn(async () => 'sessionid=replaced; UIFID_TEMP=created')
    ctx.ensureCookie = ensureCookie
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result.success).toBe(true)
    expect(ensureCookie).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(1)
    expectContract(send.mock.calls[0][0])
    expect(ctx.cookie).toBe(WEB_COOKIE)
  })

  it.each([
    {
      body: { status_code: 0, aweme_detail: null, filter_detail: { filter_reason: 'status_exceeded_25_story_ttl' } },
      status: 200,
      code: 'CONTENT_FILTERED',
      headers: {}
    },
    { body: { status_code: 8, status_msg: 'login required' }, status: 200, code: 'LOGIN_REQUIRED', headers: {} },
    { body: { status_code: 10000, status_msg: 'business error' }, status: 200, code: 'PLATFORM_ERROR', headers: {} },
    { body: { status_code: 0, search_nil_info: { search_nil_type: 'antispam_check' } }, status: 200, code: 'RISK_CONTROL', headers: {} },
    { body: DETAIL, status: 200, code: 'CAPTCHA_REQUIRED', headers: { 'bdturing-verify': '{"subtype":"slide"}' } },
    { body: 'Blocked by ArgusSecurityPlugin', status: 403, code: 'ANTIBOT_PAGE', headers: {} },
    { body: { status_code: 0 }, status: 403, code: 'RISK_CONTROL', headers: {} },
    { body: { status_code: 0 }, status: 429, code: 'RATE_LIMITED', headers: {} }
  ])('stops after $status/$code without solving a challenge or replaying', async ({ body, status, code, headers }) => {
    const { ctx, send } = fixtureContext(WEB_COOKIE, body, status, headers)
    const solveChallenge = vi.fn(() => 'sessionid=challenge-replacement')
    ctx.solveChallenge = solveChallenge
    ctx.debug = true
    const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result).toMatchObject({ success: false, error: { code, http: { status }, raw: body } })
    expect(send).toHaveBeenCalledTimes(1)
    expect(solveChallenge).not.toHaveBeenCalled()
    expectContract(send.mock.calls[0][0])
    expect(result).not.toHaveProperty('data')
  })

  it('keeps ordinary signed App work missing-signer failure unchanged even with Web Cookie', async () => {
    const { ctx, send } = fixtureContext()
    const result = await callEndpoint(parseWork, ctx, { aweme_id: AWEME_ID })
    expect(result).toMatchObject({ success: false, error: { kind: 'validation', code: 'APP_SIGNER_NOT_CONFIGURED', retryable: false } })
    expect(send).not.toHaveBeenCalled()
  })
})

const offlineTransport = (data: unknown = DETAIL, status = 200, headers = {}, rejectHttp = false) => {
  const adapter = vi.fn<AxiosAdapter>(async (config) => {
    const response = { status, statusText: status === 200 ? 'OK' : 'Rejected', headers, config, data }
    if (rejectHttp)
      throw new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_RESPONSE, config, undefined, response)
    return response
  })
  return adapter
}

const expectTransportContract = (config: Parameters<AxiosAdapter>[0], cookie = WEB_COOKIE) => {
  expect(config.url).toBe(webCookieWorkRequest(AWEME_ID, cookie, 'app').url)
  expect(Object.fromEntries(new URL(config.url!).searchParams)).toEqual(EXPECTED_QUERY)
  expect(config.method).toBe('get')
  expect(config.headers.get('Cookie')).toBe(cookie)
  expect(config.headers.get('User-Agent')).toBe(APP_UA)
  expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
  expect(config.headers.get('Accept')).toBe('application/json, text/plain, */*')
  for (const name of ['Origin', 'X-Khan', 'X-Gorgon', 'X-Argus', 'X-Ladon', 'Authorization']) {
    expect(config.headers.get(name)).toBeUndefined()
  }
  expect(config.params).toBeUndefined()
  expect(config.auth).toBeUndefined()
  expect(config.data).toBeUndefined()
  expect(config.responseType).toBe('json')
  expect(config.maxRedirects).toBe(0)
}

describe('Web Cookie work with explicit legacy App source through actual HTTP transport, still offline', () => {
  it('does not merge Web/App signatures, credentials or query parameters from request configuration', async () => {
    const adapter = offlineTransport()
    const ctx = makeClientCtx('douyin', WEB_COOKIE, {
      adapter,
      headers: {
        Origin: 'https://injected.invalid',
        Referer: 'https://injected.invalid/',
        'X-Khan': 'injected',
        'X-Gorgon': 'injected',
        'X-Argus': 'injected',
        'X-Ladon': 'injected',
        Authorization: 'injected'
      },
      params: { aid: '6383', a_bogus: 'injected', msToken: 'injected', device_id: 'injected' },
      auth: { username: 'injected', password: 'fixture-only' },
      maxRedirects: 5
    })
    const result = await callEndpoint(
      webCookieWork,
      ctx,
      { aweme_id: AWEME_ID, detail_source: 'app' },
      {
        headers: { Origin: 'https://call.invalid', 'User-Agent': 'call-desktop', 'X-Argus': 'call-injected' },
        params: { X_Bogus: 'call-injected' },
        timeout: 23000
      }
    )
    expect(result).toMatchObject({ success: true, data: DETAIL, meta: { attempts: 1 } })
    expect(adapter).toHaveBeenCalledTimes(1)
    expectTransportContract(adapter.mock.calls[0][0])
    expect(adapter.mock.calls[0][0].timeout).toBe(23000)
  })

  it.each([403, 429])(
    'stops at HTTP %s even when the adapter rejects exactly like Axios',
    async (status) => {
      const adapter = offlineTransport({ status_code: 0 }, status, {}, true)
      const ctx = makeClientCtx('douyin', WEB_COOKIE, { adapter })
      const result = await callEndpoint(webCookieWork, ctx, { aweme_id: AWEME_ID, detail_source: 'app' })
      expect(result).toMatchObject({
        success: false,
        error: { http: { status }, code: status === 403 ? 'RISK_CONTROL' : 'RATE_LIMITED' },
        meta: { attempts: 1 }
      })
      expect(adapter).toHaveBeenCalledTimes(1)
    },
    12000
  )
})

describe('public client.douyin.app.webCookieWork with explicit legacy App source and Web credentials', () => {
  it('reads options.douyin.web.cookie over native App context and request defaults', async () => {
    const adapter = offlineTransport()
    const appAdapter = vi.fn<AxiosAdapter>(async () => {
      throw new Error('native App transport must not be used')
    })
    const client = createClient({
      douyin: {
        web: { cookie: WEB_COOKIE, request: { adapter } },
        app: { request: { adapter: appAdapter } }
      }
    })
    const result = await client.douyin.app.webCookieWork({ aweme_id: AWEME_ID, detail_source: 'app' })
    expect(result.success, result.success ? undefined : result.error.message).toBe(true)
    expect(result).toMatchObject({ success: true, data: DETAIL, meta: { endpoint: 'douyin.appWebCookieWork', attempts: 1 } })
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(appAdapter).not.toHaveBeenCalled()
    expectTransportContract(adapter.mock.calls[0][0])
  })

  it.each(['cookie', 'COOKIE', 'CoOkIe'])('accepts a per-call %s header without changing the bound Web Cookie', async (header) => {
    const adapter = offlineTransport()
    const override = 'sessionid=call-fixture; opaque=not%2Fdecoded=='
    const client = createClient({ douyin: { web: { cookie: WEB_COOKIE } }, request: { adapter } })
    const first = await client.douyin.app.webCookieWork(
      { aweme_id: AWEME_ID, detail_source: 'app' },
      {
        headers: { [header]: override, 'User-Agent': 'injected', Origin: 'https://call.invalid', 'X-Khan': 'injected' }
      }
    )
    const second = await client.douyin.app.webCookieWork({ aweme_id: AWEME_ID, detail_source: 'app' })
    expect(first.success).toBe(true)
    expect(second.success).toBe(true)
    expect(adapter).toHaveBeenCalledTimes(2)
    expectTransportContract(adapter.mock.calls[0][0], override)
    expectTransportContract(adapter.mock.calls[1][0])
  })

  it('allows an explicit per-call Web Cookie when no bound Cookie exists', async () => {
    const adapter = offlineTransport()
    const result = await createClient({ request: { adapter } }).douyin.app.webCookieWork(
      { aweme_id: AWEME_ID, detail_source: 'app' },
      { headers: { Cookie: WEB_COOKIE } }
    )
    expect(result).toMatchObject({ success: true, data: DETAIL, meta: { attempts: 1 } })
    expect(adapter).toHaveBeenCalledTimes(1)
    expectTransportContract(adapter.mock.calls[0][0])
  })

  it.each([undefined, '', '   '])('returns local credential failure and zero transport requests for bound Cookie %j', async (cookie) => {
    const adapter = offlineTransport()
    const result = await createClient({ douyin: { web: { cookie } }, request: { adapter } }).douyin.app.webCookieWork({
      aweme_id: AWEME_ID,
      detail_source: 'app'
    })
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID', retryable: false }, meta: { attempts: 0 } })
    expect(adapter).not.toHaveBeenCalled()
  })

  it('explicit empty per-call Cookie does not fall back to the bound Cookie or mint credentials', async () => {
    const adapter = offlineTransport()
    const client = createClient({ douyin: { web: { cookie: WEB_COOKIE } }, request: { adapter } })
    const result = await client.douyin.app.webCookieWork({ aweme_id: AWEME_ID, detail_source: 'app' }, { headers: { COOKIE: '' } })
    expect(result).toMatchObject({ success: false, error: { code: 'PARAM_INVALID' }, meta: { attempts: 0 } })
    expect(adapter).not.toHaveBeenCalled()
  })

  it.each([
    { body: { status_code: 0, aweme_detail: null }, code: 'EMPTY_RESPONSE' },
    { body: { status_code: 0, aweme_detail: { aweme_id: 'other' } }, code: 'NOT_FOUND' }
  ])('does not return an empty or mismatched detail as success: $code', async ({ body, code }) => {
    const adapter = offlineTransport(body)
    const result = await createClient({ douyin: { web: { cookie: WEB_COOKIE } }, request: { adapter } }).douyin.app.webCookieWork({
      aweme_id: AWEME_ID,
      detail_source: 'app'
    })
    expect(result).toMatchObject({ success: false, error: { code, retryable: false }, meta: { attempts: 1 } })
    expect(adapter).toHaveBeenCalledTimes(1)
  })

  it('still rejects ordinary app.work without a native App signer before network access', async () => {
    const adapter = offlineTransport()
    const client = createClient({ douyin: { web: { cookie: WEB_COOKIE } }, request: { adapter } })
    const result = await client.douyin.app.work({ aweme_id: AWEME_ID })
    expect(result).toMatchObject({ success: false, error: { code: 'APP_SIGNER_NOT_CONFIGURED', retryable: false }, meta: { attempts: 0 } })
    expect(adapter).not.toHaveBeenCalled()
  })
})
