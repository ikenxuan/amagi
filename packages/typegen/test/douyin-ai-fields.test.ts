import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { createCorpusSample } from '../src/corpus'
import { supplementDouyinAiFields } from '../src/douyin-ai-fields'
import { planCorpusTypes } from '../src/plan'

const commentSource = `// 样本计数不变
export type Comments_V7 = {
  comments: Comment[]
}

type Comment = {
  cid: string
  image_list: ImageList[] | null
  reply_comment: ReplyComment[] | null
  user: User
}

type ReplyComment = {
  cid: string
  image_list: ImageList[] | null
}

type ImageList = {
  origin_url: Url
}

type User = {
  nickname: string
}

type Url = {
  url_list: string[]
}
`
const path = 'douyin/Comments/Comments_V7.ts'
const root = fileURLToPath(new URL('../../../', import.meta.url))

describe('AI 原始字段仅作用于评论、评论图和作品节点', () => {
  it('覆盖根评论、内嵌回复、图片，不猜未观测的字段值类型或枚举', () => {
    const output = supplementDouyinAiFields(path, commentSource)
    expect(output.match(/is_ai_image\?: boolean \| null/g)).toHaveLength(3)
    expect(output.match(/ai_source_type\?: number \| null/g)).toHaveLength(1)
    expect(output.match(/ai_url\?: DouyinAiImageResource \| null/g)).toHaveLength(1)
    expect(output).toContain('type User = {\n  nickname: string\n}')
    expect(output).toContain('type Url = {\n  url_list: string[]\n}')
    expect(output).toContain('// 样本计数不变')
    expect(supplementDouyinAiFields(path, output)).toBe(output)
  })
  it('不覆写已经从样本推导的明确类型', () => {
    const source = commentSource
      .replace('  cid: string', '  cid: string\n  is_ai_image: boolean')
      .replace('  origin_url: Url', '  origin_url: Url\n  ai_source_type: number\n  ai_url: string')
    const output = supplementDouyinAiFields(path, source)
    expect(output).toContain('  is_ai_image: boolean')
    expect(output).toContain('  ai_source_type: number')
    expect(output).toContain('  ai_url: string')
  })
  it('Error、其他平台、无评论结构都逐字节不变', () => {
    for (const other of [
      'douyin/Comments/Comments_Error_V7.ts',
      'bilibili/Comments/Comments_V7.ts',
      'douyin/UserProfile/UserProfile_V7.ts'
    ]) {
      expect(supplementDouyinAiFields(other, commentSource)).toBe(commentSource)
    }
    expect(supplementDouyinAiFields(path, 'export type Comments_V7 = {\n  comments: null\n}\n')).toBe(
      'export type Comments_V7 = {\n  comments: null\n}\n'
    )
  })
  it('作品字段独立；null 标签只放宽为 unknown，不猜标签结构', () => {
    const source =
      'export type VideoWork_V3 = {\n  aweme_detail: Work\n}\n\ntype Work = {\n  aweme_id: string\n  hybrid_label: null\n  author: User\n}\n\ntype User = {\n  nickname: string\n}\n'
    const output = supplementDouyinAiFields('douyin/VideoWork/VideoWork_V3.ts', source)
    expect(output).toContain('is_aigc_media?: boolean | null')
    expect(output).toContain('hybrid_label: unknown')
    expect(output).toContain('label_top_text?: unknown')
    expect(output).not.toContain('is_ai_image')
    expect(output).toContain('type User = {\n  nickname: string\n}')
    expect(supplementDouyinAiFields('douyin/VideoWork/VideoWork_V3.ts', output)).toBe(output)
  })
  it('公开生成链经过本规则，不依赖手工修改产物', () => {
    const result = createCorpusSample({
      platform: 'douyin',
      endpoint: 'comments',
      raw: { status_code: 0, comments: [{ cid: 'fixture', image_list: [{ origin_url: { url_list: ['https://example.test/image'] } }] }] },
      params: {},
      http: { status: 200 },
      amagiVersion: '7.0.0-beta.13',
      recordedAt: new Date('2026-12-21')
    })
    if (!('sample' in result)) throw new Error('fixture 被拒绝')
    const plan = planCorpusTypes({
      endpoints: [{ platform: 'douyin', endpoint: 'comments', samples: [result.sample] }],
      now: new Date('2026-12-22')
    })
    expect(plan.files.get('douyin/Comments/Comments_V0.ts')).toContain('is_ai_image?: boolean | null')
    expect(plan.files.get('douyin/Comments/Comments_V0.ts')).toContain('ai_source_type?: number | null')
  })
  it('已物化的评论各版本与作品声明都有补充', () => {
    for (const name of [
      'Comments/Comments_V0',
      'Comments/Comments_V1',
      'CommentReplies/CommentReplies_V0',
      'CommentReplies/CommentReplies_V1',
      'AppComments/AppComments_V0',
      'AppCommentReplies/AppCommentReplies_V0'
    ]) {
      const source = readFileSync(root + 'packages/response-types/src/generated/douyin/' + name + '.ts', 'utf8')
      expect(source).toContain('is_ai_image?: boolean | null')
      expect(source).toContain('ai_source_type?: number | null')
    }
    expect(readFileSync(root + 'packages/response-types/src/generated/douyin/VideoWork/VideoWork_V0.ts', 'utf8')).toContain(
      'hybrid_label: unknown'
    )
  })
})
