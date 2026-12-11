import type { EndpointName } from '../contracts/endpoint'
import type { Platform } from '../contracts/platform'

/**
 * 端点名 → 方法名的映射。
 *
 * **全仓唯一一处手写映射。** 其余派生物（参数类型、校验、路由、fetcher 方法集合、
 * bound fetcher、文档清单）都从 registry 推出来，只有这张表必须手写 ——
 * 因为方法名里有 16 个不规则形式，不可能用「`fetch` + 首字母大写」拼出来
 * （`parseWork` 没有 `fetch` 前缀、`comments` 叫 `fetchWorkComments`、
 * `search` 叫 `searchContent`、`avToBv` 叫 `convertAvToBv` …）。
 *
 * 这张表漏一个，就等于某个方法在 fetcher 上凭空消失。
 *
 * 抖音 passport 的 4 个方法（`requestPassportQrcode` / `checkPassportQrcode` /
 * `sendPassportVerifyCode` / `validatePassportVerifyCode`）**不在这里** ——
 * 它们是会话而不是端点，走 `client.douyin.web.auth` 那一套。
 */
export const METHOD_NAMES = {
  // 抖音 Android：SDK 挂载于 douyin.fetcher.aweme，统一 app 前缀。
  'douyin.appParseWork': 'appParseWork',
  'douyin.appCommandTrans': 'appFetchCommandTrans',
  'douyin.appVideoWork': 'appFetchVideoWork',
  'douyin.appImageAlbumWork': 'appFetchImageAlbumWork',
  'douyin.appSlidesWork': 'appFetchSlidesWork',
  'douyin.appTextWork': 'appFetchTextWork',
  'douyin.appComments': 'appFetchWorkComments',
  'douyin.appCommentReplies': 'appFetchCommentReplies',
  'douyin.appUserProfile': 'appFetchUserProfile',
  'douyin.appUserVideoList': 'appFetchUserVideoList',
  'douyin.appUserFavoriteList': 'appFetchUserFavoriteList',
  'douyin.appUserRecommendList': 'appFetchUserRecommendList',
  'douyin.appSearch': 'appSearchContent',
  'douyin.appSuggestWords': 'appFetchSuggestWords',
  'douyin.appMusicInfo': 'appFetchMusicInfo',
  'douyin.appMusicAwemeList': 'appFetchMusicAwemeList',
  'douyin.appMixAweme': 'appFetchMixAweme',
  'douyin.appLiveRoomInfo': 'appFetchLiveRoomInfo',
  'douyin.appEmojiResourceMeta': 'appFetchEmojiResourceMeta',
  'douyin.appDanmakuList': 'appFetchDanmakuList',
  'douyin.appShortUrl': 'appFetchShortUrl',
  'douyin.appShareSettings': 'appFetchShareSettings',
  'douyin.appShareCarrierParse': 'appFetchShareCarrierParse',
  'douyin.appFeed': 'appFetchFeed',
  'douyin.appWebCookieWork': 'appFetchWebCookieWork',
  // ─────────────── douyin：26 个 ───────────────
  'douyin.videoWork': 'fetchVideoWork',
  'douyin.imageAlbumWork': 'fetchImageAlbumWork',
  'douyin.slidesWork': 'fetchSlidesWork',
  'douyin.slidesInfo': 'fetchSlidesInfo',
  'douyin.textWork': 'fetchTextWork',
  /** ⚠️ 不规则：没有 `fetch` 前缀 */
  'douyin.parseWork': 'parseWork',
  /** ⚠️ 不规则：`comments` → `fetchWorkComments` */
  'douyin.comments': 'fetchWorkComments',
  'douyin.commentReplies': 'fetchCommentReplies',
  'douyin.danmakuList': 'fetchDanmakuList',
  'douyin.userProfile': 'fetchUserProfile',
  'douyin.userVideoList': 'fetchUserVideoList',
  'douyin.userFavoriteList': 'fetchUserFavoriteList',
  'douyin.userRecommendList': 'fetchUserRecommendList',
  /** ⚠️ 不规则：`search` → `searchContent` */
  'douyin.search': 'searchContent',
  'douyin.shortUrl': 'fetchShortUrl',
  'douyin.suggestWords': 'fetchSuggestWords',
  'douyin.musicInfo': 'fetchMusicInfo',
  'douyin.musicAwemeList': 'fetchMusicAwemeList',
  'douyin.mixAweme': 'fetchMixAweme',
  'douyin.liveRoomInfo': 'fetchLiveRoomInfo',
  'douyin.emojiList': 'fetchEmojiList',
  'douyin.dynamicEmojiList': 'fetchDynamicEmojiList',
  /** ⚠️ 不规则：`request` 前缀 */
  'douyin.loginQrcode': 'requestLoginQrcode',
  // 免鉴权四条（#188）。名字都是规则派生（`fetch` + 首字母大写），本来可以靠
  // `methodNameFor` 的兜底；显式写进表里是因为下游 `kkkkkk-10086` 用能力探针
  // （`douyinGuest('fetchGuestUserInfo')` 取不到就降级）按名字找方法 ——
  // 名字是对外契约的一部分，不该由兜底规则决定
  'douyin.guestUserInfo': 'fetchGuestUserInfo',
  'douyin.guestMusicInfo': 'fetchGuestMusicInfo',
  'douyin.guestMusicAwemeList': 'fetchGuestMusicAwemeList',
  'douyin.emojiResourceMeta': 'fetchEmojiResourceMeta',

  // ─────────────── bilibili：27 个 ───────────────
  'bilibili.videoInfo': 'fetchVideoInfo',
  /** ⚠️ 不规则：多了 `Url` 后缀 */
  'bilibili.videoStream': 'fetchVideoStreamUrl',
  'bilibili.videoDanmaku': 'fetchVideoDanmaku',
  'bilibili.comments': 'fetchComments',
  'bilibili.commentReplies': 'fetchCommentReplies',
  'bilibili.userCard': 'fetchUserCard',
  'bilibili.userDynamicList': 'fetchUserDynamicList',
  'bilibili.userLiveStatus': 'fetchUserLiveStatus',
  'bilibili.userSpaceInfo': 'fetchUserSpaceInfo',
  'bilibili.uploaderTotalViews': 'fetchUploaderTotalViews',
  'bilibili.dynamicDetail': 'fetchDynamicDetail',
  'bilibili.bangumiInfo': 'fetchBangumiInfo',
  /** ⚠️ 不规则：多了 `Url` 后缀 */
  'bilibili.bangumiStream': 'fetchBangumiStreamUrl',
  'bilibili.liveRoomInfo': 'fetchLiveRoomInfo',
  /** ⚠️ 不规则：多了 `Info` 后缀 */
  'bilibili.liveRoomInit': 'fetchLiveRoomInitInfo',
  'bilibili.articleContent': 'fetchArticleContent',
  'bilibili.articleCards': 'fetchArticleCards',
  'bilibili.articleInfo': 'fetchArticleInfo',
  'bilibili.articleListInfo': 'fetchArticleListInfo',
  'bilibili.loginStatus': 'fetchLoginStatus',
  'bilibili.emojiList': 'fetchEmojiList',
  /** ⚠️ 不规则：`request` 前缀 */
  'bilibili.loginQrcode': 'requestLoginQrcode',
  /** ⚠️ 不规则：`check` 前缀 */
  'bilibili.qrcodeStatus': 'checkQrcodeStatus',
  /** ⚠️ 不规则：`convert` 前缀 */
  'bilibili.avToBv': 'convertAvToBv',
  /** ⚠️ 不规则：`convert` 前缀 */
  'bilibili.bvToAv': 'convertBvToAv',
  /** ⚠️ 不规则：`request` 前缀 */
  'bilibili.captchaFromVoucher': 'requestCaptchaFromVoucher',
  /** ⚠️ 不规则：`validate` 前缀 + `Result` 后缀 */
  'bilibili.validateCaptcha': 'validateCaptchaResult',

  // ─────────────── kuaishou：14 个 ───────────────
  'kuaishou.videoWork': 'fetchVideoWork',
  /** 完整版 `photo/info`：当前稳定撞 `2001` 风控，主通道是 `fetchVideoWork` */
  'kuaishou.videoWorkFull': 'fetchVideoWorkFull',
  'kuaishou.userProfile': 'fetchUserProfile',
  'kuaishou.userWorkList': 'fetchUserWorkList',
  'kuaishou.liveRoomInfo': 'fetchLiveRoomInfo',
  'kuaishou.emojiList': 'fetchEmojiList',
  'kuaishou.emotionPackageList': 'fetchEmotionPackageList',
  'kuaishou.slideFeed': 'fetchSlideFeed',
  'kuaishou.searchUser': 'fetchSearchUser',
  'kuaishou.searchWorkList': 'fetchSearchWorkList',
  'kuaishou.loginUserProfile': 'fetchLoginUserProfile',
  // 与抖音的 `douyin.danmakuList` 同名，方法名也一致
  'kuaishou.danmakuList': 'fetchDanmakuList',
  /** ⚠️ 不规则：`comments` → `fetchWorkComments` */
  'kuaishou.comments': 'fetchWorkComments',
  // 与抖音的 `douyin.commentReplies` 同名，方法名也一致
  'kuaishou.commentReplies': 'fetchCommentReplies',

  // ─────────────── xiaohongshu：13 个 ───────────────
  'xiaohongshu.homeFeed': 'fetchHomeFeed',
  'xiaohongshu.noteDetail': 'fetchNoteDetail',
  'xiaohongshu.noteComments': 'fetchNoteComments',
  'xiaohongshu.subComments': 'fetchSubComments',
  'xiaohongshu.userProfile': 'fetchUserProfile',
  'xiaohongshu.userNoteList': 'fetchUserNoteList',
  'xiaohongshu.emojiList': 'fetchEmojiList',
  'xiaohongshu.searchHotList': 'fetchSearchHotList',
  'xiaohongshu.liveRoom': 'fetchLiveRoom',
  'xiaohongshu.liveStatus': 'fetchLiveStatus',
  'xiaohongshu.liveSquare': 'fetchLiveSquare',
  /** ⚠️ 不规则：没有 `fetch` 前缀 */
  'xiaohongshu.searchNotes': 'searchNotes',
  /** ⚠️ 不规则：与笔记搜索保持相同命名 */
  'xiaohongshu.searchUser': 'searchUser'
} as const satisfies Record<EndpointName, string>

