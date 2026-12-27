import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { MusicInfo_V0 } from '../../response-types/src/generated/douyin/MusicInfo/MusicInfo_V0'
import { supplementDouyinMusicFields } from '../src/douyin-music-fields'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const path = 'douyin/MusicInfo/MusicInfo_V0.ts'
const file = `packages/response-types/src/generated/${path}`
const baseline = '4f18360f964141783b0751fda5792629bfacae1f'
const profileKeys = [
  'author_status',
  'avatar_large',
  'avatar_medium',
  'avatar_thumb',
  'original_musician_display_name',
  'owner_id',
  'sec_uid'
] as const

describe('最新PGC可缺用户资料与旧移动补充同时保留', () => {
  it('实际最新生成文件保留PGC可选字段，并补已证可缺播放地址与长ID', () => {
    const current = readFileSync(root + file, 'utf8')
    const before = execFileSync('git', ['show', `${baseline}:${file}`], { cwd: root, encoding: 'utf8' })
    expect(current).toBe(supplementDouyinMusicFields(path, before))
    for (const key of profileKeys) expect(current).toMatch(new RegExp(`^  ${key}\\?:`, 'm'))
    expect(current).toContain('play_url?: PlayUrl')
    expect(current).toContain('id: number | string')
    expect(current).toContain('PGC音乐，无用户sec_uid')
    expect(current).toContain('证据：4 份响应')
  })
  it('全部成功Vn套规则仍不把新PGC可缺字段变成必填', () => {
    const before = execFileSync('git', ['show', `${baseline}:${file}`], { cwd: root, encoding: 'utf8' })
    for (const index of [0, 1, 2]) {
      const source = before.replace('export type MusicInfo_V0', `export type MusicInfo_V${index}`)
      const out = supplementDouyinMusicFields(`douyin/MusicInfo/MusicInfo_V${index}.ts`, source)
      for (const key of profileKeys) expect(out).toMatch(new RegExp(`^  ${key}\\?:`, 'm'))
      expect(supplementDouyinMusicFields(`douyin/MusicInfo/MusicInfo_V${index}.ts`, out)).toBe(out)
    }
  })
})

type Expect<T extends true> = T
type Optional<T, K extends keyof T> = {} extends Pick<T, K> ? true : false
type Music = NonNullable<MusicInfo_V0['music_info']>
export type PgcAndMobileContracts = [
  Expect<Optional<Music, 'author_status'>>,
  Expect<Optional<Music, 'avatar_large'>>,
  Expect<Optional<Music, 'avatar_medium'>>,
  Expect<Optional<Music, 'avatar_thumb'>>,
  Expect<Optional<Music, 'original_musician_display_name'>>,
  Expect<Optional<Music, 'owner_id'>>,
  Expect<Optional<Music, 'sec_uid'>>,
  Expect<Optional<Music, 'play_url'>>,
  Expect<string extends Music['id'] ? true : false>,
  Expect<number extends Music['id'] ? true : false>,
  Expect<Optional<NonNullable<Music['avatar_large']>, 'height'> extends false ? true : false>
]
