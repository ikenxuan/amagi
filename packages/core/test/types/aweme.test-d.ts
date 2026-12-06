import { createClient } from 'amagi/client/createClient'
import type { DataOf, PublicParamsOf } from 'amagi/contracts/endpoint'
import type { DouyinAppApi } from 'amagi/index'
import { awemeRegistry } from 'amagi/platforms/douyin/app/endpoints'
import type { DouyinAppCommandTransData } from 'amagi/platforms/douyin/app/endpoints/commandTrans'
import type * as Response from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

type IsAny<T> = 0 extends 1 & T ? true : false
type AppFeedAweme = Response.DouyinAppFeedResponseSuccess['aweme_list'][number]
type AppFeedSticker = NonNullable<AppFeedAweme['interaction_stickers']>[number]
type AppFeedTagInteraction = NonNullable<AppFeedSticker['tag_interaction']>
type AppParseWorkStickers = Response.DouyinAppParseWorkResponseSuccess['aweme_detail']['interaction_stickers']
type AppParseWorkSticker = NonNullable<AppParseWorkStickers>[number]
type AppParseWorkImageSticker = NonNullable<
  NonNullable<Response.DouyinAppParseWorkResponseSuccess['aweme_detail']['images']>[number]['interaction_stickers']
>[number]
type AppImageAlbumWorkStickers = Response.DouyinAppImageAlbumWorkResponseSuccess['aweme_detail']['interaction_stickers']
type AppImageAlbumWorkSticker = NonNullable<AppImageAlbumWorkStickers>[number]
type AppImageAlbumWorkImageSticker = NonNullable<
  NonNullable<Response.DouyinAppImageAlbumWorkResponseSuccess['aweme_detail']['images']>[number]['interaction_stickers']
>[number]
type AppSlidesWorkSticker = NonNullable<Response.DouyinAppSlidesWorkResponseSuccess['aweme_detail']['interaction_stickers']>[number]
type AppSlidesWorkImage = Response.DouyinAppSlidesWorkResponseSuccess['aweme_detail']['images'][number]
type AppSlidesWorkImageSticker = NonNullable<AppSlidesWorkImage['interaction_stickers']>[number]

