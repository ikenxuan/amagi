import { describe, expect, it } from 'vitest'

import { supplementDouyinReplyImages } from '../src/douyin-reply-images'
import { createCorpusSample, planCorpusTypes } from '../src/index'

const targets = [
  ['appCommentReplies', 'AppCommentReplies', 'Comment'],
  ['commentReplies', 'CommentReplies', 'Comment'],
  ['comments', 'Comments', 'ReplyComment']
] as const

const shape = (owner: string, imageType = 'null'): string =>
  `export type Response = {\n  comments: ${owner}[]\n}\n\ntype ${owner} = {\n  cid: string\n  image_list: ${imageType}\n  text: string\n}\n`

const noImageSample = (endpoint: string) => {
  // 最小无图回归夹具，不录入 corpus；图片证据由生成器的显式规则独立补充。
  const comment = { cid: 'reply', image_list: null, reply_id: 'parent', text: '' }
  const result = createCorpusSample({
    platform: 'douyin',
    endpoint,
    params: { aweme_id: 'work', comment_id: 'parent' },
    raw: { status_code: 0, comments: [endpoint === 'comments' ? { ...comment, reply_comment: [comment] } : comment] },
    http: { status: 200 },
    amagiVersion: '7.0.0',
    recordedAt: new Date('2026-11-18T00:00:00Z')
  })
  if (!('sample' in result)) throw new Error(`预期入库：${result.verdict.reason}`)
  return result.sample
}

describe('二级评论图片的证据型生成补充', () => {
  it.each(targets)('%s 仅补目标类型的 null 图片字段，且重复应用不漂移', (_endpoint, name, owner) => {
    const path = `douyin/${name}/${name}_V0.ts`
    const original = shape(owner)
    const source = supplementDouyinReplyImages(path, original)
    expect(source).toContain('image_list: ReplyCommentImage[] | null')
    expect(source).toContain('origin_url: ReplyCommentImageResource')
    expect(source).toContain('crop_url: ReplyCommentImageResource')
    expect(source).toContain('medium_url: ReplyCommentImageResource')
    expect(source).toContain('download_url?: ReplyCommentImageResource')
    expect(source).toContain('thumb_url?: ReplyCommentImageResource')
    expect(source).toContain('height: number')
    expect(source).toContain('width: number')
    expect(source).toContain('uri: string')
    expect(source).toContain('url_list: string[]')
    expect(source).toContain('非 corpus 样本')
    expect(source.startsWith(original.replace('image_list: null', 'image_list: ReplyCommentImage[] | null'))).toBe(true)
    expect(supplementDouyinReplyImages(path, source)).toBe(source)
  })

  it.each([1, 2, 7])('成功 V%s 延续相同回复图片证据，不漏掉新版本', (version) => {
    const source = supplementDouyinReplyImages(`douyin/AppCommentReplies/AppCommentReplies_V${version}.ts`, shape('Comment'))
    expect(source).toContain('image_list: ReplyCommentImage[] | null')
    expect(supplementDouyinReplyImages(`douyin/AppCommentReplies/AppCommentReplies_V${version}.ts`, source)).toBe(source)
  })

  it.each(['ImageList[] | null', 'unknown[]', 'ExistingImage[]', 'any[] | null'])('已有数组 %s 不被证据规则覆盖', (imageType: string) => {
    const original = `${shape('Comment', imageType)}\ntype ExistingImage = {\n  extra: string\n}\n`
    expect(supplementDouyinReplyImages('douyin/AppCommentReplies/AppCommentReplies_V0.ts', original)).toBe(original)
  })

  it.each([
    'douyin/AppComments/AppComments_V0.ts',
    'douyin/VideoWork/VideoWork_V0.ts',
    'douyin/AppCommentReplies/AppCommentReplies_Error_V0.ts',

    'douyin/AppCommentReplies/index.ts',
    'bilibili/CommentReplies/CommentReplies_V0.ts',
    'xiaohongshu/Comments/Comments_V0.ts',
    'index.ts'
  ])('非目标文件 %s 逐字节保持原样', (path: string) => {
    const original = `${shape('Comment')}\n${shape('ReplyComment')}`
    expect(supplementDouyinReplyImages(path, original)).toBe(original)
  })

  it('Web Comments 只改内嵌 ReplyComment，不复用/放宽一级图片和其它同名字段', () => {
    const original = [
      shape('Comment', 'ImageList[] | null'),
      'type ImageList = {\n  thumb_url: ExistingResource\n}\n',
      'type ExistingResource = {\n  uri: string\n}\n',
      shape('ReplyComment'),
      'type Other = {\n  image_list: null\n}\n'
    ].join('\n')
    const source = supplementDouyinReplyImages('douyin/Comments/Comments_V0.ts', original)
    expect(
      source.startsWith(
        original.replace(
          /type ReplyComment = \{\n  cid: string\n  image_list: null/,
          'type ReplyComment = {\n  cid: string\n  image_list: ReplyCommentImage[] | null'
        )
      )
    ).toBe(true)
    expect(source).toContain('image_list: ImageList[] | null')
    expect(source).toContain('thumb_url: ExistingResource')
    expect(source).toContain('type Other = {\n  image_list: null\n}')
    expect(source.match(/type ReplyCommentImage =/g)).toHaveLength(1)
  })

  it('目标文件没有对应类型或只有可选/非 null 字段时不注入辅助类型', () => {
    const path = 'douyin/AppCommentReplies/AppCommentReplies_V0.ts'
    for (const original of [shape('Other'), shape('Comment', 'string'), shape('Comment').replace('image_list:', 'image_list?:')]) {
      expect(supplementDouyinReplyImages(path, original)).toBe(original)
    }
  })

  it.each(targets)('%s 原始无图样本经 plan 再生成仍补图片，公开成功/错误别名不变', (endpoint, name) => {
    const sample = noImageSample(endpoint)
    const before = JSON.stringify(sample)
    const input = { endpoints: [{ platform: 'douyin', endpoint, samples: [sample] }], now: new Date('2026-11-19T00:00:00Z') }
    const first = planCorpusTypes(input)
    const second = planCorpusTypes(input)
    expect(first.files.get(`douyin/${name}/${name}_V0.ts`)).toContain('image_list: ReplyCommentImage[] | null')
    expect(second.files).toEqual(first.files)
    expect(JSON.stringify(sample)).toBe(before)
    expect(first.files.get(`douyin/${name}/index.ts`)).toBe(
      [
        `import type { ${name}_V0 } from './${name}_V0'`,
        '',
        `export type ${name}Success = ${name}_V0`,
        `export type ${name}Error = never`,
        `export type ${name} = ${name}Success | ${name}Error`,
        ''
      ].join('\n')
    )
  })
})
