import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { PlatformInfo } from '../shared/contract'

const modulePath = '../src/components/EndpointList'
const { EndpointList } = (await import(modulePath)) as { EndpointList: (props: Record<string, unknown>) => ReactNode }
const platforms: PlatformInfo[] = [
  {
    platform: 'douyin',
    hasCookie: false,
    endpoints: [
      {
        name: 'appVideoWork',
        summary: 'App 视频作品详情',
        source: 'douyin/app/endpoints/videoWork.ts',
        schema: {},
        seeds: {},
        stored: 2,
        combinations: 1,
        unseeded: ['aweme_id'],
        computed: false
      }
    ]
  }
]
const render = (expanded: string[]) =>
  renderToStaticMarkup(
    createElement(EndpointList, {
      platforms,
      expanded,
      selected: 'douyin/appVideoWork',
      isLoading: false,
      isFirstLoad: false,
      onSelect: () => {},
      onToggleExpanded: () => {},
      onExpandedChange: () => {}
    })
  )

describe('目录展开状态与端点语义', () => {
  it('空 URL 状态下所有平台与二级分组默认收起', () => {
    const html = render([])
    expect(html).not.toContain('aria-expanded="true"')
    expect(html).toContain('展开全部分组')
    expect(html).toContain('搜索端点')
  })

  it('平台和通道独立展开，支持恢复一整条路径', () => {
    expect(render(['douyin']).match(/aria-expanded="true"/g)).toHaveLength(1)
    const html = render(['douyin', 'douyin/app'])
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(2)
    expect(html).toContain('收起全部分组')
    expect(html).toContain('aria-selected="true"')
    expect(html).toContain('已保存 2 份样本')
    expect(html).toContain('缺少种子取值')
    expect(html).toContain('data-slot="label"')
    expect(html).toContain('data-slot="description"')
  })
})
