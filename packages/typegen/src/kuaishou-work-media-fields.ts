/**
 * 快手 Web 图集字段补充，依据 core 的 horizontal_atlas / vertical_atlas fixtures
 * 及手写 KsAtlasNode。顶层是 jpg，photo.ext_params 中是 webp；视频可缺图集。
 * 四份作品样本中仅一份有作者快手号，photo.kwaiId 应可缺省。
 */
const TARGET = /^kuaishou\/VideoWork\/VideoWork_V\d+\.ts$/
const declaration = (name: string) => new RegExp(`^(?:export )?type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm')

const CDN_LIST = 'Array<{ cdn?: string; [property: string]: any }>'
const ATLAS_FIELDS = Object.entries({
  cdn: 'string[]',
  cdnList: CDN_LIST,
  list: 'string[]',
  size: 'Array<{ w?: number; h?: number; [property: string]: any }>',
  music: 'string',
  musicCdnList: CDN_LIST,
  volume: 'number',
  type: 'number'
})

const missingFields = (block: string) =>
  ATLAS_FIELDS.filter(([key]) => !new RegExp(`^  ${key}\\??:`, 'm').test(block))
    .map(([key, type]) => `  ${key}?: ${type}\n`)
    .join('')

export const supplementKuaishouWorkMediaFields = (path: string, source: string): string => {
  if (!TARGET.test(path)) return source
  const rootName = path.split('/').at(-1)!.slice(0, -3)
  const root = source.match(declaration(rootName))?.[0]
  const photoName = root?.match(/^  photo\??: ([A-Za-z_]\w*)(?: \| null)?$/m)?.[1]
  if (photoName === undefined) return source
  const photo = source.match(declaration(photoName))?.[0]
  const extName = photo?.match(/^  ext_params\??: ([A-Za-z_]\w*)(?: \| null)?$/m)?.[1]

  let added = false
  let output = source.replace(declaration(photoName), (block) =>
    /^  kwaiId\??:/m.test(block) ? block.replace(/^  kwaiId:/m, '  kwaiId?:') : block.replace(/\n\}$/, '\n  kwaiId?: string\n}')
  )
  for (const [name, doc] of [
    [rootName, '图集 jpg 资源；视频和单图作品可缺省。'],
    [extName, '图集 webp 资源；精简版 Web 作品接口也从这里取图。']
  ]) {
    if (name === undefined) continue
    const owner = declaration(name)
    const block = output.match(owner)?.[0]
    if (!block) continue
    const atlas = block.match(/^  atlas\??: ([A-Za-z_]\w*)(?: \| null)?$/m)?.[1]
    if (atlas) {
      output = output.replace(declaration(atlas), (node) => node.replace(/\n\}$/, `\n${missingFields(node)}}`))
    } else if (!/^  atlas\??:/m.test(block)) {
      added = true
      output = output.replace(owner, block.replace(/\n\}$/, `\n  /** ${doc} */\n  atlas?: WorkAtlas\n}`))
    }
  }
  if (!added) return output
  return `${output.trimEnd()}\n\n// 图集资源保留原始 CDN 域名与相对路径，不下载或转换媒体。
type WorkAtlas = {
${missingFields('')}  [property: string]: any
}
`
}
