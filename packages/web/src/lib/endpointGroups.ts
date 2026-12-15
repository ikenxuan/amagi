import type { EndpointInfo, PlatformInfo } from '../../shared/contract'

export interface EndpointSection {
  id: string
  label: string
  endpoints: EndpointInfo[]
}

export interface EndpointGroup {
  id: string
  label: string
  sections: EndpointSection[]
}

const CATEGORIES = [
  ['content', '作品与动态', /^(video|note|feed|homeFeed|slide|mix|dynamic|image|text|parseWork)/],
  ['comments', '评论与弹幕', /comment|danmaku/i],
  ['users', '用户与主页', /^(user|uploader|following|follower)/],
  ['search', '搜索与推荐词', /^(search|suggest)/],
  ['live', '直播', /live/i],
  ['music', '音乐', /^music/],
  ['sharing', '分享与口令', /^(share|command|shortUrl)/],
  ['emoji', '表情资源', /emoji|emotion|sticker/i],
  ['auth', '登录与验证', /^(login|qrcode|captcha|validateCaptcha|refreshCookie)/],
  ['bangumi', '番剧', /^bangumi/],
  ['articles', '文章与专栏', /^article/],
  ['tools', '编号转换', /^(avToBv|bvToAv)$/],
  ['other', '其他接口', /./]
] as const

const categoryOf = (endpoint: EndpointInfo): (typeof CATEGORIES)[number] => {
  const name = endpoint.name.replace(/^(app|guest)(?=[A-Z])/, '').replace(/^./, (letter) => letter.toLowerCase())
  // Prefer the specific function in compound names such as userLiveStatus and videoDanmaku.
  for (const id of ['live', 'auth', 'comments', 'emoji']) {
    const category = CATEGORIES.find((entry) => entry[0] === id)!
    if (category[2].test(name)) return category
  }
  return CATEGORIES.find((entry) => entry[2].test(name)) ?? CATEGORIES[CATEGORIES.length - 1]!
}

const sectionsOf = (endpoints: EndpointInfo[]): EndpointSection[] => {
  const sections = new Map<string, EndpointSection>()
  for (const endpoint of endpoints) {
    const [id, label] = categoryOf(endpoint)
    const section = sections.get(id) ?? { id, label, endpoints: [] }
    section.endpoints.push(endpoint)
    sections.set(id, section)
  }
  return CATEGORIES.flatMap(([id]) => (sections.has(id) ? [sections.get(id)!] : []))
}

/** Channel comes from the registry source, including App endpoints without an `app` name prefix. */
export const endpointGroups = (platform: PlatformInfo): EndpointGroup[] => {
  if (platform.platform === 'douyin') {
    return (['web', 'app'] as const).flatMap((channel) => {
      const sections = sectionsOf(platform.endpoints.filter((endpoint) => endpoint.source.includes('/app/') === (channel === 'app')))
      return sections.length === 0 ? [] : [{ id: `douyin/${channel}`, label: channel === 'app' ? 'App 接口' : 'Web 接口', sections }]
    })
  }
  return sectionsOf(platform.endpoints).map((section) => ({
    id: `${platform.platform}/${section.id}`,
    label: section.label,
    sections: [section]
  }))
}
