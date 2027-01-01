import { createClient } from 'amagi/client/createClient'
import { resolveDouyinShareInput } from 'amagi/platforms/douyin/share-input'
import type { DouyinShareCarrierParams, DouyinShareInputOptions } from 'amagi/platforms/douyin/share-input'
import type { DouyinAppShareCarrierParseResponse } from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

const client = createClient()
describe('匿名载体aid仅接受普通抖音或极速版且默认调用兼容', () => {
  it('SDK与公开分享工具的aid可省略但不降为任意string或number', () => {
    type Params = Parameters<typeof client.douyin.app.shareCarrierParse>[0]
    expectTypeOf<Params['aid']>().toEqualTypeOf<'1128' | '2329' | undefined>()
    expectTypeOf<DouyinShareCarrierParams['aid']>().toEqualTypeOf<'1128' | '2329' | undefined>()
    expectTypeOf<DouyinShareInputOptions['aid']>().toEqualTypeOf<'1128' | '2329' | undefined>()
    const defaults = client.douyin.app.shareCarrierParse({ code_info: 'code' })
    const lite = client.douyin.app.shareCarrierParse({ code_info: 'code', aid: '2329' })
    expectTypeOf<Awaited<typeof defaults>['data']>().toEqualTypeOf<DouyinAppShareCarrierParseResponse | undefined>()
    expectTypeOf<Awaited<typeof lite>['data']>().toEqualTypeOf<DouyinAppShareCarrierParseResponse | undefined>()
    void (() => {
      client.douyin.app.shareCarrierParse({ code_info: 'code', aid: '1128' })
      resolveDouyinShareInput('code', { aid: '2329' })
      // @ts-expect-error aid不是任意浏览器或平台编号
      client.douyin.app.shareCarrierParse({ code_info: 'code', aid: '6383' })
      // @ts-expect-error aid必须为精确字符串
      client.douyin.app.shareCarrierParse({ code_info: 'code', aid: 2329 })
      // @ts-expect-error 未知应用不能进入高层工具
      resolveDouyinShareInput('code', { aid: 'other' })
    })
  })
})
