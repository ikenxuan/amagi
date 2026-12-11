import { existsSync, readFileSync } from 'node:fs'

import { createClient } from 'amagi/client/createClient'
import type * as Response from 'amagi/types/generated'
import { expect, expectTypeOf, it } from 'vitest'

const douyinTypes = new URL('../../../response-types/src/generated/douyin/', import.meta.url)

const variants = [
  { endpoint: 'ParseWork', names: ['ParseWork_V0', 'ParseWork_V1'] },
  { endpoint: 'VideoWork', names: ['VideoWork_V0', 'VideoWork_V1'] },
  { endpoint: 'ImageAlbumWork', names: ['ImageAlbumWork_V0', 'ImageAlbumWork_V1'] },
  { endpoint: 'SlidesWork', names: ['SlidesWork_V0', 'SlidesWork_V1', 'SlidesWork_V2'] },
  { endpoint: 'TextWork', names: ['TextWork_V0', 'TextWork_V1'] },
  { endpoint: 'Comments', names: ['Comments_V0', 'Comments_V1'] },
  { endpoint: 'CommentReplies', names: ['CommentReplies_V0', 'CommentReplies_V1'] }
] as const

it('Web mobile 样本各有独立类型文件，并加入对应成功响应联合', () => {
  for (const { endpoint, names } of variants) {
    const directory = new URL(`${endpoint}/`, douyinTypes)
    const index = readFileSync(new URL('index.ts', directory), 'utf8')
    const union = `export type ${endpoint}Success = ${names.join(' | ')}`

    for (const name of names) expect(existsSync(new URL(`${name}.ts`, directory))).toBe(true)
    expect(index).toContain(union)
  }
})

it('7 个 Web 高层方法的响应类型仍发布完整成功/错误联合', () => {
  const web = createClient().douyin.web
  const parseWork = web.work({ aweme_id: '1', request_mode: 'web-mobile' })
  const videoWork = web.videoWork({ aweme_id: '1', request_mode: 'web-mobile' })
  const imageAlbumWork = web.imageAlbumWork({ aweme_id: '1', request_mode: 'web-mobile' })
  const slidesWork = web.slidesWork({ aweme_id: '1', request_mode: 'web-mobile' })
  const textWork = web.textWork({ aweme_id: '1', request_mode: 'web-mobile' })
  const comments = web.comments({ aweme_id: '1', request_mode: 'web-mobile' })
  const commentReplies = web.commentReplies({ aweme_id: '1', comment_id: '2', request_mode: 'web-mobile' })

  expectTypeOf<Awaited<typeof parseWork>['data']>().toEqualTypeOf<Response.DouyinParseWorkResponse | undefined>()
  expectTypeOf<Awaited<typeof videoWork>['data']>().toEqualTypeOf<Response.DouyinVideoWorkResponse | undefined>()
  expectTypeOf<Awaited<typeof imageAlbumWork>['data']>().toEqualTypeOf<Response.DouyinImageAlbumWorkResponse | undefined>()
  expectTypeOf<Awaited<typeof slidesWork>['data']>().toEqualTypeOf<Response.DouyinSlidesWorkResponse | undefined>()
  expectTypeOf<Awaited<typeof textWork>['data']>().toEqualTypeOf<Response.DouyinTextWorkResponse | undefined>()
  expectTypeOf<Awaited<typeof comments>['data']>().toEqualTypeOf<Response.DouyinCommentsResponse | undefined>()
  expectTypeOf<Awaited<typeof commentReplies>['data']>().toEqualTypeOf<Response.DouyinCommentRepliesResponse | undefined>()
})
