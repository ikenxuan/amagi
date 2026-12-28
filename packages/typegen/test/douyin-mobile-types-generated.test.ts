import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { MixAweme_V0 } from '../../response-types/src/generated/douyin/MixAweme/MixAweme_V0'
import type { MusicAwemeList_V0 } from '../../response-types/src/generated/douyin/MusicAwemeList/MusicAwemeList_V0'
import type { MusicInfo_V0 } from '../../response-types/src/generated/douyin/MusicInfo/MusicInfo_V0'
import type { SlidesWork_V2 } from '../../response-types/src/generated/douyin/SlidesWork/SlidesWork_V2'
import type { VideoWork_V0 } from '../../response-types/src/generated/douyin/VideoWork/VideoWork_V0'
import { supplementDouyinAiFields } from '../src/douyin-ai-fields'
import { supplementDouyinMusicFields } from '../src/douyin-music-fields'
import { supplementDouyinWorkFields } from '../src/douyin-work-fields'
import { supplementDouyinWorkMobileFields } from '../src/douyin-work-mobile-fields'
import { supplementDouyinWorkPublicationFields } from '../src/douyin-work-publication-fields'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const base = 'packages/response-types/src/generated/'
const variants = [
  ['MusicInfo', [0]],
  ['MusicAwemeList', [0]],
  ['MixAweme', [0]],
  ['VideoWork', [0, 1]],
  ['ImageAlbumWork', [0, 1]],
  ['SlidesWork', [0, 1, 2]],
  ['TextWork', [0, 1]],
  ['ParseWork', [0, 1]]
] as const
const paths = variants.flatMap(([name, indices]) => indices.map((index) => `douyin/${name}/${name}_V${index}.ts`))
const supplement = (path: string, source: string) =>
  supplementDouyinAiFields(
    path,
    supplementDouyinWorkPublicationFields(
      path,
      supplementDouyinMusicFields(path, supplementDouyinWorkMobileFields(path, supplementDouyinWorkFields(path, source)))
    )
  )
const baseline = (path: string) =>
  execFileSync('git', ['show', `4f18360f964141783b0751fda5792629bfacae1f:${base}${path}`], { cwd: root, encoding: 'utf8' })
