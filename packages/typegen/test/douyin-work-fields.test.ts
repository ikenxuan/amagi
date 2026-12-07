import { describe, expect, it } from 'vitest'

import { supplementDouyinWorkFields } from '../src/douyin-work-fields'

const original = `export type VideoWork_V0 = {\n  aweme_detail: AwemeDetail\n}\ntype AwemeDetail = {\n  aweme_id: string\n  region: string\n  images: null\n  interaction_stickers: null\n}\n`
describe('今日完整Web详情的作品字段可再生成补充', () => {
  it('补作品级发布属地与图片日常，不从作者路径添加字段', () => {
    const source = original + '\ntype Author = {\n  region: string\n}\n'
    const result = supplementDouyinWorkFields('douyin/VideoWork/VideoWork_V0.ts', source)
    expect(result).toContain('ip_attribution?: string')
    expect(result).toContain('city?: string')
    expect(result).toContain('images: WorkImage[] | null')
    expect(result).toContain('interaction_stickers: WorkInteractionSticker[] | null')
    expect(result).toContain('type Author = {\n  region: string\n}')
    expect(supplementDouyinWorkFields('douyin/VideoWork/VideoWork_V0.ts', result)).toBe(result)
  })
  it('已有图片模型保留视频与资源，只补图片级贴字并允许静图缺视频', () => {
    const source =
      original.replace('images: null', 'images: Image[]') +
      '\ntype Image = {\n  uri: string\n  video: Video\n}\ntype Video = {\n  duration: number\n}\n'
    const result = supplementDouyinWorkFields('douyin/SlidesWork/SlidesWork_V1.ts', source)
    expect(result).toContain('images: Image[]')
    expect(result).toContain('interaction_stickers?: WorkInteractionSticker[] | null')
    expect(result).toContain('video?: Video')
    expect(result).toContain('duration: number')
  })
  it.each([
    'douyin/VideoWork/VideoWork_Error_V0.ts',
    'douyin/AppVideoWork/AppVideoWork_V0.ts',
    'douyin/VideoWork/index.ts',
    'xiaohongshu/VideoWork/VideoWork_V0.ts'
  ])('限定成功Web详情产物 %s', (path) => {
    expect(supplementDouyinWorkFields(path, original)).toBe(original)
  })
  it('已有实际数组和更丰富贴字类型不被改写', () => {
    const source =
      original.replace('interaction_stickers: null', 'interaction_stickers: ActualSticker[] | null') +
      '\ntype ActualSticker = {\n  new_field: string\n}\n'
    const result = supplementDouyinWorkFields('douyin/VideoWork/VideoWork_V0.ts', source)
    expect(result).toContain('interaction_stickers: ActualSticker[] | null')
  })
})
