import type { XiaohongshuSessionInput } from '../contracts/cookie'
import type { EndpointCtx, SignFn } from '../contracts/endpoint'
import type { ChallengeExtractor, ChallengeSolver, Judge } from '../contracts/error'
import type { Platform } from '../contracts/platform'
import type { RawResponse, RequestConfig } from '../contracts/request'
import { createBilibiliConfig } from '../platforms/bilibili/config'
import { bilibiliJudge } from '../platforms/bilibili/judge'
import { createBilibiliSigners } from '../platforms/bilibili/sign/signers'
import { createAwemeConfig } from '../platforms/douyin/app/config'
import { appGuestSessionFor } from '../platforms/douyin/app/guest/session'
import { awemeJudge } from '../platforms/douyin/app/judge'
import type { DouyinAppOptions } from '../platforms/douyin/app/options'
import { douyinJudge } from '../platforms/douyin/shared/judge'
import { solveDouyinAnticrawler } from '../platforms/douyin/web/anticrawler'
import { applyDouyinAcNonce } from '../platforms/douyin/web/anticrawler/acNonce'
import { parseDouyinCaptcha } from '../platforms/douyin/web/captcha'
import { createDouyinConfig } from '../platforms/douyin/web/config'
import { ensureDouyinVisitorCookie } from '../platforms/douyin/web/mint'
import { createDouyinSigners } from '../platforms/douyin/web/sign/signers'
import { observeDouyinWebid } from '../platforms/douyin/web/webid'
import { parseKuaishouCaptcha } from '../platforms/kuaishou/captcha'
import { createKuaishouConfig } from '../platforms/kuaishou/config'
import { kuaishouJudge } from '../platforms/kuaishou/judge'
import { createKuaishouSigners } from '../platforms/kuaishou/sign/signers'
import { parseXiaohongshuCaptcha } from '../platforms/xiaohongshu/captcha'
import { createXiaohongshuConfig } from '../platforms/xiaohongshu/config'
import { xiaohongshuJudge } from '../platforms/xiaohongshu/judge'
import { createXiaohongshuSession } from '../platforms/xiaohongshu/session'
import { createXiaohongshuSigners } from '../platforms/xiaohongshu/sign/signers'
import { type EventBus, createTransportEmitter } from '../runtime/events'
import { HttpClient } from '../transport/client'
import { TraceCollector } from '../transport/trace'
import type { ClientCtx } from './fetcher'

/**
 * 平台运行期依赖表：签名器表 + 默认 judge + 可选的风控挑战提取器 / 响应旁观者 / cookie 审计。
 *
 * 四个平台都必须 `signers` / `judge` 齐全 —— 少一项不会报编译错误，请求会
 * 不签名、或业务失败被判成成功。
 *
 * `challenge` 是**可选的第三项**：只有会给出验证页地址的平台才装（快手、小红书、抖音）。
 * 它在 judge 判出 `kind: 'risk'` 时被调用，结果进 `error.challenge`，不受
 * `debug` 开关影响 —— 它能承载验证页地址，是因为它走的是 `RiskChallenge` 那一套。
 * 取数位置不同：快手在响应体里，小红书（`verifyuuid` / `verifytype`）与抖音
 * （`x-vc-bdturing-parameters` 等验证头）只在响应头上，所以钩子收 status + headers。
 *
 * `observe` 是**可选的第四项**：只有「服务端把状态写在响应头里」的平台才装
 * （目前只有抖音，用它回收 `webid`）。每次 send 之后调用一次，只读、不影响判定。
 *
 * `ensureCookie` 是**可选的第五项**：只有「cookie 里有平台自己才认得的必填身份」的
 * 平台才装（目前只有抖音，缺访客 id 时自动铸造并合并）。每次调用在 prepare 之后、
 * build/sign 之前执行一次，返回升级后的 cookie；失败/无需升级原样返回——审计
 * **永不为调用增加失败**。抖音那一份在审计之上还叠了「预置上次解出的 `__ac_nonce`」
 * （同一条纪律：尽力而为，加不上就按原样发），见下面的接线注释。
 *
 * `solveChallenge` 是**可选的第六项**：只有「挑战是纯算法、不含人机判定」的平台才装
 * （目前只有抖音：WAF 工作量证明与 acrawler VMP 两种）。与 `challenge` 互补 ——
 * 算得出的在管线内解掉并立即重放，要真人的（滑块）才经 `challenge` 转给调用方。
 * 重放有上限（`runtime/execute.ts` 的 `SOLVE_ROUNDS`），解不出就把失败信封原样交出去。
 *
 * createClient 的 fetcher、四个 `createXxxRoutes` 与静态 fetcher 共用这张表，
 * 保证同一平台在任何入口下的签名 / 判定 / 风控行为一致。
 */
