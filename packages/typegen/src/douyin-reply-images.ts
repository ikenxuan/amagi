/**
 * 二级评论图片的显式证据补充（非 corpus 样本，不参与形状合并或样本计数）。
 *
 * 实测作品 7713485319828411882、父 CID 7713576785611572027 的二级 CID
 * 7714564170880107283：text 为空，image_list 有两张、origin URI 不同。
 * 每张都有 origin_url / crop_url / medium_url / download_url；资源有数值尺寸、
 * 字符串 uri 和 string[] url_list。新样本二级 CID 7715812012727550779：
 * 普通 Web 有 thumb_url，移动/App 无；所有模式均缺 download_url，两者均可选。
 *
 * App 回复、Web 回复及 Web 一级列表内嵌回复采用同一补充契约。只放宽既有 null，
 * 不伪造录制样本；将来 corpus 真正录到数组时，以生成器从样本推导的形状为准。
 */

const TARGETS = new Map([
  ['douyin/AppCommentReplies/AppCommentReplies_V0.ts', 'Comment'],
  ['douyin/CommentReplies/CommentReplies_V0.ts', 'Comment'],
  ['douyin/Comments/Comments_V0.ts', 'ReplyComment']
])

const IMAGE_TYPES = `// 证据补充：二级 CID 7714564170880107283 的两张图片（非 corpus 样本）。
// 普通 Web 二级可返回 thumb_url；移动/App 可缺 thumb_url、download_url。
type ReplyCommentImage = {
  crop_url: ReplyCommentImageResource
  download_url?: ReplyCommentImageResource
  medium_url: ReplyCommentImageResource
  origin_url: ReplyCommentImageResource
  thumb_url?: ReplyCommentImageResource
}

type ReplyCommentImageResource = {
  height: number
  uri: string
  url_list: string[]
  width: number
}
`

/**
 * 纯函数：限定路径 + 本地评论类型 + 严格 null 字段，其他字节原样保留。
 * 依赖本生成器「每个属性一行、类型结束大括号顶格」的输出契约，不是任意 TS 改写器。
 * 再次应用时字段已非 null，原样返回；已有任何数组（包括空样本推导的 unknown[]）也不覆盖。
 */
export const supplementDouyinReplyImages = (path: string, source: string): string => {
  const owner = TARGETS.get(path)
  if (owner === undefined) return source
  const declaration = new RegExp(`^type ${owner} = \\{\\n[\\s\\S]*?^\\}`, 'm')
  let changed = false
  const supplemented = source.replace(declaration, (block) => {
    const updated = block.replace(/^  image_list: null$/m, '  image_list: ReplyCommentImage[] | null')
    changed = updated !== block
    return updated
  })
  return changed ? `${supplemented}\n${IMAGE_TYPES}` : source
}
