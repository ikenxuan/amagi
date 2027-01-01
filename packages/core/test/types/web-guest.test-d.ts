import { createClient } from 'amagi/client/createClient'
import type { DouyinWebAppWorkData } from 'amagi/index'
import { resolveDouyinMusic } from 'amagi/platforms/douyin/resolve-music'
import type { DouyinGuestWebApi } from 'amagi/platforms/douyin/web-guest'
import type {
  DouyinMusicInfoResponse,
  DouyinMusicAwemeListResponse,
  DouyinMixAwemeResponse,
  DouyinCommentsResponse,
  DouyinCommentRepliesResponse,
  DouyinParseWorkResponse,
  DouyinAppParseWorkResponse
} from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

const guest = createClient().douyin.web.guest

describe('独立游客命名空间有界公开类型', () => {
  it('默认数据类型继续由当前registry推导，不是unknown或any', () => {
    expectTypeOf(guest).toEqualTypeOf<DouyinGuestWebApi>()
    const calls = () => ({
      work: guest.work({ aweme_id: '1' }),
      mobileWork: guest.work({ aweme_id: '1', request_mode: 'web-mobile', preserve_identity: true }),
      music: guest.music({ music_id: '1' }),
      musicWorks: guest.musicWorks({ music_id: '1' }),
      mixWorks: guest.mixWorks({ mix_id: '1' }),
      comments: guest.comments({ aweme_id: '1' }),
      webAppComments: guest.comments({ aweme_id: '1', request_mode: 'web-app' }),
      webAppReplies: guest.commentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'web-app' }),
      webAppWork: guest.webCookieWork({ aweme_id: '1' })
    })
    type Calls = ReturnType<typeof calls>
    expectTypeOf<Awaited<Calls['work']>['data']>().toEqualTypeOf<DouyinParseWorkResponse | undefined>()
    expectTypeOf<Awaited<Calls['mobileWork']>['data']>().toEqualTypeOf<DouyinParseWorkResponse | undefined>()
    expectTypeOf<Parameters<typeof guest.work>[0]['request_mode']>().toEqualTypeOf<'web' | 'web-mobile' | undefined>()
    expectTypeOf<Awaited<Calls['music']>['data']>().toEqualTypeOf<DouyinMusicInfoResponse | undefined>()
    expectTypeOf<Awaited<Calls['musicWorks']>['data']>().toEqualTypeOf<DouyinMusicAwemeListResponse | undefined>()
    expectTypeOf<Awaited<Calls['mixWorks']>['data']>().toEqualTypeOf<DouyinMixAwemeResponse | undefined>()
    expectTypeOf<Awaited<Calls['comments']>['data']>().toEqualTypeOf<DouyinCommentsResponse | undefined>()
    expectTypeOf<Awaited<Calls['webAppComments']>['data']>().toEqualTypeOf<DouyinCommentsResponse | undefined>()
    expectTypeOf<Awaited<Calls['webAppReplies']>['data']>().toEqualTypeOf<DouyinCommentRepliesResponse | undefined>()
    expectTypeOf<Awaited<Calls['webAppWork']>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()

    expectTypeOf<DouyinWebAppWorkData>().toEqualTypeOf<DouyinParseWorkResponse | DouyinAppParseWorkResponse>()
    expectTypeOf<DouyinWebAppWorkData>().not.toBeAny()
    type AppDetail = NonNullable<DouyinAppParseWorkResponse['aweme_detail']>
    type AppImage = NonNullable<AppDetail['images']>[number]
    expectTypeOf<AppDetail['music']['id']>().toEqualTypeOf<string>()
    expectTypeOf<NonNullable<AppDetail['music']['play_url']>['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<AppDetail['video']['play_addr']['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<AppDetail['video']['animated_cover']>['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<AppDetail['video']['dynamic_cover']>['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<AppImage['video']>['play_addr']['url_list']>().toEqualTypeOf<string[]>()

    type AppReply = NonNullable<NonNullable<Awaited<Calls['webAppReplies']>['data']>['comments']>[number]
    type ReplyImage = NonNullable<AppReply['image_list']>[number]
    expectTypeOf<ReplyImage['origin_url']['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<ReplyImage['is_ai_image']>().toEqualTypeOf<boolean | null | undefined>()
    expectTypeOf<ReplyImage['ai_source_type']>().toEqualTypeOf<number | null | undefined>()
    expectTypeOf<NonNullable<ReplyImage['ai_url']>['url_list']>().toEqualTypeOf<string[]>()
  })
  it('Web-App详情来源只接受web或app，返回两种原始响应的精确联合', () => {
    type Params = Parameters<typeof guest.webCookieWork>[0]
    expectTypeOf<Params['detail_source']>().toEqualTypeOf<'web' | 'app' | undefined>()
    const calls = () => ({
      defaultSource: guest.webCookieWork({ aweme_id: '1' }),
      web: guest.webCookieWork({ aweme_id: '1', detail_source: 'web' }),
      app: guest.webCookieWork({ aweme_id: '1', detail_source: 'app' })
    })
    type Calls = ReturnType<typeof calls>
    expectTypeOf<Awaited<Calls['defaultSource']>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
    expectTypeOf<Awaited<Calls['web']>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
    expectTypeOf<Awaited<Calls['app']>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
    void (() => {
      // @ts-expect-error 来源不是任意字符串，也不是request_mode
      guest.webCookieWork({ aweme_id: '1', detail_source: 'web-app' })
      // @ts-expect-error 来源只能是web或app，不接受数字
      guest.webCookieWork({ aweme_id: '1', detail_source: 1 })
    })
  })
  it('公共参数和transport继续使用最新类型', () => {
    void (() => {
      guest.work({ aweme_id: '1' })
      guest.music({ music_id: '1' })
      guest.mixWorks({ mix_id: '1', number: 1 })
      resolveDouyinMusic(guest, '1')
      // @ts-expect-error 音乐解析器也遵守游客通道的模式限制
      resolveDouyinMusic(guest, '1', { request_mode: 'web-mobile' })
      // @ts-expect-error 游客通道固定使用 web 参数
      guest.music({ music_id: '1', request_mode: 'web-mobile' })
      // @ts-expect-error 主评论保持Web-App来源，不随作品切换移动模式
      guest.comments({ aweme_id: '1', request_mode: 'web-mobile' })
      // @ts-expect-error 回复同样不能被作品移动模式污染
      guest.commentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'web-mobile' })
      // @ts-expect-error 作品移动详情不是App详情模式
      guest.work({ aweme_id: '1', request_mode: 'web-app' })
      // @ts-expect-error 游客通道不能关闭身份保持
      guest.musicWorks({ music_id: '1', preserve_identity: false })
      // @ts-expect-error 必须提供作品 ID
      guest.work({})
      // @ts-expect-error 不是旧大客户端 parseWork 别名
      guest.parseWork({ aweme_id: '1' })
      // @ts-expect-error 私有分页 cursor 不暴露
      guest.comments({ aweme_id: '1', cursor: 1 })
    })
  })
})