const blockOf = (source: string, name: string) => source.match(new RegExp(`^(?:export )?type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm'))?.[0]
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')

type Expect<T extends true> = T
type IsOptional<T, K extends keyof T> = {} extends Pick<T, K> ? true : false
type Music = NonNullable<MusicInfo_V0['music_info']>
type ListMusic = MusicAwemeList_V0['aweme_list'][number]['music']
type Video = VideoWork_V0['aweme_detail']
type Mix = MixAweme_V0['aweme_list'][number]
// tsc 5.9.2 直接核验实际已物化声明，运行时断言不是类型检查的替代品。
export type MobileGeneratedContracts = [
  Expect<IsOptional<Music, 'play_url'>>,
  Expect<IsOptional<NonNullable<Music['play_url']>, 'data_size'>>,
  Expect<string extends Music['id'] ? true : false>,
  Expect<number extends Music['id'] ? true : false>,
  Expect<IsOptional<Music['cover_large'], 'height'>>,
  Expect<IsOptional<Music['cover_large'], 'width'>>,
  Expect<IsOptional<Music, 'avatar_large'>>,
  Expect<IsOptional<NonNullable<Music['avatar_large']>, 'height'> extends false ? true : false>,
  Expect<IsOptional<Music['cover_hd'], 'width'> extends false ? true : false>,
  Expect<IsOptional<ListMusic, 'play_url'>>,
  Expect<number extends ListMusic['id'] ? true : false>,
  Expect<IsOptional<Video, 'pc_need_login'>>,
  Expect<IsOptional<Video, 'seo_info'>>,
  Expect<null extends Video['dislike_dimension_list_v2'] ? true : false>,
  Expect<unknown[] extends Video['dislike_dimension_list_v2'] ? true : false>,
  Expect<null extends SlidesWork_V2['aweme_detail']['dislike_dimension_list_v2'] ? true : false>,
  Expect<IsOptional<SlidesWork_V2['aweme_detail']['images'][number], 'video'>>,
  Expect<IsOptional<Mix, 'play_progress'>>,
  Expect<IsOptional<Mix, 'admire_auth'>>
]

describe('实际生成声明的离线迁移不变量', () => {
  it.each(paths)('%s 全成功变体保留，纯补充等于当前文件且重复应用幂等', (path) => {
    const current = readFileSync(`${root}${base}${path}`, 'utf8')
    expect(supplement(path, baseline(path))).toBe(current)
    expect(supplement(path, current)).toBe(current)
    expect(current).toContain(`export type ${path.split('/').at(-1)!.slice(0, -3)} = {`)
    if (path.includes('Work/') || path.includes('MixAweme/')) {
      expect(current).toMatch(/^  admire_auth\?: \w+/m)
      const workName = path.includes('/MixAweme/') ? 'AwemeList' : 'AwemeDetail'
      const previous = baseline(path)
      const actual = blockOf(previous, workName)?.match(/^  admire_auth\??: (\w+)$/m)?.[1]
      if (actual !== undefined) {
        expect(current).toContain(`admire_auth?: ${actual}`)
        expect(blockOf(current, actual)).toBe(blockOf(previous, actual))
      }
      expect(current).not.toContain('type WorkMobileDislikeDimension')
    }
  })

  it('全部现存抖音 Error 与固定 HEAD 的 SHA256 相同且纯规则零改字节', () => {
    const files = execFileSync('git', ['ls-files', '-z', '--', `${base}douyin`], { cwd: root, encoding: 'utf8' }).split('\0')
    const errors = files.filter((path) => /_Error_V\d+\.ts$/.test(path))
    expect(errors).toHaveLength(5)
    for (const path of errors) {
      const current = readFileSync(`${root}${path}`)
      const old = execFileSync('git', ['show', `4f18360f964141783b0751fda5792629bfacae1f:${path}`], { cwd: root })
      expect(hash(current)).toBe(hash(old))
      expect(supplement(path.slice(base.length), current.toString())).toBe(current.toString())
    }
  })

  it.each([0, 1, 2])('音乐 V%s 按真实引用定位，复用封面和丰富别名不回退', (index) => {
    const source = `export type MusicInfo_V${index} = {
  music_info: RenamedMusic | null
}
type RenamedMusic = {
  id: number | string | bigint
  play_url: RenamedPlay | null
  music_diversion: MusicDiversion | null
  cover_large: SharedResource
  cover_hd: SharedResource
  avatar_large: SharedResource
}
type RenamedPlay = {
  data_size: number | null
  rich: string
}
type SharedResource = {
  height: number
  width: number
  rich: string
}
type MusicDiversion = RichDiversion | null
type RichDiversion = {
  rich: boolean
}
`
    const path = `douyin/MusicInfo/MusicInfo_V${index}.ts`
    const out = supplementDouyinMusicFields(path, source)
    expect(out).toContain('id: number | string | bigint')
    expect(out).toContain('play_url?: RenamedPlay | null')
    expect(out).toContain('data_size?: number | null')
    expect(out).toContain('music_diversion?: MusicDiversion | null')
    expect(out).toContain('type MusicDiversion = RichDiversion | null')
    expect(out).not.toContain('type MusicDiversion = {')
    expect(blockOf(out, 'SharedResource')).toBe(blockOf(source, 'SharedResource'))
    expect(out).toContain('cover_hd: SharedResource')
    expect(out).toContain('avatar_large: SharedResource')
    expect(blockOf(out, 'SharedResourceMusicCover')).toContain('height?: number')
    expect(blockOf(out, 'SharedResourceMusicCover')).toContain('rich: string')
    expect(supplementDouyinMusicFields(path, out)).toBe(out)
  })

  it('不猜不存在的音乐根引用，也不向错误、barrel、App 或跨平台路径补字段', () => {
    const source = 'export type MusicInfo_V0 = {\n  music_info: null\n}\n'
    for (const path of [
      'douyin/MusicInfo/MusicInfo_V0.ts',
      'douyin/MusicInfo/MusicInfo_Error_V0.ts',
      'douyin/MusicInfo/index.ts',
      'douyin/AppMusicInfo/AppMusicInfo_V0.ts',
      'xiaohongshu/MusicInfo/MusicInfo_V0.ts'
    ]) {
      expect(supplementDouyinMusicFields(path, source)).toBe(source)
    }
    const current = readFileSync(`${root}${base}douyin/VideoWork/VideoWork_V0.ts`, 'utf8')
    for (const path of [
      'douyin/VideoWork/VideoWork_Error_V1.ts',
      'douyin/AppVideoWork/AppVideoWork_V0.ts',
      'douyin/VideoWork/index.ts',
      'xiaohongshu/VideoWork/VideoWork_V0.ts'
    ])
      expect(supplement(path, current)).toBe(current)
  })
})
