/**
 * 完整移动 Web 详情的实测字段补充，不录入伪造 corpus、不改变响应别名/样本计数。
 * 发布属地为作品 ip_attribution/city（不是作者）；图片日常可有 images。
 * 图集7715663111840524175的贴字在images内；第6张静图无video，前5张带video。
 * 仅 Web 成功作品模型，已有更丰富类型保留。不推导动态枚举或媒体可访问性。
 */
const TARGET = /^douyin\/(VideoWork|ImageAlbumWork|SlidesWork|TextWork|ParseWork|MixAweme)\/\1_V\d+\.ts$/
const declaration = (name: string) => new RegExp(`^type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm')
const STICKER_TYPES = `// 作品/图片级贴字：仅JSON结构，不渲染、不下载媒体。
type WorkInteractionSticker = {
  image_index?: number
  tag_interaction?: WorkStickerTag | null
  track_info?: string
  [property: string]: unknown
}
type WorkStickerTag = {
  title?: string
  custom_tag?: { name?: string } | null
  [property: string]: unknown
}
`
const IMAGE_TYPES = `// 图片日常的数组形态；仅资源地址，不把零时长顶层video当视频内容。
type WorkImage = {
  uri: string
  url_list: string[]
  width: number
  height: number
  download_url_list?: string[]
  clip_type?: number
  interaction_stickers?: WorkInteractionSticker[] | null
  [property: string]: unknown
}
`

export const supplementDouyinWorkFields = (path: string, source: string): string => {
  if (!TARGET.test(path)) return source
  const workName = path.startsWith('douyin/MixAweme/') ? 'AwemeList' : 'AwemeDetail'
  const work = source.match(declaration(workName))?.[0]
  if (work === undefined) return source
  let stickers = false
  let images = false
  let out = source.replace(declaration(workName), (block) => {
    let updated = block
    for (const key of ['ip_attribution', 'city']) {
      if (!new RegExp(`^  ${key}\\??:`, 'm').test(updated)) updated = updated.replace(/\n\}$/, `\n  ${key}?: string\n}`)
    }
    updated = updated.replace(/^  interaction_stickers: null$/m, () => {
      stickers = true
      return '  interaction_stickers: WorkInteractionSticker[] | null'
    })
    updated = updated.replace(/^  images: null$/m, () => {
      images = true
      stickers = true
      return '  images: WorkImage[] | null'
    })
    return updated
  })
  const imageName = work.match(/^  images: (\w+)\[\](?: \| null)?$/m)?.[1]
  if (imageName !== undefined)
    out = out.replace(declaration(imageName), (block) => {
      let updated = block.replace(/^  video:/m, '  video?:')
      if (!/^  interaction_stickers\??:/m.test(updated)) {
        stickers = true
        updated = updated.replace(/\n\}$/, '\n  interaction_stickers?: WorkInteractionSticker[] | null\n}')
      }
      return updated
    })
  if (stickers && !declaration('WorkInteractionSticker').test(out)) out += `\n${STICKER_TYPES}`
  if (images && !declaration('WorkImage').test(out)) out += `\n${IMAGE_TYPES}`
  return out
}
