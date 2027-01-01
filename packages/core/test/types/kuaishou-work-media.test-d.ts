import { createClient, type KuaishouVideoWorkResponse } from 'amagi/index'
import { describe, expectTypeOf, it } from 'vitest'

type Work = KuaishouVideoWorkResponse
type Atlas = NonNullable<Work['atlas']>
type ExtAtlas = NonNullable<Work['photo']['ext_params']['atlas']>

const fetcher = createClient().kuaishou

describe('快手 Web 作品公开类型', () => {
  it('作者快手号可缺省，与 userEid 不同', () => {
    expectTypeOf<Work['photo']['kwaiId']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<Work['photo']['userEid']>().toEqualTypeOf<string>()
  })

  it('顶层与 ext_params 的图集不是 any', () => {
    expectTypeOf<Atlas>().not.toBeAny()
    expectTypeOf<ExtAtlas>().not.toBeAny()
    expectTypeOf<NonNullable<Atlas['cdn']>>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<ExtAtlas['cdn']>>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<Atlas['list']>>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<ExtAtlas['list']>>().toEqualTypeOf<string[]>()
    expectTypeOf<NonNullable<Atlas['cdnList']>[number]['cdn']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<NonNullable<ExtAtlas['cdnList']>[number]['cdn']>().toEqualTypeOf<string | undefined>()
  })

  it('两条图集路径的 map 回调有具体上下文类型', () => {
    const paths = (work: Work) => {
      work.atlas?.list?.map((path) => {
        expectTypeOf(path).toEqualTypeOf<string>()
        return path
      })
      work.atlas?.cdn?.map((cdn) => {
        expectTypeOf(cdn).toEqualTypeOf<string>()
        return cdn
      })
      work.atlas?.cdnList?.map((item) => {
        expectTypeOf(item.cdn).toEqualTypeOf<string | undefined>()
        return item.cdn
      })
      work.photo.ext_params.atlas?.list?.map((path) => {
        expectTypeOf(path).toEqualTypeOf<string>()
        return path
      })
      work.photo.ext_params.atlas?.cdn?.map((cdn) => {
        expectTypeOf(cdn).toEqualTypeOf<string>()
        return cdn
      })
      work.photo.ext_params.atlas?.cdnList?.map((item) => {
        expectTypeOf(item.cdn).toEqualTypeOf<string | undefined>()
        return item.cdn
      })
    }
    expectTypeOf(paths).parameter(0).toEqualTypeOf<Work>()
  })

  it('实际 SDK 调用返回同一公开类型，单图仍走 coverUrls', () => {
    const calls = async () => {
      const result = await fetcher.work({ photoId: 'fixture-photo' })
      if (result.success) {
        expectTypeOf(result.data).toEqualTypeOf<Work>()
        expectTypeOf(result.data.atlas?.list?.map((path) => path)).toEqualTypeOf<string[] | undefined>()
        expectTypeOf(result.data.photo.ext_params.atlas?.cdn?.map((cdn) => cdn)).toEqualTypeOf<string[] | undefined>()
        expectTypeOf(result.data.photo.coverUrls[0].url).toEqualTypeOf<string>()
      }
    }
    expectTypeOf(calls).returns.toEqualTypeOf<Promise<void>>()
  })
})
