import { createClient } from 'amagi/index'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const CASES = [
  {
    name: '视频',
    raw: {
      result: 1,
      photo: {
        photoId: 'fixture-photo',
        photoType: 'VIDEO',
        singlePicture: false,
        coverUrls: [],
        mainMvUrls: [{ url: 'https://media.example.test/video.mp4' }],
        ext_params: { mtype: 3 }
      }
    }
  },
  {
    name: '单图',
    raw: {
      result: 1,
      single: { type: 3, music: '/fixture-music.m4a' },
      photo: {
        photoId: 'fixture-photo',
        photoType: 'SINGLE_PICTURE',
        singlePicture: true,
        coverUrls: [{ url: 'https://media.example.test/single.jpg' }],
        mainMvUrls: [],
        ext_params: { mtype: 6, single: { type: 3 } }
      }
    }
  },
  ...[1, 2].map((type) => ({
    name: type === 1 ? '横图集' : '竖图集',
    raw: {
      result: 1,
      atlas: { type, cdn: ['cdn.example.test'], cdnList: [{ cdn: 'cdn.example.test' }], list: ['/fixture-image.jpg'] },
      photo: {
        photoId: 'fixture-photo',
        photoType: type === 1 ? 'HORIZONTAL_ATLAS' : 'VERTICAL_ATLAS',
        singlePicture: true,
        coverUrls: [],
        mainMvUrls: [],
        ext_params: { mtype: 6, atlas: { type, cdn: ['cdn.example.test'], list: ['/fixture-image.webp'] } }
      }
    }
  }))
]

describe('快手 Web 作品媒体原始响应', () => {
  it.each(CASES)('$name 复用现有接口，资源不转换、不补请求', async ({ raw }) => {
    const calls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      calls.push(config.url ?? '')
      expect(config.method?.toUpperCase()).toBe('POST')
      expect(config.headers.get('Cookie')).toBeUndefined()
      return { config, data: raw, status: 200, statusText: 'OK', headers: { 'content-type': 'application/json' } }
    }
    const client = createClient({ request: { adapter } })
    const result = await client.kuaishou.work({ photoId: 'fixture-photo' })
    expect(result.success).toBe(true)
    if (!result.success) throw new Error('合成 Web 作品响应不应失败')
    expect(result.data).toEqual(raw)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('/rest/wd/ugH5App/photo/simple/info')
  })
})