export const PLATFORM_RUNTIME: Record<
  Platform,
  {
    signers?: Record<string, SignFn>
    judge?: Judge
    challenge?: ChallengeExtractor
    observe?: (res: RawResponse, ctx: EndpointCtx) => void
    ensureCookie?: (cookie: string, userAgent?: string) => Promise<string | undefined>
    solveChallenge?: ChallengeSolver
  }
> = {
  xiaohongshu: {
    signers: createXiaohongshuSigners(),
    judge: xiaohongshuJudge,
    challenge: parseXiaohongshuCaptcha
  },
  kuaishou: { signers: createKuaishouSigners(), judge: kuaishouJudge, challenge: parseKuaishouCaptcha },
  douyin: {
    signers: createDouyinSigners(),
    judge: douyinJudge,
    challenge: parseDouyinCaptcha,
    observe: observeDouyinWebid,
    // 两件事，一件都不能少：
    // ① 访客 id 审计（缺就铸造并合并，见 platforms/douyin/web/mint.ts）；
    // ② 把上一次解出来的 `__ac_nonce` 预置上 —— 挑战段落在 execute 的 ctx 副本上、
    //    跨调用不留，不预置的话同一个客户端每次裸打页面都要白撞一次挑战
    //    （见 platforms/douyin/web/anticrawler/acNonce.ts）。
    // 顺序是先审计后预置：审计可能整串换 cookie（补上 UIFID_TEMP），而缓存键取的就是
    // 最终生效那份的身份。预置只加不删，审计结果原样保留。
    ensureCookie: async (cookie, userAgent) => {
      const audited = await ensureDouyinVisitorCookie(cookie, userAgent)
      return applyDouyinAcNonce(audited ?? cookie, userAgent) ?? audited
    },
    // 解 WAF 工作量证明与 acrawler VMP；滑块一律返回 undefined（理由见那个模块的表）。
    // 响应头与 UA 都要透传：VMP 的 nonce 只在 Set-Cookie 里，签名又摘 UA
    solveChallenge: (raw, http, identity) =>
      solveDouyinAnticrawler(raw, {
        cookie: identity.cookie,
        userAgent: identity.userAgent,
        ...(http.headers === undefined ? {} : { headers: http.headers })
      })
  },
  bilibili: { signers: createBilibiliSigners(), judge: bilibiliJudge }
}

/**
 * 平台默认 header 基线（UA / sec-ch-ua / referer / timeout 等）。
 *
 * 各平台的 `platforms/<p>/config.ts` 导出 `createXxxConfig(cookie, requestConfig?)`，
 * 所有入口统一经这里装配。
 *
 * cookie **不进基线**：cookie 是执行期身份（`ctx.cookie` + execute 的
 * `attachCookie` 管理），基线里若带创建时的 cookie，单次调用的 cookie 覆盖
 * 会被实例头里的旧值遮蔽。
 */
/** 平台默认基线构造器表（四个 config.ts 的 createXxxConfig 同构） */
type PlatformConfigBuilder = (cookie: string, requestConfig: RequestConfig) => ReturnType<typeof createDouyinConfig>

