import axios from 'axios'
import type zod from 'zod'

import { createApi } from '../../client/api'
import type { ApiName } from '../../client/api-names'
import { callEndpoint, createFetcherFromRegistry } from '../../client/fetcher'
import { makeClientCtx } from '../../client/runtime'
import { parseCookie, serializeCookie } from '../../contracts/cookie'
import type { DataOf, EndpointDef, EndpointCtx, PublicParamsOf } from '../../contracts/endpoint'
import type { AmagiError, AmagiErrorCode } from '../../contracts/error'
import { EndpointError, errorMessageFor, verdictFromHttpStatus } from '../../contracts/error'
import type { AmagiMeta } from '../../contracts/meta'
import { AmagiHeaders, type RequestConfig, type RawResponse, type RequestSpec } from '../../contracts/request'
import type { AmagiResult } from '../../contracts/result'
import { HttpClient, TransportError } from '../../transport/client'
import { parseJsonBigintSafe } from '../../transport/safeJson'
import { webCookieWork } from './app/endpoints/cookieWork'
import { WEB_COOKIE_WORK_UA } from './app/webCookieWork'
import { douyinJudge, isDouyinCaptchaHeader } from './shared/judge'
import { detectAnticrawler } from './web/anticrawler/detect'
import { parseDouyinCaptcha } from './web/captcha'
import { WEB_APP_COMMENT_UA } from './web/commentMode'
import {
  parseWork,
  videoWork,
  imageAlbumWork,
  slidesWork,
  textWork,
  musicInfo,
  musicAwemeList,
  mixAweme,
  comments,
  commentReplies,
  userProfile,
  userVideoList
} from './web/endpoints'
import { signDouyinGuestChallenge } from './web/guest/challenge'
import { rememberDouyinWebid } from './web/webid'
import { WEB_MOBILE_WORK_UA } from './web/workDetailMode'

const GUEST_MOBILE_WORK_NAMES = new Set([
  'douyin.parseWork',
  'douyin.videoWork',
  'douyin.imageAlbumWork',
  'douyin.slidesWork',
  'douyin.textWork'
])

/** Explicit from-start policy; neither a native App session nor a CAPTCHA fallback. */
export const DOUYIN_GUEST_BOOTSTRAP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
export const DOUYIN_GUEST_WEB_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-G998B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'
const HOME = 'https://www.douyin.com/'
const COOKIE_KEYS = new Set(['ttwid', 'UIFID', 'UIFID_TEMP', 'web_sign_token', 'enter_pc_once', 's_v_web_id'])
const BODY_LIMIT = 2 * 1024 * 1024
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const scalarId = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 ? v : typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? String(v) : undefined
const present = (v: unknown) => v !== undefined && v !== null && v !== ''
const guestErrorKinds = {
  NOT_FOUND: 'not_found',
  PRIVATE: 'forbidden',
  PARAM_INVALID: 'validation',
  COOKIE_MISSING: 'auth',
  SIGNATURE_REFUSED: 'risk',
  DECODE_FAILED: 'parse',
  EMPTY_RESPONSE: 'parse',
  PLATFORM_ERROR: 'unknown'
} as const
const invalid: (code: keyof typeof guestErrorKinds) => never = (code) => {
  throw new EndpointError({ kind: guestErrorKinds[code], code, message: errorMessageFor(code) })
}

/** Network knobs survive; account/query/transform knobs never enter the guest channel. */
const guestConfig = (input: RequestConfig = {}): RequestConfig => {
  const out = { ...input }
  for (const key of [
    'headers',
    'auth',
    'params',
    'paramsSerializer',
    'baseURL',
    'transformRequest',
    'transformResponse',
    'beforeRedirect',
    'xsrfCookieName',
    'xsrfHeaderName',
    'withXSRFToken',
    'validateStatus'
  ] as const)
    delete out[key]
  for (const key of ['adapter', 'proxy', 'httpAgent', 'httpsAgent', 'transport', 'socketPath', 'lookup', 'family'] as const) {
    if (out[key] === undefined) Object.assign(out, { [key]: axios.defaults[key] })
  }
  if (out.proxy && typeof out.proxy === 'object') out.proxy = { ...out.proxy, ...(out.proxy.auth ? { auth: { ...out.proxy.auth } } : {}) }
  return { ...out, maxRedirects: 0, maxContentLength: BODY_LIMIT, maxBodyLength: BODY_LIMIT }
}

