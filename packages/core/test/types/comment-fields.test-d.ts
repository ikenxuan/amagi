import type * as Response from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

type MobileParents = Extract<Response.DouyinCommentsResponseSuccess, { need_fix_total: boolean }>
type LegacyParents = Exclude<Response.DouyinCommentsResponseSuccess, MobileParents>
type MobileReplies = Extract<Response.DouyinCommentRepliesResponseSuccess, { comments: { comment_token: string }[] }>
type LegacyReplies = Exclude<Response.DouyinCommentRepliesResponseSuccess, MobileReplies>
type ParentV0 = LegacyParents['comments'][number]
type ParentV1 = MobileParents['comments'][number]
type ReplyV0 = LegacyReplies['comments'][number]
type ReplyV1 = MobileReplies['comments'][number]
// 去掉生成类型的索引签名，只检查显式声明的字段。
type Declared<T> = { [K in keyof T as string extends K ? never : number extends K ? never : K]: T[K] }

const resource = { uri: 'image', url_list: [], width: 100, height: 100 }
const image = { origin_url: resource, crop_url: resource, medium_url: resource, download_url: resource }
const legacyImage = { ...image, thumb_url: resource } satisfies NonNullable<ParentV0['image_list']>[number]
const mobileImage = image satisfies NonNullable<ParentV1['image_list']>[number]
void [legacyImage, mobileImage]

describe('Web 评论独立变体保持各自字段契约', () => {
  it('V0 不补移动字段，V1 的 token 与元数据保持必填', () => {
    expectTypeOf<Extract<keyof Declared<ParentV0>, 'comment_token'>>().toEqualTypeOf<never>()
    expectTypeOf<Extract<keyof Declared<ReplyV0>, 'comment_token'>>().toEqualTypeOf<never>()
    expectTypeOf<Extract<keyof Declared<LegacyParents>, 'need_fix_total' | 'comment_common_data'>>().toEqualTypeOf<never>()
    expectTypeOf<ParentV1['comment_token']>().toEqualTypeOf<string>()
    expectTypeOf<ReplyV1['comment_token']>().toEqualTypeOf<string>()
    expectTypeOf<MobileParents['need_fix_total']>().toEqualTypeOf<boolean>()
    expectTypeOf<MobileParents['comment_common_data']>().toEqualTypeOf<string>()
    expectTypeOf<ParentV1['user']['verification_type']>().toEqualTypeOf<number>()
    expectTypeOf<ParentV1['user']['follow_area']>().toEqualTypeOf<null>()
    // 默认 Web 的新样本也有 follow_area，不能再用它区分两种响应。
    expectTypeOf<ReplyV0['user']['follow_area']>().toEqualTypeOf<null>()
  })

  it('封面、地理围栏与权限不跨变体放宽', () => {
    expectTypeOf<ParentV0['user']['cover_url']>().toEqualTypeOf<null>()
    expectTypeOf<ParentV0['user']['geofencing']>().toEqualTypeOf<null>()
    expectTypeOf<ParentV0['stick_position']>().toEqualTypeOf<number>()
    expectTypeOf<NonNullable<ParentV0['sticker']>['id']>().toEqualTypeOf<string | number>()
    expectTypeOf<ParentV1['user']['cover_url'][number]['uri']>().toEqualTypeOf<string>()
    expectTypeOf<ParentV1['user']['geofencing']>().toEqualTypeOf<unknown[]>()
    expectTypeOf<NonNullable<ParentV1['sticker']>['id']>().toEqualTypeOf<string | number>()
    expectTypeOf<ParentV0['user']['aweme_control']['can_comment']>().toEqualTypeOf<boolean>()
    expectTypeOf<ReplyV0['user']['follow_status']>().toEqualTypeOf<number>()
    expectTypeOf<ReplyV0['user']['follower_status']>().toEqualTypeOf<number>()
    expectTypeOf<Extract<keyof Declared<ReplyV1['user']>, 'aweme_control' | 'follow_status' | 'follower_status'>>().toEqualTypeOf<never>()
  })

  it('公开响应保留联合，下游可按必填字段提取变体', () => {
    type TokenParents = Extract<Response.DouyinCommentsResponseSuccess, { comments: { comment_token: string }[] }>
    type TokenReplies = Extract<Response.DouyinCommentRepliesResponseSuccess, { comments: { comment_token: string }[] }>
    expectTypeOf<TokenParents>().toEqualTypeOf<MobileParents>()
    expectTypeOf<TokenReplies>().toEqualTypeOf<MobileReplies>()
    expectTypeOf<LegacyParents['comments'][number]['stick_position']>().toEqualTypeOf<number>()
    expectTypeOf<LegacyReplies['comments'][number]['user']['aweme_control']['can_comment']>().toEqualTypeOf<boolean>()
  })
})
