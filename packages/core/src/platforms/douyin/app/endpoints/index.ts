import type { Registry } from '../../../../contracts/endpoint'
import { commandTrans } from './commandTrans'
import { commentReplies } from './commentReplies'
import { comments } from './comments'
import { webCookieWork } from './cookieWork'
import { emojiResource } from './emojiResource'
import { guestEmojiResource } from './emojiResourceGuest'
import { feed } from './feed'
import { imageAlbumWork } from './imageAlbumWork'
import { mixAweme } from './mixAweme'
import { musicAwemeList } from './musicAwemeList'
import { musicInfo } from './musicInfo'
import { parseWork } from './parseWork'
import { shareCarrierParse } from './shareCarrierParse'
import { shareSettings } from './shareSettings'
import { shortUrl } from './shortUrl'
import { slidesWork } from './slidesWork'
import { suggestWords } from './suggestWords'
import { textWork } from './textWork'
import { userProfile } from './userProfile'
import { userVideoList } from './userVideoList'
import { videoWork } from './videoWork'

/**
 * 抖音 App 端点注册表，包含签名接口与已实测的匿名接口。
 *
 * 键名保留历史的 `app` 前缀：`EndpointDef.name`、`API_NAMES` 与
 * `client.douyin.app` 的方法名都从这些键派生，公开面不随目录调整而改变。
 */
export const awemeRegistry = {
  appParseWork: parseWork,
  appCommandTrans: commandTrans,
  appVideoWork: videoWork,
  appImageAlbumWork: imageAlbumWork,
  appSlidesWork: slidesWork,
  appTextWork: textWork,
  appComments: comments,
  appCommentReplies: commentReplies,
  appUserProfile: userProfile,
  appUserVideoList: userVideoList,
  appMusicInfo: musicInfo,
  appMusicAwemeList: musicAwemeList,
  appMixAweme: mixAweme,
  appSuggestWords: suggestWords,
  appEmojiResourceMeta: emojiResource,
  appShortUrl: shortUrl,
  appShareCarrierParse: shareCarrierParse,
  appShareSettings: shareSettings,
  appFeed: feed
} as const satisfies Registry
/** 免原生签名端点，使用历史 Web 上下文；WebCookieWork 显式携带已有 Web 凭据。 */
export const douyinGuestAppRegistry = { emojiResourceMeta: guestEmojiResource, appWebCookieWork: webCookieWork } as const satisfies Registry
export const douyinAppRegistry = { ...awemeRegistry, ...douyinGuestAppRegistry } as const satisfies Registry

export {
  commandTrans,
  commentReplies,
  comments,
  emojiResource,
  feed,
  guestEmojiResource,
  imageAlbumWork,
  mixAweme,
  musicAwemeList,
  musicInfo,
  parseWork,
  shareCarrierParse,
  shareSettings,
  shortUrl,
  slidesWork,
  suggestWords,
  textWork,
  userProfile,
  userVideoList,
  videoWork,
  webCookieWork
}

/** 兼容别名：保留带 `app` 前缀的旧导出名，避免既有 import 断裂。 */
export {
  commandTrans as appCommandTrans,
  commentReplies as appCommentReplies,
  comments as appComments,
  emojiResource as appEmojiResourceMeta,
  feed as appFeed,
  imageAlbumWork as appImageAlbumWork,
  mixAweme as appMixAweme,
  musicAwemeList as appMusicAwemeList,
  musicInfo as appMusicInfo,
  parseWork as appParseWork,
  shareCarrierParse as appShareCarrierParse,
  shareSettings as appShareSettings,
  shortUrl as appShortUrl,
  slidesWork as appSlidesWork,
  suggestWords as appSuggestWords,
  textWork as appTextWork,
  userProfile as appUserProfile,
  userVideoList as appUserVideoList,
  videoWork as appVideoWork
}
export { guestEmojiResource as emojiResourceMeta }