const PLATFORM_CONFIGS: Record<Platform, PlatformConfigBuilder> = {
  xiaohongshu: createXiaohongshuConfig,
  kuaishou: createKuaishouConfig,
  douyin: createDouyinConfig,
  bilibili: createBilibiliConfig
}

/**
 * 装配选项：`ClientCtx` 上那些「有槽位、要有人来装」的可选能力。
 *
 * 收成一个具名对象，槽位名与装配处的字段名一一对应，加槽位不会打乱参数位置。
 */
export interface CtxAssembly {
  /** 提供时使用独立的抖音 App 传输上下文，不采用 Web Cookie 与访客铸造。 */
  douyinApp?: DouyinAppOptions
  /** 事件总线。不传则整条链路不发事件（v6 遗留调用点就不传） */
  bus?: EventBus
  /**
   * 排障开关（`ClientOptions.debug`）：失败信封带 `error.raw`，
   * 且信封的 `meta.trace` 带每次底层请求的明细。两样东西一个开关 ——
   * 见 `client/createClient.ts` 的 `ClientOptions.debug`。
   */
  debug?: boolean
}

/**
 * 造一个平台的运行期上下文：平台基线 + transport 的 send + 签名器表 + 默认 judge。
 *
 * 一个 client 实例在「新管线」这半边共享的东西（身份 / cookie / 请求配置 /
 * transport）每个平台一份 —— cookie 是**该平台**的 cookie。
 *
 * `clientId` 用于区分创建者（实例化 client / HTTP 路由 / 静态 fetcher），
 * 进入 meta 与事件负载。
 *
 * `assembly` 是**可选能力的装配点**：
 * - `bus`：`ctx.bus` 让 `runtime/execute.ts` 发 `api:success` / `api:error`，
 *   `ctx.scope` 让每次调用的 `HttpClient` 带上 `createTransportEmitter` 出口，
 *   于是 `http:*` / `network:*` / `log:warn` / `log:error` 也发得出去。
 * - `debug`：`ctx.debug` 一路到 execute 的 `fromVerdict`，失败信封才有
 *   `error.raw`；同一位还开着 `TraceCollector.enabled`，于是 `meta.trace`
 *   才有明细（`trace` 没有独立开关，与 `debug` 是同一个）。
 * @param platform - 平台
 * @param cookie - 该平台的 cookie
 * @param requestConfig - 实例级请求配置
 * @param clientId - 创建者标识，进 `meta.clientId`
 * @param assembly - 装配选项（事件总线 / debug）
 * @returns 运行期上下文
 */
