import {
  extractDouyinWorkId,
  matchDouyinShareCommands,
  parseDouyinArticleContent,
  parseDouyinYydsCommand,
  resolveDouyinShareInput,
  resolveDouyinWork,
  tools,
  type DouyinWorkSource,
  type DouyinResolvedWork,
  type DouyinWorkRawResponse,
  type DouyinWorkResolution,
  type DouyinWorkResolutionStep,
  type DouyinWorkResolverOptions,
  type DouyinWorkResolverClient,
  type DouyinArticleContentResult,
  type DouyinShareCarrierParams,
  type DouyinShareInputOptions,
  type DouyinShareInputResult
} from 'amagi/index'
import type * as Utils from 'amagi/platforms/douyin/utils'
import { describe, expectTypeOf, it } from 'vitest'

type IsAny<T> = 0 extends 1 & T ? true : false

describe('分享 helper 及四类型可由正式包根引用', () => {
  it('utils 与包根是相同的具体公开类型', () => {
    expectTypeOf<DouyinShareInputResult>().toEqualTypeOf<Utils.DouyinShareInputResult>()
    expectTypeOf<DouyinShareCarrierParams>().toEqualTypeOf<Utils.DouyinShareCarrierParams>()
    expectTypeOf<DouyinShareInputOptions>().toEqualTypeOf<Utils.DouyinShareInputOptions>()
    expectTypeOf<DouyinArticleContentResult>().toEqualTypeOf<Utils.DouyinArticleContentResult>()
    expectTypeOf<IsAny<DouyinShareInputResult>>().toEqualTypeOf<false>()
    expectTypeOf<Awaited<ReturnType<typeof resolveDouyinShareInput>>>().toEqualTypeOf<DouyinShareInputResult | null>()
    expectTypeOf<ReturnType<typeof parseDouyinArticleContent>>().toEqualTypeOf<DouyinArticleContentResult | null>()
    expectTypeOf<DouyinShareCarrierParams['carrier_type']>().toEqualTypeOf<3 | 4 | 5 | 6>()
  })

  it('游客resolver七类型与函数也通过utils集中导出', () => {
    expectTypeOf<DouyinWorkSource>().toEqualTypeOf<Utils.DouyinWorkSource>()
    expectTypeOf<DouyinResolvedWork>().toEqualTypeOf<Utils.DouyinResolvedWork>()
    expectTypeOf<DouyinWorkRawResponse>().toEqualTypeOf<Utils.DouyinWorkRawResponse>()
    expectTypeOf<DouyinWorkResolution>().toEqualTypeOf<Utils.DouyinWorkResolution>()
    expectTypeOf<DouyinWorkResolutionStep>().toEqualTypeOf<Utils.DouyinWorkResolutionStep>()
    expectTypeOf<DouyinWorkResolverOptions>().toEqualTypeOf<Utils.DouyinWorkResolverOptions>()
    expectTypeOf<DouyinWorkResolverClient>().toEqualTypeOf<Utils.DouyinWorkResolverClient>()
    expectTypeOf(tools.douyin.resolveWork).toEqualTypeOf<typeof resolveDouyinWork>()
  })

  it('tools 的五个别名保持函数合同', () => {
    expectTypeOf(tools.douyin.extractWorkId).toEqualTypeOf<typeof extractDouyinWorkId>()
    expectTypeOf(tools.douyin.matchShareCommands).toEqualTypeOf<typeof matchDouyinShareCommands>()
    expectTypeOf(tools.douyin.parseYydsCommand).toEqualTypeOf<typeof parseDouyinYydsCommand>()
    expectTypeOf(tools.douyin.resolveShareInput).toEqualTypeOf<typeof resolveDouyinShareInput>()
    expectTypeOf(tools.douyin.parseArticleContent).toEqualTypeOf<typeof parseDouyinArticleContent>()
    expectTypeOf<DouyinShareInputOptions['resolveRedirect']>().toEqualTypeOf<((url: string) => Promise<string | null>) | undefined>()
  })
})