describe('App 类型独立于 Web 响应且隐藏内部参数', () => {
  it('成功样本连接生成的 App 响应类型', () => {
    expectTypeOf<DataOf<typeof awemeRegistry.appParseWork>>().toEqualTypeOf<Response.DouyinAppParseWorkResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appVideoWork>>().toEqualTypeOf<Response.DouyinAppVideoWorkResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appImageAlbumWork>>().toEqualTypeOf<Response.DouyinAppImageAlbumWorkResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appSlidesWork>>().toEqualTypeOf<Response.DouyinAppSlidesWorkResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appTextWork>>().toEqualTypeOf<Response.DouyinAppTextWorkResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appMixAweme>>().toEqualTypeOf<Response.DouyinAppMixAwemeResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appComments>>().toEqualTypeOf<Response.DouyinAppCommentsResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appCommentReplies>>().toEqualTypeOf<Response.DouyinAppCommentRepliesResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appUserProfile>>().toEqualTypeOf<Response.DouyinAppUserProfileResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appUserVideoList>>().toEqualTypeOf<Response.DouyinAppUserVideoListResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appMusicInfo>>().toEqualTypeOf<Response.DouyinAppMusicInfoResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appMusicAwemeList>>().toEqualTypeOf<Response.DouyinAppMusicAwemeListResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appSuggestWords>>().toEqualTypeOf<Response.DouyinAppSuggestWordsResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appDanmakuList>>().toEqualTypeOf<Response.DouyinAppDanmakuListResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appEmojiResourceMeta>>().toEqualTypeOf<Response.DouyinAppEmojiResourceMetaResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appShortUrl>>().toEqualTypeOf<Response.DouyinAppShortUrlResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appFeed>>().toEqualTypeOf<Response.DouyinAppFeedResponse>()
  })

  it('App 响应类型与录制样本生成的推荐流结构保持一致', () => {
    expectTypeOf<IsAny<AppFeedAweme['aweme_id']>>().toEqualTypeOf<false>()
    expectTypeOf<AppFeedAweme['aweme_id']>().toEqualTypeOf<string>()
    expectTypeOf<AppFeedAweme['desc']>().toEqualTypeOf<string>()
    expectTypeOf<Response.DouyinAppFeedResponse['status_code']>().toEqualTypeOf<number>()
  })

  it('推荐流作品声明悬浮标签文字和位置数据', () => {
    expectTypeOf<[AppFeedAweme['interaction_stickers']]>().toEqualTypeOf<[AppFeedSticker[] | null]>()
    expectTypeOf<[IsAny<AppFeedTagInteraction['title']>]>().toEqualTypeOf<[false]>()
    expectTypeOf<[AppFeedTagInteraction['title']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppFeedTagInteraction['custom_tag']['name']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppFeedSticker['image_index']]>().toEqualTypeOf<[number]>()
    expectTypeOf<[AppFeedSticker['track_info']]>().toEqualTypeOf<[string]>()
  })

  it('单作品与图集详情声明悬浮标签字段', () => {
    expectTypeOf<[AppParseWorkStickers]>().toEqualTypeOf<[NonNullable<AppParseWorkStickers> | null]>()
    expectTypeOf<[AppParseWorkSticker['tag_interaction']['title']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppParseWorkSticker['tag_interaction']['custom_tag']['name']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppParseWorkImageSticker['tag_interaction']['title']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppImageAlbumWorkStickers]>().toEqualTypeOf<[NonNullable<AppImageAlbumWorkStickers> | null]>()
    expectTypeOf<[AppImageAlbumWorkSticker['tag_interaction']['title']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppImageAlbumWorkSticker['tag_interaction']['custom_tag']['name']]>().toEqualTypeOf<[string]>()
    expectTypeOf<[AppImageAlbumWorkImageSticker['tag_interaction']['title']]>().toEqualTypeOf<[string]>()
  })

  it('App 合辑详情声明悬浮标签字段', () => {
    expectTypeOf<AppSlidesWorkSticker['tag_interaction']['title']>().toEqualTypeOf<string>()
    expectTypeOf<AppSlidesWorkSticker['tag_interaction']['custom_tag']['name']>().toEqualTypeOf<string>()
    expectTypeOf<AppSlidesWorkSticker['image_index']>().toEqualTypeOf<number>()
    expectTypeOf<AppSlidesWorkSticker['track_info']>().toEqualTypeOf<string>()
  })

  it('App 合辑详情声明图片级悬浮标签字段', () => {
    expectTypeOf<AppSlidesWorkImageSticker['tag_interaction']['title']>().toEqualTypeOf<string>()
    expectTypeOf<AppSlidesWorkImageSticker['tag_interaction']['custom_tag']['name']>().toEqualTypeOf<string>()
    expectTypeOf<AppSlidesWorkImageSticker['image_index']>().toEqualTypeOf<number>()
    expectTypeOf<AppSlidesWorkImageSticker['track_info']>().toEqualTypeOf<string>()
  })

  it('无成功样本的 4 个接口保留宽类型', () => {
    expectTypeOf<DataOf<typeof awemeRegistry.appUserFavoriteList>>().toBeAny()
    expectTypeOf<DataOf<typeof awemeRegistry.appUserRecommendList>>().toBeAny()
    expectTypeOf<DataOf<typeof awemeRegistry.appSearch>>().toBeAny()
    expectTypeOf<DataOf<typeof awemeRegistry.appLiveRoomInfo>>().toBeAny()
  })

  it('分享接口分别声明分享规则和口令解析对象', () => {
    expectTypeOf<DataOf<typeof awemeRegistry.appShareSettings>>().toEqualTypeOf<Response.DouyinAppShareSettingsResponse>()
    expectTypeOf<DataOf<typeof awemeRegistry.appShareCarrierParse>>().toEqualTypeOf<Response.DouyinAppShareCarrierParseResponse>()
    expectTypeOf<Response.DouyinAppShareSettingsResponse['command_patterns']>().toEqualTypeOf<string[]>()
    expectTypeOf<Response.DouyinAppShareCarrierParseResponse['data']['schema']>().toEqualTypeOf<string>()
    expectTypeOf<Response.DouyinAppShareCarrierParseResponse['data']['share_scene']>().toEqualTypeOf<string>()
    expectTypeOf<Response.DouyinAppShareCarrierParseResponse['data']['share_user_info']['user_id']>().toEqualTypeOf<string>()
    expectTypeOf<DataOf<typeof awemeRegistry.appCommandTrans>>().toEqualTypeOf<DouyinAppCommandTransData>()
  })

  it('调用形式和必要参数', () => {
    const client = createClient({ douyin: { app: { signerBaseUrl: 'http://127.0.0.1:8787' } } })
    expectTypeOf(client.douyin.app).toEqualTypeOf<DouyinAppApi>()
    // @ts-expect-error 不再暴露旧 signer 协议回退开关
    createClient({ douyin: { app: { signerBaseUrl: 'http://127.0.0.1:8787', session: false } } })
    expectTypeOf<PublicParamsOf<typeof awemeRegistry.appComments>>().toEqualTypeOf<{ aweme_id: string; number?: number }>()
    client.douyin.app.comments({ aweme_id: '1', number: 2 })
    client.douyin.app.emojiResource()
    client.douyin.app.emojiResource({ version_name: '17.4.0' })
    client.douyin.app.guestEmojiResource({ version_name: '17.4.0' })
    client.douyin.app.shareSettings()
    client.douyin.app.shareCarrierParse({ code_info: 'ǚfejhi0svxYb9➝' })
    client.douyin.app.shareCarrierParse({ code_info: 'ǚfejhi0svxYb9➝', carrier_type: 5, source_from: '' })
    // @ts-expect-error 匿名口令兑换必须传完整匹配片段
    client.douyin.app.shareCarrierParse({})
    client.douyin.app.commandTrans({ command: 'ˇAbCdEf12345Š', clipboard_timestamp: 1763000000000 })
    // @ts-expect-error 登录态 App 动态表情接口已从游客端点中移除
    client.douyin.app.dynamicEmojis()
    // @ts-expect-error APK 版本使用字符串
    client.douyin.app.emojiResource({ version_name: 17 })
    // @ts-expect-error cursor 由内部翻页处理
    client.douyin.app.comments({ aweme_id: '1', cursor: 20 })
    // @ts-expect-error 设备身份由 SDK 内部管理
    client.douyin.app.work({ aweme_id: '1', device_id: 'device' })
    // @ts-expect-error 旧 fetcher 形状不在新门面上
    client.douyin.fetcher.appFetchWorkComments({ aweme_id: '1' })
  })
})