const guestJudge: typeof douyinJudge = (raw, http) => {
  if (
    http.headers?.get('x-tt-verify-passport-decision') !== undefined ||
    isDouyinCaptchaHeader(http.headers) ||
    (typeof raw === 'string' && /TTGCaptcha|验证码中间页/.test(raw))
  )
    return { ok: false, kind: 'risk', code: 'CAPTCHA_REQUIRED', retryable: false }
  const verdict = douyinJudge(raw, http)
  if (!verdict.ok) return { ...verdict, retryable: false }
  if (http.status !== 200)
    return verdictFromHttpStatus(http.status) ?? { ok: false, kind: 'unknown', code: 'PLATFORM_ERROR', retryable: false }
  return verdict
}

const validateGuestData = (name: string, raw: unknown, params: Record<string, unknown>): void => {
  if (!object(raw)) invalid('EMPTY_RESPONSE')
  if (raw.status_code !== 0) invalid('PLATFORM_ERROR')
  if (raw.filter_list !== undefined && raw.filter_list !== null && !Array.isArray(raw.filter_list)) invalid('PRIVATE')
  const filters = Array.isArray(raw.filter_list) ? raw.filter_list : []
  if (filters.length > 32) invalid('PRIVATE')
  const target = scalarId(params.aweme_id)
  const fd = object(raw.filter_detail) ? raw.filter_detail : undefined
  if (fd && present(fd.filter_reason) && (scalarId(fd.aweme_id) === undefined || scalarId(fd.aweme_id) === target)) invalid('PRIVATE')
  if (
    target &&
    filters.some((v) => !object(v) || (present(v.filter_reason) && (scalarId(v.aweme_id) === undefined || scalarId(v.aweme_id) === target)))
  )
    invalid('PRIVATE')
  if (['douyin.parseWork', 'douyin.videoWork', 'douyin.imageAlbumWork', 'douyin.slidesWork', 'douyin.textWork'].includes(name)) {
    if (!object(raw.aweme_detail) || scalarId(raw.aweme_detail.aweme_id) !== target) invalid('NOT_FOUND')
  } else if (name === 'douyin.appWebCookieWork') {
    const detail = raw.aweme_detail || raw.aweme
    if (!object(detail) || scalarId(detail.aweme_id ?? detail.awemeId) !== target) invalid('NOT_FOUND')
  } else if (name === 'douyin.comments' || name === 'douyin.commentReplies') {
    if (!Array.isArray(raw.comments)) invalid('EMPTY_RESPONSE')
  } else if (['douyin.mixAweme', 'douyin.musicAwemeList', 'douyin.userVideoList'].includes(name)) {
    if (!Array.isArray(raw.aweme_list)) invalid('EMPTY_RESPONSE')
    if (raw.aweme_list.some((v) => !object(v) || scalarId(v.aweme_id) === undefined)) invalid('NOT_FOUND')
    if (
      name === 'douyin.mixAweme' &&
      raw.aweme_list.some((v) => !object(v) || !object(v.mix_info) || scalarId(v.mix_info.mix_id) !== params.mix_id)
    )
      invalid('NOT_FOUND')
  } else if (name === 'douyin.userProfile' && !object(raw.user)) invalid('NOT_FOUND')
}

export interface DouyinGuestResponseDiagnostic {
  readonly stage: 'bootstrap' | 'business'
  readonly status: number
  readonly contentLength?: number
  readonly systemError?: number
}

export interface DouyinGuestWebStatus {
  readonly lastResponse?: DouyinGuestResponseDiagnostic
  readonly initialized: boolean
  readonly stopped: boolean
  readonly initializationMode: 'pc-public-bootstrap-mobile-detail'
  readonly bootstrapUserAgent: string
  readonly userAgent: string
  readonly httpAttempts: number
  readonly stopCode?: AmagiErrorCode
}

