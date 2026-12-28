import { expectTypeOf, it } from 'vitest'

import type {
  AmagiClient,
  DouyinWorkCreateTime,
  DouyinWorkIpAttribution,
  DouyinWorkCityCode,
  DouyinWorkRegionCode,
  DouyinWorkPublicationFields,
  DouyinWorkLocationFields,
  DouyinVideoWorkResponse,
  DouyinMixAwemeResponse,
  DouyinMusicAwemeListResponse,
  DouyinUserVideoListResponse,
  DouyinGuestMusicAwemeListResponse
} from '../../src/index'

type Expect<T extends true> = T
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type IsAny<T> = 0 extends 1 & T ? true : false
type Video = NonNullable<DouyinVideoWorkResponse['aweme_detail']>
type Mix = DouyinMixAwemeResponse['aweme_list'][number]
type MusicList = DouyinMusicAwemeListResponse['aweme_list'][number]
type UserList = DouyinUserVideoListResponse['aweme_list'][number]
type GuestList = DouyinGuestMusicAwemeListResponse['aweme_list'][number]
export type RawPublicationContracts = [
  Expect<Same<DouyinWorkCreateTime, number>>,
  Expect<Same<DouyinWorkIpAttribution, string>>,
  Expect<Same<DouyinWorkCityCode, string>>,
  Expect<Same<DouyinWorkRegionCode, string>>,
  Expect<Same<Video['create_time'], number>>,
  Expect<Same<Video['ip_attribution'], string | undefined>>,
  Expect<Same<Video['city'], string | undefined>>,
  Expect<Same<Video['region'], string>>,
  Expect<Same<Mix['create_time'], number>>,
  Expect<Same<MusicList['ip_attribution'], string | undefined>>,
  Expect<Same<UserList['ip_attribution'], string | undefined>>,
  Expect<Same<GuestList['create_time'], number | undefined>>,
  Expect<IsAny<MusicList['ip_attribution']> extends false ? true : false>,
  Expect<IsAny<UserList['city']> extends false ? true : false>
]
it('游客列表保留可缺省的原始发布时间', () => {
  expectTypeOf<GuestList['create_time']>().toEqualTypeOf<DouyinWorkCreateTime | undefined>()
})
const fields: DouyinWorkPublicationFields = { create_time: 1700000000, ip_attribution: '广东', city: '441900', region: 'CN' }
const location: DouyinWorkLocationFields = fields
// @ts-expect-error 原始时间只声明秒数的number，不是格式化日期字符串
const badTime: DouyinWorkCreateTime = '2026-12-15'
// @ts-expect-error city原始协议代码字符串，不把数字形状无证拓宽
const badCity: DouyinWorkCityCode = 441900
// @ts-expect-error amagi不合成插件的中文发布地字段
const badFields: DouyinWorkPublicationFields = { publish_location: '广东省 · 东莞市' }
declare const client: AmagiClient
const checkGuest = async () => {
  const result = await client.douyin.web.guest.work({ aweme_id: '7716191762217209103' })
  if (result.success && result.data.aweme_detail) {
    const createTime: DouyinWorkCreateTime = result.data.aweme_detail.create_time
    const rawIp: DouyinWorkIpAttribution | undefined = result.data.aweme_detail.ip_attribution
    void [createTime, rawIp]
  }
}
void [fields, location, badTime, badCity, badFields, checkGuest]
