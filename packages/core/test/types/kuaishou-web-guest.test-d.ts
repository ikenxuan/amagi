import amagi, { createBoundKuaishouFetcher, kuaishouFetcher, type KuaishouWebWorkOptions } from 'amagi/index'
import type { KuaishouVideoWorkResponse } from 'amagi/types/generated'
import { describe, expectTypeOf, it } from 'vitest'

describe('快手 Web 游客公开声明', () => {
  it('公开选项保持字符串ID及可选布尔开关，SDK和Fetcher共享', () => {
    const options: KuaishouWebWorkOptions = {
      photoId: '1234567890123456789',
      shareUrl: 'https://v.kuaishou.com/fixture',
      guestFallback: true
    }
    expectTypeOf(options.photoId).toEqualTypeOf<string>()
    expectTypeOf(options.shareUrl).toEqualTypeOf<string | undefined>()
    expectTypeOf(options.guestFallback).toEqualTypeOf<boolean | undefined>()
    // Type-only acceptance/rejection examples must never make a real request.
    // oxlint-disable-next-line no-constant-condition
    if (false) {
      amagi().kuaishou.work(options)
      kuaishouFetcher.fetchVideoWork(options, '')
      createBoundKuaishouFetcher('').fetchVideoWork(options)
      // @ts-expect-error 大整数ID不得由number传入
      amagi().kuaishou.work({ photoId: Number('1234567890123456789') })
      // @ts-expect-error SDK布尔开关不可为HTTP字符串
      amagi().kuaishou.work({ photoId: '1', guestFallback: 'false' })
      // @ts-expect-error shareUrl仅为字符串
      kuaishouFetcher.fetchVideoWork({ photoId: '1', shareUrl: ['https://v.kuaishou.com/fixture'] })
      // @ts-expect-error 不接受随意传入原生身份
      amagi().kuaishou.work({ photoId: '1', deviceId: 'unused' })
    }
  })

  it('增强与默认调用均保留 H5 响应类型', () => {
    const defaultCall = () => amagi().kuaishou.work({ photoId: '1' })
    type Result = Awaited<ReturnType<typeof defaultCall>>
    type Success = Extract<Result, { success: true }>
    expectTypeOf<Success['data']>().toEqualTypeOf<KuaishouVideoWorkResponse>()
    const enhancedCall = () => amagi().kuaishou.work({ photoId: '1', guestFallback: true })
    expectTypeOf(enhancedCall).returns.toEqualTypeOf<ReturnType<typeof defaultCall>>()
  })
})
