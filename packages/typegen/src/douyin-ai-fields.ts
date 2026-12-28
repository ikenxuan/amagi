/**
 * AI 原始元数据的保守后置补充；不伪造 corpus、字段值或样本计数。
 * 评论证据：作品 7717560275599626191 的“主播练了那么久…”评论。
 * 2026-12-28 修后游客同身份4HTTP实测：评论/图片is_ai_image为boolean，
 * ai_source_type为number（已见0，但不猜枚举），ai_url为uri/url_list/width/height资源对象。
 * 对应证据SHA256：2c714db460bbf917da7f9907538a69b3f11e947df779af6903761d34187c343d。
 * 非所有模式都返回，字段保持可选；作品标记与评论图片标记相互独立。
 */
const COMMENT_TARGET = /^douyin\/((?:App)?(?:Comments|CommentReplies))\/\1_V\d+\.ts$/
const WORK_TARGET =
  /^douyin\/((?:App)?(?:VideoWork|ImageAlbumWork|SlidesWork|TextWork|ParseWork|MixAweme|MusicAwemeList|UserVideoList|UserFavoriteList|UserRecommendList|Feed)|GuestMusicAwemeList)\/\1_V\d+\.ts$/
type Field = readonly [key: string, type: string, doc: string]
const COMMENT_FIELDS: readonly Field[] = [['is_ai_image', 'boolean | null', '本条评论含AI图片的原始标记；不代表作品AIGC或所有图片都是AI。']]
const IMAGE_FIELDS: readonly Field[] = [
  ['is_ai_image', 'boolean | null', '当前评论图片的原始AI标记。'],
  ['ai_source_type', 'number | null', '图片AI来源数值原值；已见0，不猜枚举，不通过存在性推断AI。'],
  ['ai_url', 'DouyinAiImageResource | null', 'AI图片资源对象，不是字符串URL；不自动下载资源。']
]
const AI_RESOURCE = `// 实测评论AI图片资源对象；不伪造corpus样本或已录制样本计数。
type DouyinAiImageResource = {
  uri: string
  url_list: string[]
  width: number
  height: number
  [property: string]: unknown
}
`
const WORK_FIELDS: readonly Field[] = [
  ['is_aigc_media', 'boolean | null', '作品级 AIGC 标记，与评论图片标记独立。'],
  ['hybrid_label', 'unknown', '作品原始平台标签；null 样本不足以确认非空结构。'],
  ['label_top_text', 'unknown', '作品顶部标签原值，不通过任意正文匹配 AI。'],
  ['cover_labels', 'unknown', '作品封面标签原值。'],
  ['video_labels', 'unknown', '作品视频标签原值。'],
  ['item_aigc_follow_shot', 'number | null', '作品AI跟拍相关数值原值；已见1，但不等于作品AIGC提示开关。'],
  ['risk_infos', 'DouyinWorkNoticeInfo | null', '作品原始提示；作者声明与平台AI标记文案来源，不通过type数字单独推断。']
]
const RISK_FIELDS: readonly Field[] = [
  ['content', 'string | null', '平台下发的提示原文；已见作者声明及作品含AI内容两种。'],
  ['warn', 'boolean | null', '平台是否显示该提示；只有明确true生效。'],
  ['type', 'number | null', '提示类型原始数字，已见44和76；不声明封闭枚举。'],
  ['risk_sink', 'boolean | null', '原始风险提示位置标记。'],
  ['vote', 'boolean | null', '原始反馈开关。'],
  ['warn_level', 'number | null', '原始提示等级。'],
  ['icon_url', 'string | null', '提示图标资源地址，可缺，不自动下载。']
]
const WORK_NOTICE_RESOURCE = `// 实测作品risk_infos：作者声明type44和平台提示type76，is_aigc_media可为false。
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
`
const declaration = (name: string): RegExp => new RegExp(`^(?:export )?type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm')
const fieldsOf = (source: string, name: string): string | undefined => source.match(declaration(name))?.[0]
const referenceOf = (block: string, field: string): string | undefined =>
  block.match(new RegExp(`^  ${field}\\??: ([A-Za-z_]\\w*)(?:\\[\\])?(?: \\| null)?$`, 'm'))?.[1]
const addFields = (block: string, fields: readonly Field[]): string => {
  let output = block
  for (const [key, type, doc] of fields) {
    const pattern = new RegExp(`^  ${key}\\??: [^\\n]+$`, 'm')
    const present = output.match(pattern)?.[0]
    if (present === undefined) output = output.replace(/\n\}$/, `\n  /** ${doc} */\n  ${key}?: ${type}\n}`)
    else if (/: unknown$/.test(present) && type !== 'unknown') output = output.replace(pattern, present.replace(/: unknown$/, `: ${type}`))
    else if (/: null$/.test(present) && type !== 'null') output = output.replace(pattern, present.replace(/: null$/, `: ${type}`))
  }
  return output
}

/** 限定成功响应和直接引用的实体；不修改用户、URL、Error 或其他平台。 */
export const supplementDouyinAiFields = (path: string, source: string): string => {
  if (!COMMENT_TARGET.test(path) && !WORK_TARGET.test(path)) return source
  const rootName = path.split('/').at(-1)!.slice(0, -3)
  const root = fieldsOf(source, rootName)
  if (!root) return source
  if (WORK_TARGET.test(path)) {
    // 兼容本轮未发布草稿名；risk_infos 是通用作品提示，不是作者AI专用字段。
    source = source.replace(/\bDouyinWorkAiRiskInfo\b/g, 'DouyinWorkNoticeInfo')
    const name = referenceOf(root, '(?:aweme_detail|aweme_list)')
    if (!name) return source
    let output = source.replace(declaration(name), (block) => (/^  aweme_id\??:/m.test(block) ? addFields(block, WORK_FIELDS) : block))
    const work = fieldsOf(output, name)
    const risk = work ? referenceOf(work, 'risk_infos') : undefined
    if (risk === 'DouyinWorkNoticeInfo' && !fieldsOf(output, risk)) output += '\n' + WORK_NOTICE_RESOURCE
    else if (risk) output = output.replace(declaration(risk), (block) => addFields(block, RISK_FIELDS))
    return output
  }
  const first = referenceOf(root, 'comments')
  if (!first) return source
  const pending = [first]
  const seen = new Set<string>()
  const images = new Set<string>()
  let output = source
  while (pending.length > 0) {
    const name = pending.shift()!
    if (seen.has(name)) continue
    seen.add(name)
    const block = fieldsOf(output, name)
    if (!block || !/^  cid\??:/m.test(block)) continue
    const reply = referenceOf(block, 'reply_comment')
    if (reply) pending.push(reply)
    const image = referenceOf(block, 'image_list')
    if (image) images.add(image)
    output = output.replace(declaration(name), addFields(block, COMMENT_FIELDS))
  }
  for (const name of images) {
    output = output.replace(declaration(name), (block) =>
      /^  (?:origin_url|medium_url|thumb_url|download_url)\??:/m.test(block) ? addFields(block, IMAGE_FIELDS) : block
    )
  }
  if (/^  ai_url\??: DouyinAiImageResource(?: \| null)?$/m.test(output) && !fieldsOf(output, 'DouyinAiImageResource'))
    output += '\n' + AI_RESOURCE
  return output
}
