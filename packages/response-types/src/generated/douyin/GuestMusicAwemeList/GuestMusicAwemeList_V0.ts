// 自动生成，手改无意义 —— 由 packages/typegen 从 corpus 样本派生，重新生成会覆盖。
// 要改类型请改样本（corpus）或改生成器，然后重新跑生成。
//
// 文件名里的 `_V<n>` 是**同一判别式取值下的形状序号，不是 API 版本号**：
// 只有当同一判别式取值下仍然存在无法合并的形状差异时才 +1。
//
// 证据：2 份响应（amagi 6.6.0）。参数与说明在 corpus/douyin/guestMusicAwemeList.requests.json 里
//   music_id
//   music_id / number  变体0

export type GuestMusicAwemeList_V0 = {
  aweme_list: AwemeList[]
  cursor: number
  extra: Extra
  has_more: boolean
  status_code: number
  [property: string]: any
}

type AwemeList = {
  aweme_id: string
  aweme_type: number
  cha_list: null
  chapter_bar_color: null
  chapter_list: null
  comment_list: null
  common_labels: null
  desc: string
  geofencing: null
  image_infos: null
  images: null
  img_bitrate: null
  interaction_stickers: null
  label_top_text: unknown
  long_video: null
  promotions: null
  statistics: Statistics
  text_extra: null
  video: Video
  video_labels: unknown
  video_text: null
  [property: string]: any
  /** 作品发布时间，Unix 时间戳（秒）；不是作者或评论时间。 */
  create_time?: number
  /** 作品 IP 属地原始文本；不是作者属地，地区转换由插件处理。 */
  ip_attribution?: string
  /** 作品发布地原始代码；可为国内行政代码或 GeoNames ID，不是中文城市名。 */
  city?: string
  /** 作品原始国家/地区代码；不是客户端请求 region，不转换为地区名称。 */
  region?: string
  /** 作品级 AIGC 标记，与评论图片标记独立。 */
  is_aigc_media?: boolean | null
  /** 作品原始平台标签；null 样本不足以确认非空结构。 */
  hybrid_label?: unknown
  /** 作品封面标签原值。 */
  cover_labels?: unknown
  /** 作品 AI 相关原始字段，不推断其枚举含义。 */
  item_aigc_follow_shot?: number | null
  /** 作品原始提示；作者声明与平台AI标记文案来源，不通过type数字单独推断。 */
  risk_infos?: DouyinWorkNoticeInfo | null
}

type Statistics = {
  aweme_id: string
  comment_count: number
  digg_count: number
  forward_count: number
  play_count: number
  share_count: number
  [property: string]: any
}

type Video = {
  big_thumbs: null
  bit_rate: null
  cover: Cover
  duration: number
  height: number
  play_addr: Cover
  width: number
  [property: string]: any
}

type Cover = {
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: any
}

type Extra = {
  logid: string
  now: number
  [property: string]: any
}

// 实测作品risk_infos：作者声明type44和平台提示type76，is_aigc_media可为false。
type DouyinWorkNoticeInfo = {
  content?: string | null
  warn?: boolean | null
  type?: number | null
  risk_sink?: boolean | null
  vote?: boolean | null
  warn_level?: number | null
  icon_url?: string | null
  [property: string]: unknown
}
