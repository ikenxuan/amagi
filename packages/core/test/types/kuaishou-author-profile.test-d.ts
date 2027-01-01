import amagi, { createBoundKuaishouFetcher, kuaishouFetcher, type KuaishouAuthorProfileFields } from 'amagi/index'
import { expectTypeOf, it } from 'vitest'

it('作者主页三个入口只接受字符串 principalId', () => {
  type Params = { principalId: string }
  expectTypeOf(amagi().kuaishou.authorProfile).parameter(0).toEqualTypeOf<Params>()
  expectTypeOf(kuaishouFetcher.fetchAuthorProfile).parameter(0).toEqualTypeOf<Params>()
  expectTypeOf(createBoundKuaishouFetcher('').fetchAuthorProfile).parameter(0).toEqualTypeOf<Params>()
})

it('官网展示字段可缺省，不把累计获赞假定为必有的数字', () => {
  type Counts = NonNullable<KuaishouAuthorProfileFields['ownerCount']>
  expectTypeOf<Counts['like']>().toEqualTypeOf<number | string | null | undefined>()
  expectTypeOf<KuaishouAuthorProfileFields['userDefineId']>().toEqualTypeOf<string | null | undefined>()
})
