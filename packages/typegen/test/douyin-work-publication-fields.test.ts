import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { createCorpusSample, type CorpusSample } from '../src/corpus'
import { planCorpusTypes } from '../src/plan'
import type { JsonValue } from '../src/types'

const sample = (platform: string, endpoint: string, raw: JsonValue): CorpusSample => {
  const result = createCorpusSample({
    platform,
    endpoint,
    raw,
    params: {},
    http: { status: 200 },
    amagiVersion: '7.0.0-beta.11',
    recordedAt: new Date('2026-12-14')
  })
  if (!('sample' in result)) throw new Error('本测试样本被公开入库判据拒绝')
  return result.sample
}

const root = fileURLToPath(new URL('../../../', import.meta.url))
const publicationComments = ['作品发布时间，Unix 时间戳（秒）', '作品 IP 属地原始文本', '作品发布地原始代码', '作品原始国家/地区代码']

describe('作品发布时间及归属地原始类型仅留SDK', () => {
  it('公开生成器给实际作品节点保留秒数和原地区字段的显式声明', () => {
    const plan = planCorpusTypes({
      now: new Date('2026-12-15'),
      endpoints: [
        {
          platform: 'douyin',
          endpoint: 'videoWork',
          samples: [
            sample('douyin', 'videoWork', {
              aweme_detail: {
                aweme_id: '7716191762217209103',
                create_time: 1700000000,
                region: 'CN',
                author: { create_time: 1, region: 'US' }
              },
              status_code: 0
            })
          ]
        }
      ]
    })
    const output = plan.files.get('douyin/VideoWork/VideoWork_V0.ts') ?? ''
    for (const comment of publicationComments) expect(output).toContain(comment)
    expect(output).toContain('create_time: number')
    expect(output).toContain('ip_attribution?: string')
    expect(output).toContain('city?: string')
    expect(output).not.toContain('publish_location:')
    expect(output).not.toContain('publish_time:')
  })
  it('MusicAwemeList/UserVideoList等公开生成接口作品列表也携带原始类型，不把作者当作品', () => {
    for (const endpoint of ['musicAwemeList', 'userVideoList', 'userFavoriteList', 'userRecommendList', 'guestMusicAwemeList']) {
      const plan = planCorpusTypes({
        now: new Date('2026-12-15'),
        endpoints: [
          {
            platform: 'douyin',
            endpoint,
            samples: [
              sample('douyin', endpoint, {
                status_code: 0,
                aweme_list: [{ aweme_id: '7716191762217209103', create_time: 1700000000, region: 'CN', author: { create_time: 1 } }]
              })
            ]
          }
        ]
      })
      const output = [...plan.files.entries()].find(([path]) => path.endsWith('_V0.ts'))?.[1] ?? ''
      for (const comment of publicationComments) expect(output).toContain(comment)
      expect(output).not.toContain('publish_location:')
    }
  })
  it('实际materialized作品声明带明确字段文档且未混入转换结果', () => {
    for (const path of [
      'VideoWork/VideoWork_V0.ts',
      'ParseWork/ParseWork_V1.ts',
      'MixAweme/MixAweme_V0.ts',
      'MusicAwemeList/MusicAwemeList_V0.ts',
      'UserVideoList/UserVideoList_V0.ts'
    ]) {
      const output = readFileSync(root + 'packages/response-types/src/generated/douyin/' + path, 'utf8')
      for (const comment of publicationComments) expect(output).toContain(comment)
      expect(output).not.toContain('publish_location:')
    }
  })
  it('合法错误方向保持Error独立，不因带作品节点而添加原始字段', () => {
    const result = createCorpusSample({
      platform: 'douyin',
      endpoint: 'videoWork',
      raw: { status_code: 0, aweme_detail: { aweme_id: 'fixture', create_time: 1 } },
      params: {},
      http: { status: 200 },
      amagiVersion: '7.0.0-beta.11',
      recordedAt: new Date('2026-12-14'),
      direction: 'error'
    })
    if (!('sample' in result)) throw new Error('错误方向控制样本不应被拒绝')
    const plan = planCorpusTypes({
      now: new Date('2026-12-15'),
      endpoints: [{ platform: 'douyin', endpoint: 'videoWork', samples: [result.sample] }]
    })
    const source = plan.files.get('douyin/VideoWork/VideoWork_Error_V0.ts') ?? ''
    expect(source).toContain('create_time: number')
    expect(source).not.toContain(publicationComments[0])
    expect(source).not.toContain('ip_attribution?:')
  })
  it('错误及非抖音类型不因本次作品字段生成而改变', () => {
    for (const [platform, endpoint] of [
      ['bilibili', 'videoWork'],
      ['kuaishou', 'videoWork'],
      ['xiaohongshu', 'videoWork']
    ] as const) {
      const plan = planCorpusTypes({
        now: new Date('2026-12-15'),
        endpoints: [
          {
            platform,
            endpoint,
            samples: [sample(platform, endpoint, { result: 1, code: 0, success: true, aweme_detail: { create_time: 1 }, status_code: 0 })]
          }
        ]
      })
      expect([...plan.files.values()].join('\n')).not.toContain(publicationComments[0])
    }
  })
})
