// 自动生成，手改无意义 —— 由 packages/typegen 从 corpus 样本派生，重新生成会覆盖。
// 要改类型请改样本（corpus）或改生成器，然后重新跑生成。
//
// 文件名里的 `_V<n>` 是**同一判别式取值下的形状序号，不是 API 版本号**：
// 只有当同一判别式取值下仍然存在无法合并的形状差异时才 +1。
//
// 证据：1 份响应（amagi 7.0.0-beta.11）。参数与说明在 corpus/douyin/appShareSettings.requests.json 里
//   无参数  匿名获取官方分享口令规则，无需签名服务或 Cookie

/** 匿名获取的 App 分享口令匹配规则。 */
export type AppShareSettings_V0 = {
  /** 服务端下发的正则表达式；向 shareCarrierParse 传完整匹配片段，含实际匹配的分隔符。 */
  command_patterns: string[]
  disabled_share_entries: null
  extra: Extra
  log_pb: LogPb
  martian_text: string
  muted_share_platforms: null
  red_packet_command_patterns: string[]
  share_actions: null
  share_gif_platforms: null
  share_platforms: null
  /** 平台状态码；0 表示成功。 */
  status_code: number
  [property: string]: any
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
