// 自动生成，手改无意义 —— 由 packages/typegen 从 corpus 样本派生，重新生成会覆盖。
// 要改类型请改样本（corpus）或改生成器，然后重新跑生成。
//
// 文件名里的 `_V<n>` 是**同一判别式取值下的形状序号，不是 API 版本号**：
// 只有当同一判别式取值下仍然存在无法合并的形状差异时才 +1。
//
// 证据：4 份响应（amagi 6.6.0 / 7.0.0-beta.11）。参数与说明在 corpus/douyin/musicInfo.requests.json 里
//   music_id
//   music_id  PGC音乐，无用户sec_uid
//   music_id  变体1
//   music_id  默认值，id_str

export type MusicInfo_V0 = {
  detail_page_labels: null
  disable_music_activity_setting: boolean
  extra: Extra
  feature_data: { [property: string]: any }
  follow_shoot_buttons: null
  high_upload_ratio: number
  log_pb: LogPb
  lora_model_ids: null
  msg: string
  music_activity_resource_infos: MusicActivityResourceInfo[] | null
  music_info: MusicInfo | null
  rec_list: unknown[]
  related_effects: null
  related_musics: null
  small_banner: unknown[]
  status_code: number
  trends_infos: null
  [property: string]: any
  fs_karaoke?: MusicFsKaraoke
  unified_music_group?: MusicUnifiedGroup
  use_cell_music_caption?: boolean
  use_same_action?: string
  luna_visible?: boolean
  luna_red_heart_playlist_id?: number | string
}

type Extra = {
  fatal_item_ids: unknown[]
  logid: string
  now: number
  [property: string]: any
}

type LogPb = {
  impr_id: string
  [property: string]: any
}

type MusicInfo = {
  album: string
  artist_user_infos: null
  artists: unknown[]
  audition_duration: number
  author: string
  author_deleted: boolean
  author_position: null
  author_status?: number
  avatar_large?: AvatarLarge
  avatar_medium?: AvatarLarge
  avatar_thumb?: AvatarLarge
  binded_challenge_id: number
  can_background_play: boolean
  collect_stat: number
  cover_hd: AvatarLarge
  cover_large: MusicCoverResource
  cover_medium: MusicCoverResource
  cover_thumb: MusicCoverResource
  dmv_auto_show: boolean
  dsp_status: number
  duration: number
  end_time: number
  external_song_info: unknown[]
  extra: string
  id: number | string
  id_str: string
  is_audio_url_with_cookie: boolean
  is_commerce_music: boolean
  is_del_video: boolean
  is_matched_metadata: boolean
  is_original: boolean
  is_original_sound: boolean
  is_pgc: boolean
  is_restricted: boolean
  is_video_self_see: boolean
  luna_info: LunaInfo
  lyric_short_position: null
  material_use_count: number
  mid: string
  music_caption_url?: string
  music_chart_ranks: null
  music_collect_count: number
  music_cover_atmosphere_color_value: string
  music_status: number
  musician_user_infos: null
  mute_share: boolean
  offline_desc: string
  original_musician_display_name?: string
  owner_handle: string
  owner_id?: string
  owner_nickname: string
  pgc_music_type: number
  play_url?: PlayUrl
  position: null
  prevent_download: boolean
  prevent_item_download_status: number
  preview_end_time: number
  preview_start_time: number
  reason_type: number
  redirect: boolean
  schema_url: string
  search_impr: SearchImpr
  sec_uid?: string
  share_info: ShareInfo
  shoot_duration: number
  show_origin_clip: boolean
  source_platform: number
  start_time: number
  status: number
  tag_list: null
  talent_hashtag_name_list: null
  title: string
  trend_music_start_time: number
  unshelve_countries: null
  user_count: number
  video_duration: number
  [property: string]: any
  diversion_code?: number
  music_diversion?: MusicDiversion
  luna_song?: MusicLunaSong
  matched_song?: MusicMatchedSong
  matched_pgc_sound?: MusicMatchedPgcSound
  song?: MusicSong
  music_image_beats?: MusicImageBeats
  strong_beat_url?: MusicResource
  unified_music_group?: MusicUnifiedGroup
}

type AvatarLarge = {
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: any
}

type LunaInfo = {
  is_luna_user: boolean
  [property: string]: any
  has_copyright?: boolean
  is_favorite?: boolean
  mapping_song_id?: number | string
  mapping_song_id_str?: string
}

type PlayUrl = {
  height: number
  uri: string
  url_key: string
  url_list: string[]
  width: number
  [property: string]: any
  data_size?: number
}

type SearchImpr = {
  entity_id: string
  [property: string]: any
}

type ShareInfo = {
  bool_persist: number
  share_desc: string
  share_desc_info: string
  share_quote: string
  share_signature_desc: string
  share_signature_url: string
  share_title: string
  share_title_myself: string
  share_title_other: string
  share_url: string
  share_weibo_desc: string
  [property: string]: any
}

// 完整移动详情的音乐封面可缺尺寸；头像与 cover_hd 保持原声明。
type MusicCoverResource = {
  height?: number
  uri: string
  url_list: string[]
  width?: number
  [property: string]: any
}

type MusicDiversion = {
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

type MusicLunaSong = {
  luna_copyright: boolean
  luna_song_id: number | string
  luna_song_id_str: string
  [property: string]: unknown
}

type MusicDiversionColor = {
  key: string
  value: string
  [property: string]: unknown
}

type MusicDiversionAuthor = {
  author: string
  secret_id?: string
  sign?: string
  uid?: number | string
  [property: string]: unknown
}

type MusicFsKaraoke = {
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

type MusicActivityResourceInfo = {
  configuration_id: string
  configuration_type: string
  icon: string
  link: string
  skip_frequency_control: boolean
  [property: string]: unknown
}

type MusicUnifiedGroup = {
  author?: string
  medium_cover_url?: MusicDiversionResource
  song_id?: number | string
  title?: string
  [property: string]: unknown
}

type MusicMatchedSong = {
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

type MusicMatchedPgcSound = {
  author: string
  cover_medium: MusicResource
  id: number | string
  mixed_author: string
  mixed_title: string
  title: string
  [property: string]: unknown
}

type MusicSong = {
  artists: unknown[] | null
  chorus_v3_infos: unknown[] | null
  id: number | string
  id_str: string
  [property: string]: unknown
}

type MusicImageBeats = {
  music_image_beats_url: MusicResource
  [property: string]: unknown
}

type MusicResource = {
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: unknown
}

type MusicDiversionResource = {
  uri: string
  url_list: string[]
  [property: string]: unknown
}
