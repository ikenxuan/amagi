// 自动生成，手改无意义 —— 由 packages/typegen 从 corpus 样本派生，重新生成会覆盖。
// 要改类型请改样本（corpus）或改生成器，然后重新跑生成。
//
// 文件名里的 `_V<n>` 是**同一判别式取值下的形状序号，不是 API 版本号**：
// 只有当同一判别式取值下仍然存在无法合并的形状差异时才 +1。
//
// 证据：3 份响应（amagi 7.0.0-beta.11）。参数与说明在 corpus/douyin/appShareCarrierParse.requests.json 里
//   code_info
//   code_info  匿名兑换长文章口令，保留规则完整匹配片段；item_id=7580675484447558953
//   code_info  匿名游客的分享口令

/** 匿名兑换分享口令的原始响应；作品 ID 从 data.schema 读取。 */
export type AppShareCarrierParse_V0 = {
  data: Data
  extra: Extra
  /** 平台状态码；SDK 排除风控及请求错误后，0 且 schema 缺省、null 或空串时返回 NOT_FOUND（当前载体未匹配）。 */
  status_code: number
  [property: string]: any
}

type Data = {
  activity_info: string
  popup_cover: string
  /** 抖音跳转 schema；长文章的作品 ID 位于 item_id 查询参数，按字符串读取。 */
  schema: string
  /** 分享场景；长文章返回 long_article。 */
  share_scene: string
  /** 上游返回的分享者资料。 */
  share_user_info: ShareUserInfo
  [property: string]: any
}

type ShareUserInfo = {
  avatar: Avatar
  nick_name?: string
  sec_uid: string
  user_id: string
  [property: string]: any
}

type Avatar = {
  uri?: string
  url_list?: string[]
  [property: string]: any
}

type Extra = {
  logid: string
  now: number
  [property: string]: any
}
