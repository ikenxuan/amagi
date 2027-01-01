/**
 * 抖音公开工具面（`amagi.douyin` / `client.douyin` 上的工具集）。
 *
 * 公开构件各自有来处，**不复制**：
 * - `douyinPassport` —— v7 实现（`./web/passport`，登录会话与 fetcher 共用同一份）
 * - `douyinSign` —— v6 保留实现，在 `../legacy/douyin/`
 * - `credentials` —— Cookie 规范化、登录态探测与显式游客握手（v7）
 * - `createDouyinRoutes` —— v7 路由工厂（`./routes`）
 *
 * 这里**故意没有** v6 的 `douyinApiUrls`：v7 门面上挂的是 v7 自己的 URL 构造器
 * （`./web/api`，经 `tools.douyin.apiUrls` 到达），v6 那份从包顶层
 * （`import { douyinApiUrls } from '@ikenxuan/amagi'`）与 `@ikenxuan/amagi/compat`
 * 的 `client.douyin.douyinApiUrls` 到达 —— 两份同名不同义的东西从此不坐在同一个对象上。
 *
 * @module platforms/douyin/utils
 */

import { douyinSign } from '../legacy/douyin/sign'
export {
  extractDouyinWorkId,
  matchDouyinShareCommands,
  parseDouyinArticleContent,
  parseDouyinYydsCommand,
  resolveDouyinShareInput
} from './share-input'
export type { DouyinArticleContentResult, DouyinShareCarrierParams, DouyinShareInputOptions, DouyinShareInputResult } from './share-input'
export { resolveDouyinWork } from './resolve-work'
export { resolveDouyinMusic } from './resolve-music'
export type {
  DouyinMusicSource,
  DouyinResolvedMusic,
  DouyinMusicRawResponse,
  DouyinMusicResolution,
  DouyinMusicResolutionReason,
  DouyinMusicResolutionStep,
  DouyinMusicResolverOptions,
  DouyinMusicResolverClient
} from './resolve-music'
export { createDouyinGuestWeb, DOUYIN_GUEST_BOOTSTRAP_UA, DOUYIN_GUEST_WEB_UA } from './web-guest'
export type { DouyinGuestWebApi, DouyinGuestWebStatus, DouyinGuestWebResult, DouyinGuestSource, GuestParams } from './web-guest'
export type { DouyinWebAppWorkData } from './app/endpoints/cookieWork'
export type { WebAppDetailSource } from './app/webCookieWork'
export type {
  DouyinWorkSource,
  DouyinResolvedWork,
  DouyinWorkRawResponse,
  DouyinWorkResolution,
  DouyinWorkResolutionStep,
  DouyinWorkResolverOptions,
  DouyinWorkResolverClient
} from './resolve-work'
import { extractDouyinTextStickers } from './work-stickers'
export { extractDouyinTextStickers } from './work-stickers'
export type { DouyinTextSticker, DouyinTextStickerOptions, DouyinStickerSource, DouyinStickerTextSource } from './work-stickers'
import { normalizeDouyinCookie } from './web/cookie'
import { resolveDouyinCredential } from './web/credential'
import { configureDouyinGuestCache, mintDouyinGuestCookie } from './web/guest/credential'
import { checkDouyinLoginState, clearDouyinLoginStateCache, isDouyinCookieUsable } from './web/loginState'
import * as douyinPassport from './web/passport'

export * from './routes'
export { douyinPassport, douyinSign }
export {
  checkDouyinLoginState,
  clearDouyinLoginStateCache,
  configureDouyinGuestCache,
  isDouyinCookieUsable,
  mintDouyinGuestCookie,
  normalizeDouyinCookie,
  resolveDouyinCredential
}
export type { NormalizedDouyinCookie, UifidSource as DouyinUifidSource } from './web/cookie'
export type {
  CredentialOrigin as DouyinCredentialOrigin,
  ResolvedDouyinCredential,
  ResolveOptions as ResolveDouyinCredentialOptions
} from './web/credential'
export type { DouyinCredentialRequestOptions } from './web/credentialRequest'
export type { MintDouyinGuestCookieOptions } from './web/guest/credential'
export type { CheckDouyinLoginStateOptions, DouyinLoginCheck, DouyinLoginState } from './web/loginState'

/**
 * 未绑定账号的凭据工具：静态与实例入口均需显式传入 cookie / 请求配置。
 * resolve / mintGuestCookie 可能向抖音首页发两次握手请求（`__ac_signature` 纯算，
 * 不执行挑战页脚本）；普通取数不会自动调用。
 */
const credentials = {
  normalizeCookie: normalizeDouyinCookie,
  resolve: resolveDouyinCredential,
  checkLoginState: checkDouyinLoginState,
  isCookieUsable: isDouyinCookieUsable,
  clearLoginStateCache: clearDouyinLoginStateCache,
  mintGuestCookie: mintDouyinGuestCookie,
  configureGuestCache: configureDouyinGuestCache
}

type douyinUtilsModel = {
  /** 签名算法相关（v6 实现，在 `../legacy/douyin/`；比 v7 的签名表多一个 `SecSdk` 静态方法） */
  sign: typeof import('../legacy/douyin/sign').douyinSign

  /**
   * passport 扫码登录协议（签名、CookieJar、响应解析）
   *
   * 日常调用请优先用 `douyinFetcher` 上的 `requestPassportQrcode` 等方法，
   * 这里暴露的是底层构件，便于自行编排或做单元测试。
   */
  passport: typeof import('./web/passport')

  /** 显式凭据工具；传入 cookie 与请求选项，不自动绑定客户端身份。 */
  credentials: typeof credentials
  /** 仅从作品 JSON 提取文字贴纸，不下载媒体、不OCR。 */
  extractTextStickers: typeof extractDouyinTextStickers
}

/** 抖音相关功能模块 (工具集) */
export const douyinUtils: douyinUtilsModel = {
  sign: douyinSign,
  passport: douyinPassport,
  credentials,
  extractTextStickers: extractDouyinTextStickers
}
