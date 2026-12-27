/**
 * 作品原始发布时间与地区字段的保守补充。
 * create_time 是作品 Unix 秒数；ip_attribution/city/region 来自作品节点。
 * 只补成功作品，不转换地区、不取作者/评论同名字段，不改变已录制样本计数。
 */
const TARGET =
  /^douyin\/((?:App)?(?:VideoWork|ImageAlbumWork|SlidesWork|TextWork|ParseWork|MixAweme|MusicAwemeList|UserVideoList|UserFavoriteList|UserRecommendList|Feed)|GuestMusicAwemeList)\/\1_V\d+\.ts$/
const FIELDS = [
  ['create_time', 'number', '作品发布时间，Unix 时间戳（秒）；不是作者或评论时间。'],
  ['ip_attribution', 'string', '作品 IP 属地原始文本；不是作者属地，地区转换由插件处理。'],
  ['city', 'string', '作品发布地原始代码；可为国内行政代码或 GeoNames ID，不是中文城市名。'],
  ['region', 'string', '作品原始国家/地区代码；不是客户端请求 region，不转换为地区名称。']
] as const

export const supplementDouyinWorkPublicationFields = (path: string, source: string): string => {
  if (!TARGET.test(path)) return source
  const rootName = path.split('/').at(-1)!.slice(0, -3)
  const root = source.match(new RegExp(`^export type ${rootName} = \\{\\n[\\s\\S]*?^\\}`, 'm'))?.[0]
  if (root === undefined) return source
  const reference = root.match(/^  (?:aweme_detail|aweme_list)\??: ([A-Za-z_]\w*)(?:\[\])?(?: \| null)?$/m)?.[1]
  if (reference === undefined) return source
  const declaration = new RegExp(`^type ${reference} = \\{\\n[\\s\\S]*?^\\}`, 'm')
  return source.replace(declaration, (block) => {
    // 相同类型名可能是别的实体；没有作品 ID 就不猜它是作品。
    if (!/^  aweme_id\??:/m.test(block)) return block
    let updated = block
    for (const [key, type, doc] of FIELDS) {
      const field = new RegExp(`^  ${key}\\??: [^\\n]+$`, 'm')
      const present = updated.match(field)?.[0]
      if (present === undefined) updated = updated.replace(/\n\}$/, `\n  /** ${doc} */\n  ${key}?: ${type}\n}`)
      else if (!updated.includes(`/** ${doc} */\n${present}`)) updated = updated.replace(field, `  /** ${doc} */\n${present}`)
    }
    return updated
  })
}
