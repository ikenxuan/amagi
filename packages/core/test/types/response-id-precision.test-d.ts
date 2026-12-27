/**
 * **已知缺口**：部分端点的安全 JSON 解析与生成类型之间仍有精度差。
 *
 * `transport/safeJson.ts` 会把超出 JavaScript 安全整数范围的裸整数字面量转成**字符串**
 * 返回 —— 19 位的 `aweme_id` / `author_user_id` / `comment_gid` / `music.id` /
 * `stream_id` 都在这一类里。`videoWork` 的默认 Web 样本已重新录制，
 * `comment_gid` 在两种请求模式下都是 string，`author_user_id` 仍有 number 与 string；
 * 其它未重录的端点仍可能只写 `number`。
 *
 * 此前由一份手写的精度投影（`protocols/douyin-safe-integers.ts`）把字段放宽成
 * `number | string` 补上，那份投影已随 `protocols/` 整体下线。本次音乐类型已通过限定
 * 后置幂等规则补上 `number | string`，不伪造 corpus 样本；其余未覆盖端点仍保留缺口。
 *
 * 出口：重录覆盖超范围取值的样本后，按实际响应更新各端点的断言。运行时那一侧由
 * `test/transport/safeJson.test.ts` 覆盖。
 */
import type { AmagiResult } from 'amagi/contracts/result'
import type {
  DouyinLiveRoomInfoResponse,
  DouyinMusicInfoResponse,
  DouyinParseWorkResponseError,
  DouyinUserVideoListResponse,
  DouyinVideoWorkResponse
} from 'amagi/index'
import { createClient, douyinFetcher } from 'amagi/index'
import { describe, expectTypeOf, it } from 'vitest'

describe('长 ID 的精度类型：不同端点与响应变体分别保留实测值类型', () => {
  it('音乐补充规则保留安全字符串，作品 ID 按两种模式实际样本保留精度', () => {
    type Music = NonNullable<DouyinMusicInfoResponse['music_info']>
    expectTypeOf<Music['id']>().toEqualTypeOf<number | string>()
    expectTypeOf<Music['id_str']>().toEqualTypeOf<string>()
    expectTypeOf<Music['duration']>().toEqualTypeOf<number>()

    type Work = NonNullable<DouyinVideoWorkResponse['aweme_detail']>
    expectTypeOf<Work['author_user_id']>().toEqualTypeOf<number | string>()
    expectTypeOf<Work['comment_gid']>().toEqualTypeOf<string>()
    expectTypeOf<Work['aweme_id']>().toEqualTypeOf<string>()
    expectTypeOf<Work['create_time']>().toEqualTypeOf<number>()
    expectTypeOf<Work['aweme_type']>().toEqualTypeOf<number>()
    expectTypeOf<Work['statistics']['digg_count']>().toEqualTypeOf<number>()
  })

  it('数组与直播流里的同类 ID 也一样', () => {
    type Item = DouyinUserVideoListResponse['aweme_list'][number]
    expectTypeOf<Item['comment_gid']>().toEqualTypeOf<number>()

    type Room = DouyinLiveRoomInfoResponse['data']['similar_rooms'][number]['room']
    type Stream = Room['others']['web_data']['additional_stream_url']
    expectTypeOf<Stream['id']>().toEqualTypeOf<number>()
    expectTypeOf<Stream['live_core_sdk_data']['push_data']['stream_id']>().toEqualTypeOf<number>()
    expectTypeOf<Stream['extra']['width']>().toEqualTypeOf<number>()
    expectTypeOf<DouyinParseWorkResponseError['status_code']>().toEqualTypeOf<number>()
  })

  it('静态与绑定 fetcher 返回同一个公开类型', async () => {
    const music = await douyinFetcher.fetchMusicInfo({ music_id: '7683618325565623078' })
    expectTypeOf(music).toEqualTypeOf<AmagiResult<DouyinMusicInfoResponse>>()
    const work = await createClient().douyin.web.videoWork({ aweme_id: '7682731536692579627' })
    expectTypeOf(work).toEqualTypeOf<AmagiResult<DouyinVideoWorkResponse>>()
  })
})