/** All public methods reuse the current endpoint schemas and data types. Guest lists read one page. */
const sourceRegistry = {
  parseWork,
  videoWork,
  imageAlbumWork,
  slidesWork,
  textWork,
  musicInfo,
  musicAwemeList,
  mixAweme,
  comments,
  commentReplies,
  userProfile,
  userVideoList,
  appWebCookieWork: webCookieWork
} as const
type GuestRegistry = typeof sourceRegistry
type GuestWorkName = 'parseWork' | 'videoWork' | 'imageAlbumWork' | 'slidesWork' | 'textWork'
export type GuestParams<P, Name> = {
  [K in keyof P]: K extends 'request_mode'
    ? Extract<P[K], Name extends GuestWorkName ? 'web' | 'web-mobile' : 'web' | 'web-app'>
    : K extends 'preserve_identity'
      ? true
      : K extends 'detail_profile'
        ? Extract<P[K], 'default'>
        : P[K]
} & (Name extends 'appWebCookieWork' | 'comments' | 'commentReplies' ? { fallback_to_web?: boolean } : {})

export interface DouyinGuestSource {
  source: 'web' | 'web-mobile' | 'web-app'
  requestedSource: 'web' | 'web-mobile' | 'web-app'
  fallback?: { from: 'web-app'; to: 'web'; reason: AmagiErrorCode }
}

/** Source describes the returned response, never a merged Web/App publication location. */
export type DouyinGuestWebResult<T> = AmagiResult<T> & { meta: AmagiMeta & { douyinGuest?: DouyinGuestSource } }

export type DouyinGuestWebApi = {
  [K in keyof GuestRegistry as ApiName<'douyin', K>]: <T = DataOf<GuestRegistry[K]>>(
    params: GuestParams<PublicParamsOf<GuestRegistry[K]>, K>,
    requestConfig?: RequestConfig
  ) => NoInfer<Promise<DouyinGuestWebResult<T>>>
} & {
  initialize(requestConfig?: RequestConfig): Promise<AmagiResult<DouyinGuestWebStatus>>
  status(): DouyinGuestWebStatus
}

class GuestChannel {
  cookie = ''
  attempts = 0
  failure?: AmagiError
  config: RequestConfig
  params: Record<string, unknown> = {}
  readonly userAgent: string
  private lastResponse?: DouyinGuestResponseDiagnostic
  private initializedConfig?: RequestConfig
  private initializedProxy?: string
  private proxyKey = (proxy: RequestConfig['proxy']): string =>
    JSON.stringify(
      proxy === false
        ? false
        : proxy
          ? {
              host: proxy.host,
              port: proxy.port,
              protocol: proxy.protocol,
              auth: proxy.auth ? { username: proxy.auth.username, password: proxy.auth.password } : undefined
            }
          : undefined
    ) ?? 'unset'

  constructor(requestConfig: RequestConfig, userAgent: string) {
    this.config = guestConfig(requestConfig)
    this.userAgent = userAgent
  }

  status = (): DouyinGuestWebStatus => {
    return Object.freeze({
      initialized: Boolean(this.cookie),
      stopped: Boolean(this.failure),
      initializationMode: 'pc-public-bootstrap-mobile-detail',
      bootstrapUserAgent: DOUYIN_GUEST_BOOTSTRAP_UA,
      userAgent: this.userAgent,
      httpAttempts: this.attempts,
      ...(this.lastResponse ? { lastResponse: this.lastResponse } : {}),
      ...(this.failure ? { stopCode: this.failure.code } : {})
    })
  }

  select = (config: RequestConfig): void => {
    const next = guestConfig(config)
    if (this.initializedConfig) {
      if (this.proxyKey(next.proxy) !== this.initializedProxy) invalid('PARAM_INVALID')
      for (const key of ['adapter', 'httpAgent', 'httpsAgent', 'transport', 'socketPath', 'lookup', 'family'] as const) {
        if (next[key] !== this.initializedConfig[key]) invalid('PARAM_INVALID')
      }
    }
    this.config = next
  }

  send = async (spec: RequestSpec): Promise<RawResponse> => {
    if (this.failure) throw new EndpointError(this.failure)
    if (this.config.signal?.aborted || this.config.cancelToken?.reason) invalid('PARAM_INVALID')
    this.attempts++
    const client = new HttpClient({ requestConfig: this.config, retry: { maxRetries: 0 } })
    const response = await client.send({ ...spec, complete: true, noRetry: true }, 'initial', this.config)
    const numberHeader = (name: string): number | undefined => {
      const value = response.headers.get(name)
      if (value === undefined || !/^\d{1,12}$/.test(value)) return undefined
      const parsed = Number(value)
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined
    }
    const contentLength = numberHeader('content-length')
    const systemError = numberHeader('x-tt-system-error')
    this.lastResponse = Object.freeze({
      stage: spec.url === HOME ? 'bootstrap' : 'business',
      status: response.status,
      ...(contentLength === undefined ? {} : { contentLength }),
      ...(systemError === undefined ? {} : { systemError })
    })
    return response
  }

