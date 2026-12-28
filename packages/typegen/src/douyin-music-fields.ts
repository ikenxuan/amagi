/**
 * Web 音乐全部成功 Vn 的已证字段补充，不录伪造 corpus、不改变别名或样本计数。
 * 仅 MusicInfo / MusicAwemeList 成功产物；详情的 play_url 在既有 5 首音乐中有 3 首缺失。
 * 大整数只在 safe JSON 中见字符串，保守保留 number | string，不声称 wire 为 string。
 * 仅缺键/严格 null/缺省标记作补充，已有更丰富声明与辅助类型保留。
 */
const TARGET = /^douyin\/(MusicInfo|MusicAwemeList)\/(\1_V\d+)\.ts$/

/** 只面向生成器「属性单行、闭括号顶格」格式，不是通用 TS 改写器。 */
const declaration = (name: string) => new RegExp(`^(?:export )?type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm')
const declaredType = (name: string) => new RegExp(`^(?:export )?type ${name} =`, 'm')
const optional = (block: string, keys: readonly string[]) =>
  keys.reduce((text, key) => text.replace(new RegExp(`^  ${key}:`, 'm'), `  ${key}?:`), block)
const addMissing = (block: string, fields: Readonly<Record<string, string>>) => {
  const missing = Object.entries(fields).filter(([key]) => !new RegExp(`^  ${key}\\??:`, 'm').test(block))
  return missing.length === 0 ? block : block.replace(/\n\}$/, missing.map(([key, type]) => `\n  ${key}?: ${type}`).join('') + '\n}')
}
const referencedType = (block: string | undefined, key: string) =>
  block?.match(new RegExp(`^  ${key}\\??: (\\w+)(?:\\[\\])?(?: \\| null)?$`, 'm'))?.[1]
const structuredFields = (block: string, fields: Readonly<Record<string, string>>) =>
  addMissing(
    Object.entries(fields).reduce(
      (text, [key, type]) => text.replace(new RegExp(`^(  ${key}\\??:) null$`, 'm'), `$1 ${type} | null`),
      block
    ),
    fields
  )
const safeIntegerId = (block: string, key: string) =>
  block.replace(new RegExp(`^(  ${key}\\??:) (?:number|string)$`, 'm'), '$1 number | string')

const SUPPLEMENT_TYPES: Readonly<Record<string, string>> = {
  MusicDiversion: `type MusicDiversion = {
  author: string
  cover_medium: MusicDiversionResource
  hit_strategy: number
  hit_strategy_v2: number
  luna_song_id: number | string
  middle_page_color: MusicDiversionColor[] | null
  title: string
  collect_status?: number
  is_same?: boolean
  luna_author_info?: MusicDiversionAuthor
  scene?: number
  show_head?: boolean
  [property: string]: unknown
}
`,
  MusicLunaSong: `type MusicLunaSong = {
  luna_copyright: boolean
  luna_song_id: number | string
  luna_song_id_str: string
  [property: string]: unknown
}
`,
  MusicDiversionColor: `type MusicDiversionColor = {
  key: string
  value: string
  [property: string]: unknown
}
`,
  MusicDiversionAuthor: `type MusicDiversionAuthor = {
  author: string
  secret_id?: string
  sign?: string
  uid?: number | string
  [property: string]: unknown
}
`,
  MusicPlayResource: `type MusicPlayResource = {
  height: number
  uri: string
  url_key: string
  url_list: string[]
  width: number
  data_size?: number
  [property: string]: unknown
}
`,
  MusicFsKaraoke: `type MusicFsKaraoke = {
  can_karaoke: boolean
  deny_reason?: string
  karaoke_schema?: string
  karaoke_song_id?: string
  karaoke_song_name?: string
  music_caption_type?: string
  music_caption_url?: string
  song_url?: string
  [property: string]: unknown
}
`,
  MusicActivityResourceInfo: `type MusicActivityResourceInfo = {
  configuration_id: string
  configuration_type: string
  icon: string
  link: string
  skip_frequency_control: boolean
  [property: string]: unknown
}
`,
  MusicUnifiedGroup: `type MusicUnifiedGroup = {
  author?: string
  medium_cover_url?: MusicDiversionResource
  song_id?: number | string
  title?: string
  [property: string]: unknown
}
`,
  MusicMatchedSong: `type MusicMatchedSong = {
  author: string
  cover_medium: MusicResource
  dsp_name: string
  full_clip_id: string
  group_id: number | string
  h5_url: string
  id: number | string
  source_id: number | string
  title: string
  [property: string]: unknown
}
`,
  MusicMatchedPgcSound: `type MusicMatchedPgcSound = {
  author: string
  cover_medium: MusicResource
  id: number | string
  mixed_author: string
  mixed_title: string
  title: string
  [property: string]: unknown
}
`,
  MusicSong: `type MusicSong = {
  artists: unknown[] | null
  chorus_v3_infos: unknown[] | null
  id: number | string
  id_str: string
  [property: string]: unknown
}
`,
  MusicImageBeats: `type MusicImageBeats = {
  music_image_beats_url: MusicResource
  [property: string]: unknown
}
`,
  MusicResource: `type MusicResource = {
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: unknown
}
`,
  MusicDiversionResource: `type MusicDiversionResource = {
  uri: string
  url_list: string[]
  [property: string]: unknown
}
`
}

export const supplementDouyinMusicFields = (path: string, source: string): string => {
  const target = path.match(TARGET)
  if (target === null) return source
  const detail = target[1] === 'MusicInfo'
  const rootName = target[2]!
  const root = source.match(declaration(rootName))?.[0]
  const item = detail ? root : source.match(declaration(referencedType(root, 'aweme_list') ?? ''))?.[0]
  const musicName = referencedType(item, detail ? 'music_info' : 'music')
  if (musicName === undefined) return source
  const music = source.match(declaration(musicName))?.[0]
  if (music === undefined) return source

  let out = source.replace(declaration(musicName), (block) => {
    const updated = safeIntegerId(optional(block, ['play_url']), 'id')
    return detail
      ? structuredFields(
          optional(updated, [
            'music_diversion',
            'luna_song',
            'diversion_code',
            'music_image_beats',
            'strong_beat_url',
            'matched_song',
            'matched_pgc_sound',
            'song',
            'unified_music_group'
          ]),
          {
            diversion_code: 'number',
            music_diversion: 'MusicDiversion',
            luna_song: 'MusicLunaSong',
            matched_song: 'MusicMatchedSong',
            matched_pgc_sound: 'MusicMatchedPgcSound',
            song: 'MusicSong',
            music_image_beats: 'MusicImageBeats',
            strong_beat_url: 'MusicResource',
            unified_music_group: 'MusicUnifiedGroup'
          }
        )
      : updated
  })
  const play = referencedType(music, 'play_url')
  if (play !== undefined)
    out = out.replace(declaration(play), (block) => addMissing(optional(block, ['data_size']), { data_size: 'number' }))
  out = out.replace(declaration(musicName), (block) => structuredFields(block, { play_url: 'MusicPlayResource' }))

  if (detail) {
    out = out.replace(declaration(rootName), (block) =>
      structuredFields(
        optional(block, [
          'fs_karaoke',
          'unified_music_group',
          'use_cell_music_caption',
          'use_same_action',
          'luna_visible',
          'luna_red_heart_playlist_id'
        ]),
        {
          music_activity_resource_infos: 'MusicActivityResourceInfo[]',
          fs_karaoke: 'MusicFsKaraoke',
          unified_music_group: 'MusicUnifiedGroup',
          use_cell_music_caption: 'boolean',
          use_same_action: 'string',
          luna_visible: 'boolean',
          luna_red_heart_playlist_id: 'number | string'
        }
      )
    )
    const luna = referencedType(music, 'luna_info')
    if (luna !== undefined)
      out = out.replace(declaration(luna), (block) =>
        addMissing(optional(block, ['has_copyright', 'is_favorite', 'mapping_song_id', 'mapping_song_id_str']), {
          has_copyright: 'boolean',
          is_favorite: 'boolean',
          mapping_song_id: 'number | string',
          mapping_song_id_str: 'string'
        })
      )

    // 三种音乐封面与头像/cover_hd 常被生成器去重成同名类型。
    // 克隆其已有声明再放宽尺寸，只重接音乐的这三个属性，绝不改共享原型。
    for (const key of ['cover_large', 'cover_medium', 'cover_thumb']) {
      const cover = referencedType(music, key)
      if (cover === undefined) continue
      const block = source.match(declaration(cover))?.[0]
      if (block === undefined || !/^  (?:height|width):/m.test(block)) continue
      const name = cover === 'AvatarLarge' ? 'MusicCoverResource' : `${cover}MusicCover`
      if (!declaredType(name).test(out)) {
        const clone = optional(block, ['height', 'width']).replace(/^(?:export )?type \w+/, `type ${name}`)
        out += `\n// 完整移动详情的音乐封面可缺尺寸；头像与 cover_hd 保持原声明。\n${clone}\n`
      }
      out = out.replace(declaration(musicName), (text) =>
        text.replace(new RegExp(`^(  ${key}\\??:) ${cover}( \\| null)?$`, 'm'), `$1 ${name}$2`)
      )
    }
  }
  for (const [name, definition] of Object.entries(SUPPLEMENT_TYPES)) {
    if (!declaredType(name).test(out) && new RegExp(`^  \\w+\\??: [^\\n]*\\b${name}\\b`, 'm').test(out)) out += `\n${definition}`
  }
  return out
}
