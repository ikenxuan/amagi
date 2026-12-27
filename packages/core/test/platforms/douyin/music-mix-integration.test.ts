import { createClient } from 'amagi/client/createClient'
import { musicAwemeList, musicInfo } from 'amagi/platforms/douyin/web/endpoints'
import { tools } from 'amagi/tools'
import type { AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'

const ID = '7421164279857711136'
const MIX = '7711045829628303360'
const reply = (config: Parameters<AxiosAdapter>[0], data: unknown, status = 200) => ({
  status,
  statusText: 'OK',
  headers: {},
  config,
  data
})

describe('音乐与普通合集最新移动模式增量', () => {
  it.each([musicInfo, musicAwemeList])('$name 严格解析 HTTP 布尔值，保留 SDK 布尔值', ({ params }) => {
    for (const value of [true, false]) {
      expect(params.parse({ music_id: ID, preserve_identity: String(value) }).preserve_identity).toBe(value)
      expect(params.parse({ music_id: ID, preserve_identity: value }).preserve_identity).toBe(value)
    }
    expect(params.safeParse({ music_id: ID, preserve_identity: 'invalid' }).success).toBe(false)
  })

  it('音乐web-mobile完整移动请求与真实签名UA一致，且不发送open头', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      const url = new URL(config.url!)
      expect(url.pathname).toBe('/aweme/v1/web/music/detail/')
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(url.searchParams.get('scene')).toBe('1')
      expect(url.searchParams.get('device_platform')).toBe('android')
      expect(config.headers.get('User-Agent')).toContain('Mobile')
      expect(config.headers.get('Origin')).toBeUndefined()
      expect(config.headers.get('Referer')).toBe('https://www.douyin.com/')
      expect(config.maxRedirects).toBe(0)
      expect(url.searchParams.has('a_bogus')).toBe(true)
      return reply(config, { status_code: 0, music_info: { id_str: ID, id: ID } })
    }
    const client = createClient({ douyin: { web: { cookie: 'ttwid=synthetic; UIFID=synthetic-u' } }, request: { adapter } })
    expect((await client.douyin.web.music({ music_id: ID, request_mode: 'web-mobile' })).success).toBe(true)
    expect(count).toBe(1)
  })

  it('合集web-mobile逐页严格匹配mix_id且不自动retry', async () => {
    let count = 0
    const adapter: AxiosAdapter = async (config) => {
      count++
      const url = new URL(config.url!)
      expect(url.searchParams.get('aid')).toBe('1128')
      expect(config.headers.get('User-Agent')).toContain('Mobile')
      expect(config.headers.get('Origin')).toBeUndefined()
      return reply(config, { status_code: 0, aweme_list: [{ aweme_id: ID, mix_info: { mix_id: MIX } }], cursor: 1, has_more: 0 })
    }
    const client = createClient({ douyin: { web: { cookie: 'ttwid=synthetic; UIFID=synthetic-u' } }, request: { adapter } })
    expect((await client.douyin.web.mixWorks({ mix_id: MIX, request_mode: 'web-mobile', number: 1 })).success).toBe(true)
    expect(count).toBe(1)
  })

  it('音乐resolver保留原声详情归属，只从匹配作品音乐取HTTPS播放地址', async () => {
    const paths: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const path = new URL(config.url!).pathname
      paths.push(path)
      const data = path.includes('music/detail')
        ? { status_code: 0, music_info: { id_str: ID, title: '原声' } }
        : {
            status_code: 0,
            aweme_list: [
              {
                music: {
                  id_str: ID,
                  title: '仍是该原声',
                  play_url: { url_list: ['https://example.test/music.mp3', 'http://example.test/no.mp3', 'https://example.test/music.mp3'] }
                }
              }
            ],
            has_more: 1
          }
      return reply(config, data)
    }
    const client = createClient({ request: { adapter } })
    const result = await tools.douyin.resolveMusic(client.douyin.web, ID)
    expect(result.source).toBe('music-aweme-list')
    expect(result.detailMusic).toMatchObject({ title: '原声' })
    expect(result.urls).toEqual(['https://example.test/music.mp3'])
    expect(paths).toHaveLength(2)
  })
})
