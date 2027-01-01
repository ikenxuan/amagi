import { createClient } from 'amagi/client/createClient'
import type { DouyinWebAppWorkData } from 'amagi/index'
import { describe, expectTypeOf, it } from 'vitest'

const client = createClient()
describe('显式历史日常合同公开类型', () => {
  it('账号可选profile而游客只允许default，原响应联合不变', () => {
    type AccountParams = Parameters<typeof client.douyin.app.webCookieWork>[0]
    type GuestParams = Parameters<typeof client.douyin.web.guest.webCookieWork>[0]
    expectTypeOf<AccountParams['detail_profile']>().toEqualTypeOf<'default' | 'story38' | undefined>()
    expectTypeOf<GuestParams['detail_profile']>().toEqualTypeOf<'default' | undefined>()
    const call = () => client.douyin.app.webCookieWork({ aweme_id: '1234567890123456707', detail_source: 'app', detail_profile: 'story38' })
    expectTypeOf<Awaited<ReturnType<typeof call>>['data']>().toEqualTypeOf<DouyinWebAppWorkData | undefined>()
    void (() => {
      // @ts-expect-error 任意版本值不能当profile
      client.douyin.app.webCookieWork({ aweme_id: '1', detail_profile: '38.7.0' })
      // @ts-expect-error 游客不接受登录WebCK的历史合同
      client.douyin.web.guest.webCookieWork({ aweme_id: '1', detail_profile: 'story38' })
    })
  })
})