export const makeClientCtx = (
  platform: Platform,
  identity: string | XiaohongshuSessionInput,
  requestConfig: RequestConfig = {},
  clientId = 'shared',
  assembly: CtxAssembly = {}
): ClientCtx => {
  const { bus, debug } = assembly
  if (typeof identity !== 'string' && platform !== 'xiaohongshu') throw new TypeError('该平台只接受 Cookie 字符串')
  const xiaohongshuSession = typeof identity === 'string' ? undefined : createXiaohongshuSession(identity)
  const cookie = typeof identity === 'string' ? identity : xiaohongshuSession!.cookie
  const app = platform === 'douyin' && assembly.douyinApp !== undefined
  const appSession = app && assembly.douyinApp?.signerBaseUrl?.trim() ? appGuestSessionFor(assembly.douyinApp!) : undefined
  const def = app ? createAwemeConfig('', requestConfig) : PLATFORM_CONFIGS[platform](cookie, requestConfig)
  def.headers.delete('cookie')
  const headers = def.headers.toJSON()
  // enabled 决定「明细是否随信封带出」，计数与登记始终发生（attempts 与开关无关）
  const trace = new TraceCollector({ enabled: debug ?? false })
  const http = new HttpClient({ headers, requestConfig: def.requestConfig, trace })
  const runtime: (typeof PLATFORM_RUNTIME)[Platform] = app ? { judge: awemeJudge } : PLATFORM_RUNTIME[platform]
  return {
    clientId,
    platform,
    cookie: app ? '' : cookie,
    ...(app ? { douyinApp: assembly.douyinApp ?? {}, ...(appSession ? { douyinAppSession: appSession } : {}) } : {}),
    ...(xiaohongshuSession === undefined ? {} : { xiaohongshuSession }),
    userAgent: def.headers.get('user-agent') ?? '',
    requestConfig: def.requestConfig,
    trace,
    signers: runtime.signers,
    judge: runtime.judge,
    ...(runtime.challenge === undefined ? {} : { challenge: runtime.challenge }),
    ...(runtime.observe === undefined ? {} : { observe: runtime.observe }),
    ...(runtime.ensureCookie === undefined
      ? {}
      : {
          ensureCookie:
            platform === 'douyin' && !app
              ? async (currentCookie: string, userAgent?: string) => {
                  const audited = await ensureDouyinVisitorCookie(currentCookie, userAgent, {
                    onDiagnostic: (diagnostic) => {
                      try {
                        bus?.emit('log:warn', { level: 'warn', message: '[douyin.visitorMint] 访客凭据准备未完成', args: [diagnostic] })
                      } catch {
                        /* 日志观察者不影响身份。 */
                      }
                    }
                  })
                  return applyDouyinAcNonce(audited ?? currentCookie, userAgent) ?? audited
                }
              : runtime.ensureCookie
        }),
    ...(runtime.solveChallenge === undefined ? {} : { solveChallenge: runtime.solveChallenge }),
    ...(bus === undefined ? {} : { bus }),
    // 不写 `debug: undefined` —— ctx 上不该凭空多一个键（与信封「运行时形状
    // 与声明一致」同一条纪律）
    ...(debug === undefined ? {} : { debug }),
    // 第三参是单次调用的 per-call 配置：execute 会把调用级 requestConfig
    // 一路带到这里（实例配置在构造时已进 HttpClient）
    send: async (spec, reason, perCall) => {
      const response = await http.send(spec, reason, perCall)
      appSession?.observe(response)
      return response
    },
    // 一次调用一份 trace + 一个绑本次 meta 的事件出口：
    // ① `TraceCollector` 的契约是「一次逻辑调用配一个」，而这个 ctx 是
    //    「实例 × 平台」一份、跨调用复用的 —— 共用一个收集器会让
    //    `meta.attempts` 越用越大（HTTP 路由那份还会无上限攒 records）。
    // ② `http:*` / `network:*` 的负载要带本次调用的 requestId / endpoint，
    //    所以出口只能按调用绑，不能在这里一次性绑死。
    scope: (meta) => {
      const callTrace = new TraceCollector({ enabled: debug ?? false })
      const callHttp = new HttpClient({
        headers,
        requestConfig: def.requestConfig,
        trace: callTrace,
        ...(bus === undefined ? {} : { emit: createTransportEmitter(bus, meta) })
      })
      return {
        trace: callTrace,
        send: async (spec, reason, perCall) => {
          const response = await callHttp.send(spec, reason, perCall)
          appSession?.observe(response)
          return response
        }
      }
    }
  }
}

/** 会话 / 一次性请求用的运行期 HttpClient（带平台基线，不带签名器） */
export const makeSessionHttp = (
  platform: Platform,
  cookie: string,
  requestConfig: RequestConfig = {}
): { http: HttpClient; trace: TraceCollector } => {
  const def = PLATFORM_CONFIGS[platform](cookie, requestConfig)
  def.headers.delete('cookie')
  const trace = new TraceCollector()
  return { http: new HttpClient({ headers: def.headers.toJSON(), requestConfig: def.requestConfig, trace }), trace }
}
