import { createClient } from 'amagi/client/createClient'
import type * as Response from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

type Work = Response.DouyinParseWorkResponseSuccess['aweme_detail']
type Image = NonNullable<NonNullable<Work>['images']>[number]
type Sticker = NonNullable<Image['interaction_stickers']>[number]
type IsAny<T> = 0 extends 1 & T ? true : false

describe('作品本身发布属地与图片级贴字为具体公开字段', () => {
  it('不以作者同名字段代替作品属地', () => {
    expectTypeOf<NonNullable<Work>['ip_attribution']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<NonNullable<Work>['city']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<IsAny<NonNullable<Work>['city']>>().toEqualTypeOf<false>()
    expectTypeOf<NonNullable<Work>['is_story']>().toEqualTypeOf<number>()
    expectTypeOf<NonNullable<Work>['is_25_story']>().toEqualTypeOf<number>()
  })
  it('Web 图片级贴字不是null或any，保留原始track字符串', () => {
    expectTypeOf<IsAny<Sticker>>().toEqualTypeOf<false>()
    expectTypeOf<NonNullable<Sticker['tag_interaction']>['title']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<Sticker['track_info']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<Sticker['image_index']>().toEqualTypeOf<number | undefined>()
  })
  it('图片日常可返回具体图片，默认调用不变而五方法可选移动形态', () => {
    type StoryImage = NonNullable<Response.DouyinVideoWorkResponseSuccess['aweme_detail']['images']>[number]
    expectTypeOf<StoryImage['uri']>().toEqualTypeOf<string>()
    expectTypeOf<StoryImage['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<IsAny<StoryImage>>().toEqualTypeOf<false>()
    const web = createClient().douyin.web
    web.work({ aweme_id: '1', request_mode: 'web-mobile' })
    web.videoWork({ aweme_id: '1', request_mode: 'web' })
    web.imageAlbumWork({ aweme_id: '1', request_mode: 'web-mobile' })
    web.slidesWork({ aweme_id: '1', request_mode: 'web-mobile' })
    web.textWork({ aweme_id: '1', request_mode: 'web-mobile' })
    createClient().douyin.app.webCookieWork({ aweme_id: '1' })
    // @ts-expect-error web-mobile 仅属于 Web 端请求选项，不传给 App 端
    createClient().douyin.app.webCookieWork({ aweme_id: '1', request_mode: 'web-mobile' })
    // @ts-expect-error 请求组合不是任意字符串
    web.work({ aweme_id: '1', request_mode: 'app' })
    // @ts-expect-error Web 移动请求已使用明确的 web-mobile 名称
    web.work({ aweme_id: '1', request_mode: 'mobile-app' })
  })
})

import { resolveDouyinWork, tools, type DouyinSlidesInfoData, type DouyinWebAppWorkData, type DouyinWorkResolution } from 'amagi/index'
it('新增公开接口与游客工具不是any，也不接受数字ID', () => {
  const client = createClient()
  const slides = client.douyin.web.slidesInfo({ aweme_id: '1' })
  expectTypeOf<Awaited<typeof slides>['data']>().toEqualTypeOf<DouyinSlidesInfoData | undefined>()
  type WebAppParams = Parameters<typeof client.douyin.app.webCookieWork>[0]
  expectTypeOf<WebAppParams['detail_source']>().toEqualTypeOf<'web' | 'app' | undefined>()
  const app = client.douyin.app.webCookieWork({ aweme_id: '1' })
  const webSource = client.douyin.app.webCookieWork({ aweme_id: '1', detail_source: 'web' })
  const appSource = client.douyin.app.webCookieWork({ aweme_id: '1', detail_source: 'app' })
  expectTypeOf<Awaited<typeof app>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
  expectTypeOf<Awaited<typeof webSource>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
  expectTypeOf<Awaited<typeof appSource>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
  // @ts-expect-error 详情来源不是任意字符串，也不是request_mode
  client.douyin.app.webCookieWork({ aweme_id: '1', detail_source: 'web-mobile' })
  // @ts-expect-error 详情来源只接受web或app，不接受布尔值
  client.douyin.app.webCookieWork({ aweme_id: '1', detail_source: false })
  expectTypeOf<Awaited<ReturnType<typeof resolveDouyinWork>>>().toEqualTypeOf<DouyinWorkResolution>()
  expectTypeOf(tools.douyin.resolveWork).toEqualTypeOf<typeof resolveDouyinWork>()
  // @ts-expect-error 作品数字不可保持19位ID精度，API规定字符串
  client.douyin.web.slidesInfo({ aweme_id: 1 })
})