/** 映射表里已登记的端点全名 */
export type MappedEndpointName = keyof typeof METHOD_NAMES

/** 某个端点全名对应的公开方法名（类型层查表，供 `FetcherOf` 用） */
export type MethodNameOf<Full extends string> = Full extends MappedEndpointName ? (typeof METHOD_NAMES)[Full] : never

/**
 * 拼端点全名
 * @param platform - 平台
 * @param endpoint - 端点短名
 * @returns `'<platform>.<endpoint>'`
 */
export const fullNameOf = (platform: Platform, endpoint: string): EndpointName => `${platform}.${endpoint}`

/**
 * 查某个端点的方法名
 * @param platform - 平台
 * @param endpoint - 端点短名
 * @returns 方法名；没登记则 `undefined`
 */
export const methodNameOf = (platform: Platform, endpoint: string): string | undefined =>
  (METHOD_NAMES as Record<string, string>)[fullNameOf(platform, endpoint)]

/**
 * 取某个平台的全部映射
 * @param platform - 平台
 * @returns 端点短名 → 方法名
 */
export const methodNamesOf = (platform: Platform): Record<string, string> => {
  const prefix = `${platform}.`
  const out: Record<string, string> = {}
  for (const [full, method] of Object.entries(METHOD_NAMES)) {
    if (full.startsWith(prefix)) out[full.slice(prefix.length)] = method
  }
  return out
}
