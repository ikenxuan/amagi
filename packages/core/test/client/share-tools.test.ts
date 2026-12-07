import {
  extractDouyinWorkId,
  matchDouyinShareCommands,
  parseDouyinArticleContent,
  parseDouyinYydsCommand,
  resolveDouyinShareInput,
  resolveDouyinWork,
  tools
} from 'amagi/index'
import * as douyinUtilsExports from 'amagi/platforms/douyin/utils'
import { describe, expect, it } from 'vitest'

describe('抖音分享与文章 helper 的正式公共入口', () => {
  it('包根、utils 具名导出与 tools 分组共用同一实现', () => {
    for (const helper of [
      extractDouyinWorkId,
      matchDouyinShareCommands,
      parseDouyinYydsCommand,
      resolveDouyinShareInput,
      parseDouyinArticleContent
    ])
      expect(typeof helper).toBe('function')
    expect(douyinUtilsExports.extractDouyinWorkId).toBe(extractDouyinWorkId)
    expect(douyinUtilsExports.matchDouyinShareCommands).toBe(matchDouyinShareCommands)
    expect(douyinUtilsExports.parseDouyinYydsCommand).toBe(parseDouyinYydsCommand)
    expect(douyinUtilsExports.resolveDouyinShareInput).toBe(resolveDouyinShareInput)
    expect(douyinUtilsExports.parseDouyinArticleContent).toBe(parseDouyinArticleContent)
    expect(douyinUtilsExports.resolveDouyinWork).toBe(resolveDouyinWork)
    expect(tools.douyin.resolveWork).toBe(resolveDouyinWork)
    expect(tools.douyin.extractWorkId).toBe(extractDouyinWorkId)
    expect(tools.douyin.matchShareCommands).toBe(matchDouyinShareCommands)
    expect(tools.douyin.parseYydsCommand).toBe(parseDouyinYydsCommand)
    expect(tools.douyin.resolveShareInput).toBe(resolveDouyinShareInput)
    expect(tools.douyin.parseArticleContent).toBe(parseDouyinArticleContent)
  })

  it('正式分组保持长 ID 和文章缺省语义，不隐式加载作品或媒体', async () => {
    expect(tools.douyin.extractWorkId('https://www.douyin.com/video/7715663111840524175')).toBe('7715663111840524175')
    expect(await tools.douyin.resolveShareInput('7715663111840524175')).toEqual({
      id: '7715663111840524175',
      source: 'id'
    })
    expect(tools.douyin.parseArticleContent('{"markdown":"正文","has_more":false}')).toEqual({
      markdown: '正文',
      long_article_abstract: null,
      has_more: false
    })
  })
})
