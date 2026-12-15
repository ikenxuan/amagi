import { createClient } from 'amagi/client/createClient'
import type {
  AmagiClient,
  BilibiliApi,
  BilibiliAuth,
  DouyinAppApi,
  DouyinWebApi,
  DouyinWebAuth,
  KuaishouApi,
  KuaishouAuth,
  XiaohongshuApi,
  XiaohongshuAuth
} from 'amagi/index'
import { describe, expectTypeOf, it } from 'vitest'

describe('client facade types follow the factory implementation', () => {
  it('derives exported client and platform types from createClient', () => {
    type Client = ReturnType<typeof createClient>

    expectTypeOf<AmagiClient>().toEqualTypeOf<Client>()
    expectTypeOf<DouyinWebApi>().toEqualTypeOf<Client['douyin']['web']>()
    expectTypeOf<DouyinAppApi>().toEqualTypeOf<Client['douyin']['app']>()
    expectTypeOf<BilibiliApi>().toEqualTypeOf<Client['bilibili']>()
    expectTypeOf<KuaishouApi>().toEqualTypeOf<Client['kuaishou']>()
    expectTypeOf<XiaohongshuApi>().toEqualTypeOf<Client['xiaohongshu']>()
    expectTypeOf<DouyinWebAuth>().toEqualTypeOf<Client['douyin']['web']['auth']>()
    expectTypeOf<BilibiliAuth>().toEqualTypeOf<Client['bilibili']['auth']>()
    expectTypeOf<KuaishouAuth>().toEqualTypeOf<Client['kuaishou']['auth']>()
    expectTypeOf<XiaohongshuAuth>().toEqualTypeOf<Client['xiaohongshu']['auth']>()
  })

  it('keeps mapped endpoint methods callable with their inferred signatures', () => {
    const client = createClient()

    expectTypeOf(client.douyin.web.work).toBeCallableWith({ aweme_id: '1' })
    expectTypeOf(client.douyin.app.shareSettings).toBeCallableWith()
    expectTypeOf(client.bilibili.comments).toBeCallableWith({ oid: '1', type: 1 })
    expectTypeOf(client.kuaishou.work).toBeCallableWith({ photoId: '1' })
    expectTypeOf(client.xiaohongshu.note).toBeCallableWith({ note_id: '1', xsec_token: 'token' })
  })
})
