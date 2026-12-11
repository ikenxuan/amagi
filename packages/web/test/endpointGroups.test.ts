import { describe, expect, it } from 'vitest'

import type { EndpointInfo, PlatformInfo } from '../shared/contract'
import { endpointGroups } from '../src/lib/endpointGroups'

const endpoint = (name: string, source = `platform/endpoints/${name}.ts`): EndpointInfo => ({
  name,
  source,
  summary: name,
  schema: {},
  seeds: {},
  stored: 0,
  combinations: 1,
  unseeded: [],
  computed: false
})
const platform = (name: string, endpoints: EndpointInfo[]): PlatformInfo => ({ platform: name, endpoints, hasCookie: false })

describe('端点目录分组', () => {
  it('按来源区分抖音 Web 和 App，包括名字没有 app 前缀的 App 端点', () => {
    const groups = endpointGroups(
      platform('douyin', [
        endpoint('videoWork', 'douyin/web/endpoints/videoWork.ts'),
        endpoint('appVideoWork', 'douyin/app/endpoints/videoWork.ts'),
        endpoint('emojiResourceMeta', 'douyin/app/endpoints/emojiResourceGuest.ts'),
        endpoint('guestMusicInfo', 'douyin/web/endpoints/guest/musicInfo.ts')
      ])
    )
    expect(groups.map((group) => group.id)).toEqual(['douyin/web', 'douyin/app'])
    expect(groups[0]?.sections.flatMap((section) => section.endpoints.map((entry) => entry.name))).toEqual(['videoWork', 'guestMusicInfo'])
    expect(groups[1]?.sections.flatMap((section) => section.endpoints.map((entry) => entry.name))).toEqual([
      'appVideoWork',
      'emojiResourceMeta'
    ])
  })

  it('归纳相关接口，直播和登录账号不会误分到普通用户组', () => {
    const groups = endpointGroups(
      platform('bilibili', [
        endpoint('videoInfo'),
        endpoint('videoStream'),
        endpoint('comments'),
        endpoint('commentReplies'),
        endpoint('userCard'),
        endpoint('userLiveStatus'),
        endpoint('loginUserProfile'),
        endpoint('articleInfo'),
        endpoint('articleContent'),
        endpoint('avToBv'),
        endpoint('futureEndpoint')
      ])
    )
    const of = (id: string) =>
      groups.find((group) => group.id === `bilibili/${id}`)?.sections.flatMap((section) => section.endpoints.map((entry) => entry.name))
    expect(of('content')).toEqual(['videoInfo', 'videoStream'])
    expect(of('comments')).toEqual(['comments', 'commentReplies'])
    expect(of('users')).toEqual(['userCard'])
    expect(of('live')).toEqual(['userLiveStatus'])
    expect(of('auth')).toEqual(['loginUserProfile'])
    expect(of('articles')).toEqual(['articleInfo', 'articleContent'])
    expect(of('tools')).toEqual(['avToBv'])
    expect(of('other')).toEqual(['futureEndpoint'])
  })

  it('复合名称按实际功能分类，聚合解析作品与图片文字也归作品', () => {
    const groups = endpointGroups(
      platform('douyin', [
        endpoint('parseWork'),
        endpoint('slidesWork'),
        endpoint('textWork'),
        endpoint('imageAlbumWork'),
        endpoint('videoDanmaku'),
        endpoint('noteComments'),
        endpoint('subComments'),
        endpoint('dynamicEmojiList')
      ])
    )
    const of = (id: string) => groups[0]?.sections.find((section) => section.id === id)?.endpoints.map((entry) => entry.name)
    expect(of('content')).toEqual(['parseWork', 'slidesWork', 'textWork', 'imageAlbumWork'])
    expect(of('comments')).toEqual(['videoDanmaku', 'noteComments', 'subComments'])
    expect(of('emoji')).toEqual(['dynamicEmojiList'])
  })

  it('没有重复或漏项，不修改原数组，也不渲染空分组', () => {
    const entries = ['appShareCarrierParse', 'appShareSettings', 'appCommandTrans', 'appSearch', 'appComments'].map((name) =>
      endpoint(name, `douyin/app/endpoints/${name}.ts`)
    )
    const before = entries.map((entry) => entry.name)
    const groups = endpointGroups(platform('douyin', entries))
    expect(groups.map((group) => group.id)).toEqual(['douyin/app'])
    const names = groups.flatMap((group) => group.sections.flatMap((section) => section.endpoints.map((entry) => entry.name)))
    expect(names.toSorted()).toEqual(before.toSorted())
    expect(new Set(names).size).toBe(entries.length)
    expect(entries.map((entry) => entry.name)).toEqual(before)
    expect(groups[0]?.sections.find((section) => section.id === 'sharing')?.endpoints.map((entry) => entry.name)).toEqual(
      before.slice(0, 3)
    )
    expect(endpointGroups(platform('douyin', []))).toEqual([])
  })
})
