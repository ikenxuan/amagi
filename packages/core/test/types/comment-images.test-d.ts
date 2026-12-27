import type * as Response from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

type AppReply = Response.DouyinAppCommentRepliesResponseSuccess['comments'][number]
type WebReply = Response.DouyinCommentRepliesResponseSuccess['comments'][number]
type EmbeddedReply = NonNullable<Response.DouyinCommentsResponseSuccess['comments'][number]['reply_comment']>[number]
type AppImage = NonNullable<AppReply['image_list']>[number]
type WebImage = NonNullable<WebReply['image_list']>[number]
type EmbeddedImage = NonNullable<EmbeddedReply['image_list']>[number]
type IsAny<T> = 0 extends 1 & T ? true : false

const resource = { height: 100, width: 100, uri: 'image-1', url_list: ['https://example.invalid/image-1'] }
const image = { origin_url: resource, crop_url: resource, medium_url: resource, download_url: resource }

// 普通Web二级可有thumb_url；移动/App的download_url和thumb_url都可缺省。
const twoImages = { text: '', image_list: [image, image] } satisfies Pick<AppReply, 'text' | 'image_list'>
const noImages = { image_list: null } satisfies Pick<AppReply, 'image_list'>
const emptyImages = { image_list: [] } satisfies Pick<AppReply, 'image_list'>
const oneImage = { image_list: [image] } satisfies Pick<WebReply, 'image_list'>
const embeddedImages = { image_list: [image, image] } satisfies Pick<EmbeddedReply, 'image_list'>
const imageWithoutDownload = { origin_url: resource, crop_url: resource, medium_url: resource }
const webThumbImage = { ...imageWithoutDownload, thumb_url: resource }
const appMissingDownload = { image_list: [imageWithoutDownload] } satisfies Pick<AppReply, 'image_list'>
const webMissingDownload = { image_list: [webThumbImage] } satisfies Pick<WebReply, 'image_list'>
const embeddedMissingDownload = { image_list: [imageWithoutDownload] } satisfies Pick<EmbeddedReply, 'image_list'>
void [twoImages, noImages, emptyImages, oneImage, embeddedImages, appMissingDownload, webMissingDownload, embeddedMissingDownload]

describe('二级评论图片是可空数组，而不是 null 或第一张', () => {
  it('App / Web / 一级列表内嵌回复均有具体图片类型', () => {
    expectTypeOf<[AppReply['image_list']]>().toEqualTypeOf<[AppImage[] | null]>()
    // V0/V1 各自保存数组元素结构；联合数组可赋给联合元素数组，不强行合并变体。
    expectTypeOf<WebReply['image_list']>().toMatchTypeOf<WebImage[] | null>()
    expectTypeOf<EmbeddedReply['image_list']>().toMatchTypeOf<EmbeddedImage[] | null>()
    expectTypeOf<IsAny<AppImage>>().toEqualTypeOf<false>()
    expectTypeOf<IsAny<WebImage>>().toEqualTypeOf<false>()
    expectTypeOf<IsAny<EmbeddedImage>>().toEqualTypeOf<false>()
  })

  it('保留图片标识、候选地址、尺寸，缩略图可缺省', () => {
    expectTypeOf<AppImage['origin_url']['uri']>().toEqualTypeOf<string>()
    expectTypeOf<AppImage['origin_url']['url_list']>().toEqualTypeOf<string[]>()
    expectTypeOf<AppImage['origin_url']['height']>().toEqualTypeOf<number>()
    expectTypeOf<AppImage['origin_url']['width']>().toEqualTypeOf<number>()
    expectTypeOf<IsAny<AppImage['thumb_url']>>().toEqualTypeOf<false>()
    expectTypeOf<AppImage['thumb_url']>().toEqualTypeOf<AppImage['origin_url'] | undefined>()
    expectTypeOf<AppImage['download_url']>().toEqualTypeOf<AppImage['origin_url'] | undefined>()
    expectTypeOf<WebImage['download_url']>().toEqualTypeOf<WebImage['origin_url'] | undefined>()
    expectTypeOf<EmbeddedImage['download_url']>().toEqualTypeOf<EmbeddedImage['origin_url'] | undefined>()
  })

  it('原有评论身份、父楼关联和成功错误别名不改变', () => {
    expectTypeOf<AppReply['cid']>().toEqualTypeOf<string>()
    expectTypeOf<AppReply['reply_id']>().toEqualTypeOf<string>()
    expectTypeOf<AppReply['text']>().toEqualTypeOf<string>()
    expectTypeOf<Response.DouyinAppCommentRepliesResponse>().toEqualTypeOf<Response.DouyinAppCommentRepliesResponseSuccess>()
    expectTypeOf<Response.DouyinAppCommentRepliesResponseError>().toEqualTypeOf<never>()
  })
})