  ensure = async (): Promise<void> => {
    if (this.failure) throw new EndpointError(this.failure)
    if (this.cookie) return
    const jar: Record<string, string> = Object.create(null)
    for (let step = 0; step < 2; step++) {
      const headers = new AmagiHeaders().set('User-Agent', DOUYIN_GUEST_BOOTSTRAP_UA).set('Accept', 'text/html')
      if (step) {
        if (!jar.__ac_nonce) invalid('COOKIE_MISSING')
        const signature = signDouyinGuestChallenge(jar.__ac_nonce, DOUYIN_GUEST_BOOTSTRAP_UA)
        if (!signature) invalid('SIGNATURE_REFUSED')
        headers.set('Cookie', serializeCookie({ ...jar, __ac_signature: signature }))
      }
      const response = await this.send({ method: 'GET', url: HOME, headers, responseType: 'text' })
      const update: Record<string, string> = Object.create(null)
      for (const line of response.setCookie ?? []) {
        for (const [key, value] of Object.entries(parseCookie(line.split(';', 1)[0])))
          if (COOKIE_KEYS.has(key) || key === '__ac_nonce') update[key] = value
      }
      let body = response.body
      const headerCaptcha = response.headers.get('x-tt-verify-passport-decision') !== undefined || isDouyinCaptchaHeader(response.headers)
      if (!headerCaptcha && typeof body === 'string' && /^\s*[[{]/.test(body)) {
        try {
          body = parseJsonBigintSafe(body)
        } catch {
          invalid('DECODE_FAILED')
        }
      }
      const captcha = headerCaptcha || (typeof body === 'string' && /TTGCaptcha|验证码中间页/.test(body))
      const noncePage =
        step === 0 &&
        Boolean(update.__ac_nonce) &&
        !captcha &&
        (body === '' || (typeof body === 'string' && detectAnticrawler(body) === 'vmp'))
      const minted = Boolean((update.ttwid ?? jar.ttwid) && (update.UIFID ?? update.UIFID_TEMP ?? jar.UIFID ?? jar.UIFID_TEMP))
      const verdict: ReturnType<typeof guestJudge> =
        !captcha && response.status === 200 && (noncePage || (minted && body === ''))
          ? { ok: true }
          : guestJudge(body, { status: response.status, headers: response.headers, responseType: 'text' })
      if (!verdict.ok) {
        const code = verdict.code ?? 'PLATFORM_ERROR'
        const failure: AmagiError = {
          kind: verdict.kind ?? 'unknown',
          code,
          message: errorMessageFor(code),
          retryable: false,
          http: { status: response.status },
          ...(verdict.kind === 'risk'
            ? { challenge: parseDouyinCaptcha(response.body, { status: response.status, headers: response.headers }) }
            : {})
        }
        this.failure = failure
        throw new EndpointError(failure)
      }
      Object.assign(jar, update)
      // 只回收这次首页与同ttwid配对的真实响应头；缺失时不发webid，不读取页面脚本。
      if (jar.ttwid) rememberDouyinWebid(response, serializeCookie(jar))
      if (jar.ttwid && (jar.UIFID || jar.UIFID_TEMP)) {
        this.cookie = serializeCookie(Object.fromEntries(Object.entries(jar).filter(([key]) => COOKIE_KEYS.has(key))))
        this.initializedConfig = this.config
        this.initializedProxy = this.proxyKey(this.config.proxy)
        return
      }
    }
    invalid('COOKIE_MISSING')
  }
}

/** A private, per-client anonymous channel. Account cookies, open headers and retry policy are not inherited. */
export const createDouyinGuestWeb = (options: { requestConfig?: RequestConfig; userAgent?: string } = {}): DouyinGuestWebApi => {
  // Keep only caller-explicit transport here; resolve defaults on each serialized call.
  const baseConfig = { ...options.requestConfig }
  const userAgent = options.userAgent ?? DOUYIN_GUEST_WEB_UA
  if (typeof userAgent !== 'string' || !userAgent || /[\r\n\0]/.test(userAgent)) invalid('PARAM_INVALID')
  const channel = new GuestChannel(baseConfig, userAgent)
  // 仅当前串行App作品调用的安全filter token；不留raw、Cookie，也不跨作品继承。
  let workFilterReason: string | undefined
  // Only the current serialized business response may authorize one fallback; never retain raw data or credentials.
  let missingDataMarker = false
  const missingData = (name: string, raw: unknown, params: Record<string, unknown>): boolean => {
    if (!object(raw) || raw.status_code !== 0) return false
    if (typeof raw.status_msg === 'string' && /私密|无权限|禁止访问|forbidden|private|login|登录/i.test(raw.status_msg)) return false
    if (object(raw.filter_detail) && present(raw.filter_detail.filter_reason)) return false
    if (raw.filter_list !== undefined && raw.filter_list !== null && (!Array.isArray(raw.filter_list) || raw.filter_list.length > 0))
      return false
    if (present(raw.aweme_id) && scalarId(raw.aweme_id) !== scalarId(params.aweme_id)) return false
    if (name === 'douyin.appWebCookieWork') return !present(raw.aweme_detail) && !present(raw.aweme)
    if (name === 'douyin.comments' || name === 'douyin.commentReplies') return !Array.isArray(raw.comments)
    return false
  }
  const wrapEndpoint = <P extends zod.ZodType, T, S extends string, Page, Item>(
    def: EndpointDef<P, T, S, Page, Item>
  ): EndpointDef<P, T, S, Page, Item> => {
    const { paginate: _paginate, retryOn: _retryOn, retryFresh: _retryFresh, prepare: _prepare, ...rest } = def
    return {
      ...rest,
      preserveIdentity: true,
      partial: 'fail',
      prepare: async () => {
        await channel.ensure()
        return { cookie: channel.cookie, userAgent }
      },
      build: (params, ctx: EndpointCtx) => {
        if (!object(params)) invalid('PARAM_INVALID')
        channel.params = params
        const webApp = params.request_mode === 'web-app' || def.name === 'douyin.appWebCookieWork'
        const webMobile = params.request_mode === 'web-mobile' && GUEST_MOBILE_WORK_NAMES.has(def.name)
        const forced = { ...params, request_mode: webApp ? 'web-app' : webMobile ? 'web-mobile' : 'web', preserve_identity: true }
        const spec = def.build!(forced, ctx)
        if (Array.isArray(spec)) invalid('PARAM_INVALID')
        const url = new URL(spec.url)
        const allowed =
          def.name === 'douyin.appWebCookieWork'
            ? params.detail_source === 'web'
              ? url.origin === 'https://www.douyin.com' && url.pathname === '/aweme/v1/web/aweme/detail/'
              : url.origin === 'https://aweme.snssdk.com' && url.pathname === '/aweme/v1/aweme/detail/'
            : url.origin === 'https://www.douyin.com' && url.pathname.startsWith('/aweme/v1/web/')
        if (!allowed) invalid('PARAM_INVALID')
        return {
          ...spec,
          complete: true,
          noRetry: true,
          headers: new AmagiHeaders()
            .set('Accept', 'application/json, text/plain, */*')
            .set(
              'User-Agent',
              def.name === 'douyin.appWebCookieWork'
                ? (new AmagiHeaders(spec.headers).get('User-Agent') ?? WEB_COOKIE_WORK_UA)
                : webApp
                  ? WEB_APP_COMMENT_UA
                  : webMobile
                    ? WEB_MOBILE_WORK_UA
                    : userAgent
            )
            .set('Cookie', channel.cookie)
            .set('Referer', HOME)
        }
      },
      judge: (raw, http) => {
        if (def.name === 'douyin.appWebCookieWork' && object(raw) && object(raw.filter_detail)) {
          const filter = raw.filter_detail
          const token = filter.filter_reason
          const requested = scalarId(channel.params.aweme_id)
          if (requested && scalarId(filter.aweme_id) === requested && typeof token === 'string' && /^[A-Za-z0-9_]{1,160}$/.test(token)) {
            workFilterReason = token
          }
        }
        const judgedRaw =
          object(raw) &&
          object(raw.filter_detail) &&
          scalarId(channel.params.aweme_id) !== undefined &&
          scalarId(raw.filter_detail.aweme_id) !== undefined &&
          scalarId(raw.filter_detail.aweme_id) !== scalarId(channel.params.aweme_id)
            ? { ...raw, filter_detail: undefined }
            : raw
        const verdict = guestJudge(judgedRaw, http)
        // 空正文由 guestJudge 判为鉴权失败，只有成功业务响应缺字段才允许回退。
        missingDataMarker = verdict.ok && missingData(def.name, raw, channel.params)
        return verdict
      },
      normalize: (raw, params) => {
        if (!object(params)) invalid('PARAM_INVALID')
        const webApp = params.request_mode === 'web-app' || def.name === 'douyin.appWebCookieWork'
        const webMobile = params.request_mode === 'web-mobile' && GUEST_MOBILE_WORK_NAMES.has(def.name)
        validateGuestData(def.name, raw, params)
        return def.normalize
          ? def.normalize(raw, { ...params, request_mode: webApp ? 'web-app' : webMobile ? 'web-mobile' : 'web', preserve_identity: true })
          : (raw as T)
      }
    }
  }
  const registry = {
    parseWork: wrapEndpoint(parseWork),
    videoWork: wrapEndpoint(videoWork),
    imageAlbumWork: wrapEndpoint(imageAlbumWork),
    slidesWork: wrapEndpoint(slidesWork),
    textWork: wrapEndpoint(textWork),
    musicInfo: wrapEndpoint(musicInfo),
    musicAwemeList: wrapEndpoint(musicAwemeList),
    mixAweme: wrapEndpoint(mixAweme),
    comments: wrapEndpoint(comments),
    commentReplies: wrapEndpoint(commentReplies),
    userProfile: wrapEndpoint(userProfile),
    userVideoList: wrapEndpoint(userVideoList),
    appWebCookieWork: wrapEndpoint(webCookieWork)
  }
  const ctx = makeClientCtx('douyin', '', { ...baseConfig, headers: { 'User-Agent': userAgent } }, 'douyin-guest')
  ctx.send = (spec) => channel.send(spec)
  ctx.scope = undefined
  ctx.ensureCookie = undefined
  ctx.solveChallenge = undefined
  ctx.debug = false
  const api = createApi('douyin', registry, createFetcherFromRegistry('douyin', registry, ctx)).data
  let queue: Promise<unknown> = Promise.resolve()
  const serialized = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run, run)
    queue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }
  const failure = (code: AmagiErrorCode, attempts: number, detail?: AmagiError): AmagiResult<never> => ({
    success: false,
    message: errorMessageFor(code),
    error: {
      kind: detail?.kind ?? 'network',
      code,
      message: errorMessageFor(code),
      retryable: false,
      ...(detail?.http ? { http: detail.http } : {}),
      ...(detail?.challenge ? { challenge: detail.challenge } : {})
    },
    meta: { requestId: 'douyin-guest', clientId: 'douyin-guest', platform: 'douyin', endpoint: 'douyin.guestWeb', durationMs: 0, attempts }
  })
  const caughtFailure = (error: unknown): AmagiError => {
    const known = error instanceof EndpointError || error instanceof TransportError
    const code = known ? error.code : 'NETWORK_ERROR'
    return { kind: known ? error.kind : 'network', code, message: errorMessageFor(code), retryable: false }
  }
  const output: Record<string, unknown> = {}
  for (const [name, method] of Object.entries(api)) {
    output[name] = (params?: unknown, requestConfig?: RequestConfig) =>
      serialized(async () => {
        const before = channel.attempts
        workFilterReason = undefined
        missingDataMarker = false
        const requestedSource: DouyinGuestSource['source'] =
          name === 'webCookieWork'
            ? object(params) && params.detail_source === 'web'
              ? 'web'
              : 'web-app'
            : object(params) && params.request_mode === 'web-app'
              ? 'web-app'
              : object(params) && params.request_mode === 'web-mobile'
                ? 'web-mobile'
                : 'web'
        let source: DouyinGuestSource = { source: requestedSource, requestedSource }
        const tagged = <T>(result: AmagiResult<T>): DouyinGuestWebResult<T> => ({
          ...result,
          meta: { ...result.meta, attempts: channel.attempts - before, douyinGuest: source }
        })
        if (channel.failure) return tagged(failure(channel.failure.code, 0, channel.failure))
        try {
          const hasFallback = object(params) && 'fallback_to_web' in params
          if (
            hasFallback &&
            (typeof params.fallback_to_web !== 'boolean' ||
              !['webCookieWork', 'comments', 'commentReplies'].includes(name) ||
              requestedSource !== 'web-app' ||
              (name === 'webCookieWork' &&
                ((params.detail_source !== undefined && params.detail_source !== 'app') ||
                  (params.detail_profile !== undefined && params.detail_profile !== 'default') ||
                  params.request_mode !== undefined)))
          )
            invalid('PARAM_INVALID')
          const fallbackToWeb = hasFallback && params.fallback_to_web === true
          const businessParams = hasFallback ? (({ fallback_to_web: _flag, ...rest }) => rest)(params) : params
          if (name === 'webCookieWork' && object(params) && params.detail_profile === 'story38') invalid('PARAM_INVALID')
          if (
            object(params) &&
            ((params.request_mode !== undefined &&
              params.request_mode !== 'web' &&
              params.request_mode !== 'web-app' &&
              !(
                params.request_mode === 'web-mobile' && ['work', 'videoWork', 'imageAlbumWork', 'slidesWork', 'textWork'].includes(name)
              )) ||
              (params.preserve_identity !== undefined && params.preserve_identity !== true))
          )
            invalid('PARAM_INVALID')
          channel.select({ ...baseConfig, ...requestConfig })
          let result = await method(businessParams as never, guestConfig(channel.config))
          if (
            !result.success &&
            fallbackToWeb &&
            missingDataMarker &&
            !channel.failure &&
            !result.error.challenge &&
            ['EMPTY_RESPONSE', 'NOT_FOUND'].includes(result.error.code)
          ) {
            source = { source: 'web', requestedSource, fallback: { from: 'web-app', to: 'web', reason: result.error.code } }
            missingDataMarker = false
            workFilterReason = undefined
            const fallbackParams =
              name === 'webCookieWork'
                ? { aweme_id: (businessParams as Record<string, unknown>).aweme_id, request_mode: 'web', preserve_identity: true }
                : { ...(businessParams as Record<string, unknown>), request_mode: 'web', preserve_identity: true }
            result = await callEndpoint(
              name === 'webCookieWork' ? registry.parseWork : name === 'comments' ? registry.comments : registry.commentReplies,
              ctx,
              fallbackParams,
              guestConfig(channel.config)
            )
          }
          if (!result.success) {
            if (channel.attempts > before && !['NOT_FOUND', 'PRIVATE', 'SOURCE_RESTRICTED', 'CONTENT_FILTERED'].includes(result.error.code))
              channel.failure ??= { ...result.error, message: errorMessageFor(result.error.code), retryable: false }
            const failed = failure(result.error.code, channel.attempts - before, channel.failure ?? result.error)
            if (
              workFilterReason &&
              !failed.success &&
              result.error.kind === 'forbidden' &&
              ['CONTENT_FILTERED', 'PRIVATE', 'SOURCE_RESTRICTED'].includes(result.error.code)
            ) {
              const message = `${failed.message}（平台过滤原因：${workFilterReason}）`
              return tagged({
                ...failed,
                message,
                error: { ...failed.error, message, platform: { code: result.error.platform?.code ?? '', message: workFilterReason } }
              })
            }
            return tagged(failed)
          }
          return tagged(result)
        } catch (error) {
          const local = caughtFailure(error)
          if (channel.attempts > before) channel.failure ??= local
          return tagged(failure(local.code, channel.attempts - before, channel.failure ?? local))
        }
      })
  }
  output.status = () => channel.status()
  output.initialize = (requestConfig?: RequestConfig) =>
    serialized(async () => {
      const before = channel.attempts
      try {
        channel.select({ ...baseConfig, ...requestConfig })
        await channel.ensure()
        return {
          success: true,
          message: 'success',
          data: channel.status(),
          meta: {
            requestId: 'douyin-guest',
            clientId: 'douyin-guest',
            platform: 'douyin',
            endpoint: 'douyin.guestWeb',
            durationMs: 0,
            attempts: channel.attempts - before
          }
        }
      } catch (error) {
        const local = caughtFailure(error)
        if (channel.attempts > before) channel.failure ??= local
        return failure(local.code, channel.attempts - before, channel.failure ?? local)
      }
    })
  return output as DouyinGuestWebApi
}
