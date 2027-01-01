import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { createCorpusSample } from '../src/corpus'
import { supplementKuaishouWorkMediaFields } from '../src/kuaishou-work-media-fields'
import { planCorpusTypes } from '../src/plan'
import type { JsonValue } from '../src/types'

const PATH = 'kuaishou/VideoWork/VideoWork_V0.ts'
const VIDEO = { result: 1, photo: { photoId: 'fixture-photo', ext_params: { mtype: 3 } } }
const plan = (raw: JsonValue, direction: 'success' | 'error' = 'success') => {
  const result = createCorpusSample({
    platform: 'kuaishou',
    endpoint: 'videoWork',
    raw,
    params: { photoId: 'fixture-photo' },
    http: { status: 200 },
    amagiVersion: '7.0.0-beta.13',
    recordedAt: new Date('2027-01-01'),
    direction
  })
  if (!('sample' in result)) throw new Error('合成快手样本未通过入库判据')
  return planCorpusTypes({
    endpoints: [{ platform: 'kuaishou', endpoint: 'videoWork', samples: [result.sample] }],
    now: new Date('2027-01-01')
  })
}

describe('快手 Web 作品生成类型', () => {
  it.each([VIDEO.photo, { ...VIDEO.photo, kwaiId: 'fixture-author' }])('作者快手号可缺省，不改变配乐用户的同名字段', (photo) => {
    const { files } = plan({ ...VIDEO, photo, soundTrack: { user: { kwaiId: 'fixture-musician' } } })
    const source = files.get(PATH) ?? ''
    expect(source).toMatch(/type Photo = \{[^}]*kwaiId\?: string/)
    expect(source).toMatch(/type User = \{[^}]*kwaiId: string/)
    expect(supplementKuaishouWorkMediaFields(PATH, source)).toBe(source)
  })

  it('视频样本也给两处图集留下可选具体类型，不增加样本计数', () => {
    const { files } = plan(VIDEO)
    const source = files.get(PATH) ?? ''
    expect(source.match(/atlas\?: WorkAtlas/g)).toHaveLength(2)
    expect(source).toContain('cdn?: string[]')
    expect(source).toContain('cdnList?: Array<{ cdn?: string; [property: string]: any }>')
    expect(source).toContain('list?: string[]')
    expect(source.match(/type WorkAtlas =/g)).toHaveLength(1)
    expect(source).toContain('证据：1 份响应')
    expect(files.get('kuaishou/VideoWork/index.ts')).toContain('export type VideoWorkSuccess = VideoWork_V0')
    expect(files.get('kuaishou/index.ts')).toContain('VideoWork as KuaishouVideoWorkResponse')
  })

  it('样本已有图集类型时保持它，不以补充节点替换', () => {
    const source =
      plan({
        result: 1,
        atlas: { cdn: ['cdn.example.test'], cdnList: [{ cdn: 'cdn.example.test' }], list: ['/fixture-image.jpg'] },
        photo: {
          photoId: 'fixture-photo',
          ext_params: {
            mtype: 6,
            atlas: { cdn: ['cdn.example.test'], cdnList: [{ cdn: 'cdn.example.test' }], list: ['/fixture-image.webp'] }
          }
        }
      }).files.get(PATH) ?? ''
    expect(source.match(/^  atlas: /gm)).toHaveLength(2)
    expect(source).toContain('list: string[]')
    expect(source).not.toContain('atlas?: WorkAtlas')
    expect(source).not.toContain('type WorkAtlas =')
  })

  it('图集仅部分字段入样时补齐两处缺失字段，保留已有必填字段与扩展', () => {
    const source =
      plan({
        result: 1,
        atlas: { cdnList: [{ cdn: 'cdn.example.test', priority: 1 }], type: 2 },
        photo: {
          photoId: 'fixture-photo',
          ext_params: { mtype: 6, atlas: { cdn: ['cdn.example.test'], list: ['/fixture-image.webp'], type: 2 } }
        }
      }).files.get(PATH) ?? ''
    expect(source.match(/^  atlas: /gm)).toHaveLength(2)
    expect(source).toContain('cdnList: CdnList[]')
    expect(source).toContain('priority: number')
    expect(source).toContain('cdn?: string[]')
    expect(source).toContain('list?: string[]')
    expect(source).toContain('cdn: string[]')
    expect(source).toContain('list: string[]')
    expect(source).toContain('cdnList?: Array<{ cdn?: string; [property: string]: any }>')
    expect(supplementKuaishouWorkMediaFields(PATH, source)).toBe(source)
  })

  it('错误方向不增加图集，也不改变成功/错误别名', () => {
    const { files } = plan(VIDEO, 'error')
    const source = files.get('kuaishou/VideoWork/VideoWork_Error_V0.ts') ?? ''
    expect(source).toContain('export type VideoWork_Error_V0')
    expect(source).not.toContain('atlas')
    expect(files.get('kuaishou/VideoWork/index.ts')).toContain('export type VideoWorkError = VideoWork_Error_V0')
  })

  it('限定作品路径和 photo 节点，不改其他平台或响应', () => {
    const source = 'export type VideoWork_V0 = {\n  result: number\n}\n'
    expect(supplementKuaishouWorkMediaFields(PATH, source)).toBe(source)
    const work = 'export type VideoWork_V0 = {\n  photo: Photo\n}\n\ntype Photo = {\n  photoId: string\n}\n'
    for (const path of [
      'douyin/VideoWork/VideoWork_V0.ts',
      'kuaishou/Comments/Comments_V0.ts',
      'kuaishou/VideoWork/VideoWork_Error_V0.ts'
    ]) {
      expect(supplementKuaishouWorkMediaFields(path, work)).toBe(work)
    }
  })

  it('再次生成保持稳定，已提交声明与生成补充一致', () => {
    const source = plan(VIDEO).files.get(PATH) ?? ''
    expect(supplementKuaishouWorkMediaFields(PATH, source)).toBe(source)
    const committed = readFileSync(new URL('../../response-types/src/generated/' + PATH, import.meta.url), 'utf8')
    expect(supplementKuaishouWorkMediaFields(PATH, committed)).toBe(committed)
    expect(committed.match(/atlas\?: WorkAtlas/g)).toHaveLength(2)
  })
})
