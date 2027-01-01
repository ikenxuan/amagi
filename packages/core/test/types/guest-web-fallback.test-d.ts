import { createClient } from 'amagi/client/createClient'
import type { AmagiResult, DouyinGuestSource, DouyinGuestWebApi, DouyinGuestWebResult, DouyinWebAppWorkData } from 'amagi/index'
import type { DouyinCommentsResponse } from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

const guest = createClient().douyin.web.guest

describe('游客一次回退公开类型', () => {
  it('精确data泛型、success判别联合和可选来源metadata', () => {
    const calls = () => ({
      work: guest.webCookieWork({ aweme_id: '1', fallback_to_web: true }),
      comments: guest.comments({ aweme_id: '1', request_mode: 'web-app', fallback_to_web: true }),
      replies: guest.commentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'web-app', fallback_to_web: true }),
      generic: guest.webCookieWork<{ fixture: string }>({ aweme_id: '1', fallback_to_web: true })
    })
    type Calls = ReturnType<typeof calls>
    expectTypeOf<Awaited<Calls['work']>>().toEqualTypeOf<DouyinGuestWebResult<DouyinWebAppWorkData>>()
    expectTypeOf<Awaited<Calls['comments']>>().toEqualTypeOf<DouyinGuestWebResult<DouyinCommentsResponse>>()
    expectTypeOf<Awaited<Calls['work']>['meta']['douyinGuest']>().toEqualTypeOf<DouyinGuestSource | undefined>()
    expectTypeOf<Awaited<Calls['generic']>['data']>().toEqualTypeOf<{ fixture: string } | undefined>()
    expectTypeOf<DouyinGuestWebResult<DouyinWebAppWorkData>>().toExtend<AmagiResult<DouyinWebAppWorkData>>()
    expectTypeOf(guest).toEqualTypeOf<DouyinGuestWebApi>()
    expectTypeOf<Parameters<typeof guest.webCookieWork>[0]['fallback_to_web']>().toEqualTypeOf<boolean | undefined>()
    void ((result: Awaited<Calls['generic']>) => {
      if (result.success) {
        expectTypeOf(result.data).toEqualTypeOf<{ fixture: string }>()
        expectTypeOf(result.error).toEqualTypeOf<undefined>()
      } else {
        expectTypeOf(result.data).toEqualTypeOf<undefined>()
        expectTypeOf(result.error.code).not.toBeAny()
      }
    })
  })
  it('flag只在三个游客方法可见，账号端点无flag', () => {
    void (() => {
      // @ts-expect-error 控制参数不接受字符串
      guest.webCookieWork({ aweme_id: '1', fallback_to_web: 'true' })
      // @ts-expect-error 普通Web work不得授权App回退
      guest.work({ aweme_id: '1', fallback_to_web: true })
      // @ts-expect-error 非授权端点不得接收flag
      guest.music({ music_id: '1', fallback_to_web: true })
      // @ts-expect-error 控制参数不污染账号端点schema
      createClient().douyin.web.comments({ aweme_id: '1', request_mode: 'web-app', fallback_to_web: true })
      // @ts-expect-error 游客仍禁止story38
      guest.webCookieWork({ aweme_id: '1', detail_profile: 'story38', fallback_to_web: true })
    })
  })
})
