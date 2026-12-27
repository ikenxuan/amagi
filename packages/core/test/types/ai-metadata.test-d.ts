import type {
  DouyinAppCommentsResponse,
  DouyinCommentsResponse,
  DouyinCommentRepliesResponse,
  DouyinVideoWorkResponse
} from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

type Declared<T> = { [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] }
type Comment = Declared<NonNullable<DouyinCommentsResponse['comments']>[number]>
type Image = Declared<NonNullable<Comment['image_list']>[number]>
type Reply = Declared<NonNullable<DouyinCommentRepliesResponse['comments']>[number]>
type AppComment = Declared<NonNullable<DouyinAppCommentsResponse['comments']>[number]>
type Work = Declared<NonNullable<DouyinVideoWorkResponse['aweme_detail']>>

const resource: NonNullable<Image['ai_url']> = { uri: 'fixture', url_list: ['https://example.test/image'], width: 1344, height: 1692 }
const image: Pick<Image, 'is_ai_image' | 'ai_source_type' | 'ai_url'> = { is_ai_image: true, ai_source_type: 0, ai_url: resource }
// @ts-expect-error ai_url 是资源对象，不是字符串URL
const badImage: Pick<Image, 'ai_url'> = { ai_url: 'https://example.test/image' }
void [image, badImage]

describe('已实测AI元数据契约与作品通用声明分离', () => {
  it('评论和App评论标记可选boolean，来源是开放number不是封闭枚举', () => {
    expectTypeOf<Comment['is_ai_image']>().toEqualTypeOf<boolean | null | undefined>()
    expectTypeOf<Reply['is_ai_image']>().toEqualTypeOf<boolean | null | undefined>()
    expectTypeOf<AppComment['is_ai_image']>().toEqualTypeOf<boolean | null | undefined>()
    expectTypeOf<Image['ai_source_type']>().toEqualTypeOf<number | null | undefined>()
    expectTypeOf<NonNullable<Image['ai_url']>['uri']>().toEqualTypeOf<string>()
    expectTypeOf<NonNullable<Image['ai_url']>['url_list']>().toEqualTypeOf<string[]>()
  })
  it('作品risk_infos保留通用提示字段，不声明作者声明等于AI事实', () => {
    expectTypeOf<NonNullable<Work['risk_infos']>['type']>().toEqualTypeOf<number>()
    expectTypeOf<NonNullable<Work['risk_infos']>['content']>().toEqualTypeOf<string>()
    expectTypeOf<NonNullable<Work['risk_infos']>['icon_url']>().toEqualTypeOf<string | null | undefined>()
    expectTypeOf<Work['is_aigc_media']>().toEqualTypeOf<boolean>()
  })
})
