import { describe, expect, it } from 'vitest'

import { createCorpusSample, type JsonValue, planCorpusTypes } from '../src/index'

const NOW = new Date('2026-12-12T00:00:00Z')
const sample = (endpoint: string, shapeIndex: number, raw: JsonValue, direction: 'success' | 'error' = 'success') => {
  const result = createCorpusSample({
    platform: 'douyin',
    endpoint,
    shapeIndex,
    direction,
    raw,
    params: { fixture: `${shapeIndex}-${direction}` },
    http: { status: 200 },
    amagiVersion: '7.0.0',
    recordedAt: NOW
  })
  if (!('sample' in result)) throw new Error('离线纯函数样本被拒绝')
  return result.sample
}
const resource = { height: 1, width: 1, uri: 'fixture', url_list: ['fixture'] }
const music = {
  id: 1,
  title: 'fixture',
  play_url: { ...resource, url_key: 'fixture', data_size: 42 },
  avatar_large: resource,
  cover_hd: resource,
  cover_large: resource,
  cover_medium: resource,
  cover_thumb: resource,
  music_diversion: null,
  luna_song: null,
  matched_song: null,
  luna_info: { is_luna_user: false }
}
const work = (index: number) => ({
  aweme_id: 'fixture',
  images: [{ ...resource, video: { duration: 42, bit_rate: [{ gear_name: 'keep-rich' }] } }],
  interaction_stickers: null,
  dislike_dimension_list_v2: index === 0 ? null : index === 1 ? [] : [{ observed: 'keep-rich' }],
  pc_need_login: false,
  seo_info: { rich: 'keep' },
  galileo_pad_textcrop: { rich: 'keep' },
  status: { not_allow_soft_del_reason: 'fixture' },
  video: { duration: 42, video_model: 'keep', gaussian_cover: resource },
  video_control: { duet_info: { fail_info: { rich: 'keep' } } },
  music: { id: 'fixture', play_url: { ...resource, data_size: 42 }, matched_song: null },
  play_progress: { progress: 1 }
})
const workEndpoints = ['videoWork', 'imageAlbumWork', 'slidesWork', 'textWork', 'parseWork', 'mixAweme']
const rootOf = (endpoint: string) => endpoint[0]!.toUpperCase() + endpoint.slice(1)
const emit = (endpoint: string, rawOf: (index: number) => JsonValue) =>
  planCorpusTypes({
    endpoints: [{ platform: 'douyin', endpoint, samples: [0, 1, 2].map((index) => sample(endpoint, index, rawOf(index))) }],
    now: NOW
  })

describe('移动增量经公开纯函数 emit 接缝覆盖所有成功 Vn', () => {
  it.each(['musicInfo', 'musicAwemeList'])('%s 的 V0/V1/V2 补音乐缺省语义，不只硬编码 V0', (endpoint) => {
    const raw = { status_code: 0, ...(endpoint === 'musicInfo' ? { music_info: music } : { aweme_list: [{ music }] }) }
    const { files } = emit(endpoint, () => raw)
    const root = rootOf(endpoint)
    for (const index of [0, 1, 2]) {
      const source = files.get(`douyin/${root}/${root}_V${index}.ts`)!
      expect(source).toContain('play_url?:')
      expect(source).toContain('data_size?: number')
      expect(source).toContain('id: number | string')
      if (endpoint === 'musicInfo') {
        expect(source).toContain('music_diversion?: MusicDiversion | null')
        expect(source).toContain('luna_song?: MusicLunaSong | null')
        expect(source).toContain('matched_song?: MusicMatchedSong | null')
        expect(source).toContain('diversion_code?: number')
        expect(source).toContain('music_activity_resource_infos?: MusicActivityResourceInfo[]')
      }
    }
    expect(files.get(`douyin/${root}/index.ts`)).toContain(`${root}_V0 | ${root}_V1 | ${root}_V2`)
    expect([...emit(endpoint, () => raw).files]).toEqual([...files])
  })

  it.each(workEndpoints)('%s 的 V0/V1/V2 保留图片 video 与丰富数组，只补已证移动字段', (endpoint) => {
    const { files } = emit(endpoint, (index) => ({
      status_code: 0,
      ...(endpoint === 'mixAweme' ? { aweme_list: [work(index)] } : { aweme_detail: work(index) })
    }))
    const root = rootOf(endpoint)
    for (const index of [0, 1, 2]) {
      const source = files.get(`douyin/${root}/${root}_V${index}.ts`)!
      expect(source).toContain('admire_auth?: WorkMobileAdmireAuth')
      expect(source).toContain('ip_attribution?: string')
      expect(source).toContain('city?: string')
      expect(source).toContain('pc_need_login?: boolean')
      expect(source).toContain('seo_info?:')
      expect(source).toContain('galileo_pad_textcrop?:')
      expect(source).toContain('not_allow_soft_del_reason?: string')
      expect(source).toContain('gaussian_cover?:')
      expect(source).toContain('video_model?: string')
      expect(source).toContain('fail_info?:')
      expect(source).toContain('video?: Video')
      expect(source).toContain('bit_rate: BitRate[]')
      expect(source).toContain('gear_name: string')
      expect(source).not.toContain('type WorkMobileDislikeDimension')
      if (index < 2) expect(source).toContain('dislike_dimension_list_v2: unknown[] | null')
      else {
        expect(source).toContain('dislike_dimension_list_v2: DislikeDimensionListV2[] | null')
        expect(source).toContain('observed: string')
      }
      if (endpoint === 'mixAweme') expect(source).toContain('play_progress?:')
    }
    expect(files.get(`douyin/${root}/index.ts`)).toContain(`${root}_V0 | ${root}_V1 | ${root}_V2`)
  })

  it('错误方向保持独立；其它平台与 App 端点不获得移动补充', () => {
    const raw = { status_code: 0, aweme_detail: work(0) }
    const { files } = planCorpusTypes({
      endpoints: [
        {
          platform: 'douyin',
          endpoint: 'videoWork',
          samples: [sample('videoWork', 0, raw, 'error'), sample('videoWork', 2, raw, 'error')]
        },
        { platform: 'douyin', endpoint: 'appVideoWork', samples: [sample('appVideoWork', 0, raw)] },
        { platform: 'xiaohongshu', endpoint: 'videoWork', samples: [sample('videoWork', 0, raw)] }
      ],
      now: NOW
    })
    for (const path of [
      'douyin/VideoWork/VideoWork_Error_V0.ts',
      'douyin/VideoWork/VideoWork_Error_V2.ts',
      'douyin/AppVideoWork/AppVideoWork_V0.ts',
      'xiaohongshu/VideoWork/VideoWork_V0.ts'
    ]) {
      const source = files.get(path)!
      expect(source).not.toContain('WorkMobile')
      expect(source).toContain('pc_need_login: boolean')
      expect(source).toContain('dislike_dimension_list_v2: null')
    }
  })
})
