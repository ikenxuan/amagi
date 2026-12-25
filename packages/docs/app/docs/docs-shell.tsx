'use client'

import type { Root as PageTreeRoot } from 'fumadocs-core/page-tree'
import { SidebarTabsDropdown } from 'fumadocs-ui/components/sidebar/tabs/dropdown'
import type { BaseLayoutProps, LayoutTab, LinkItemType } from 'fumadocs-ui/layouts/shared'
import { DocsLayout } from 'fumadocs-ui/layouts/spacious'
import { Archive, BookOpen, Bot, Code2, History } from 'lucide-react'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * 版本下拉：使用 v17 自带的 `SidebarTabsDropdown`（Base UI Popover），
 * 当前版本按路径推断，菜单在两个版本的使用文档之间切换。
 *
 * 标签里的「预览版 / 正式版」由 `isPreview` 决定，而它源自
 * `packages/core/package.json` 的版本号（见 `lib/version.ts`）—— 这三处标签
 * 从前是硬编码的，是 BUG-5「站上写 v7、`amagi.version` 读 6」的一部分。
 */
function VersionMenu({ isPreview }: { isPreview: boolean }) {
  const pathname = usePathname()
  const isV6 = pathname.startsWith('/docs/v6')

  const v7Label = isPreview ? 'v7 文档（预览版）' : 'v7 文档（正式版）'
  const v6Label = isPreview ? 'v6 文档（正式版）' : 'v6 文档（旧版）'
  const versions: LayoutTab[] = [
    {
      title: v7Label,
      description: isPreview ? '当前主版本' : '当前版本',
      url: isV6 ? '/docs/v7/usage' : pathname,
      icon: <BookOpen className="size-4" />
    },
    {
      title: v6Label,
      description: isPreview ? '稳定版本' : '旧版',
      url: isV6 ? pathname : '/docs/v6/usage',
      icon: <Archive className="size-4" />
    }
  ]

  return <SidebarTabsDropdown className="w-full" options={versions} placeholder="选择版本" />
}

/** v7 的板块 Tabs（与 v6 各自独立，避免标题重复的六个 Tab） */
const V7_TABS: LayoutTab[] = [
  {
    title: '使用文档',
    description: '安装、SDK 与 HTTP 服务',
    url: '/docs/v7/usage',
    icon: <BookOpen className="size-4" />
  },
  {
    title: '开发者文档',
    description: '项目架构与新增接口流程',
    url: '/docs/v7/dev',
    icon: <Code2 className="size-4" />
  },
  {
    title: '发布说明',
    description: 'v7 各版本的新增、修复与破坏性变更',
    url: '/docs/v7/changelog',
    icon: <History className="size-4" />
  },
  {
    title: 'AI 代理',
    description: 'Agent Skills、LLMs.txt 与 WebMCP',
    url: '/docs/v7/ai',
    icon: <Bot className="size-4" />
  }
]

/** v6 的板块 Tabs（v6 没有独立的 AI 板块，多一个变更日志） */
const V6_TABS: LayoutTab[] = [
  {
    title: '使用文档',
    description: '安装、SDK 与 HTTP 服务',
    url: '/docs/v6/usage',
    icon: <BookOpen className="size-4" />
  },
  {
    title: '开发者文档',
    description: 'v6 口径的项目架构与接口流程',
    url: '/docs/v6/dev',
    icon: <Code2 className="size-4" />
  },
  {
    title: '变更日志',
    description: 'v6 各版本的行为变化',
    url: '/docs/v6/changelog',
    icon: <History className="size-4" />
  }
]

/**
 * Spacious 布局外壳：
 * - 板块 Tabs 由 Spacious 原生下拉承载；
 * - 版本切换挂在侧边栏的自定义链接项，桌面侧栏与移动抽屉共用同一入口；
 * - Tabs 按 当前路径的版本 计算（v7 / v6 各自一套，见上方常量）；
 * - 侧边栏内容由页面树里各板块自己的 `root: true` 决定（usage / dev / changelog /
 *   ai 七个根，v7 的 changelog 对外叫「发布说明」），每个 Tab 只看到自己板块的条目；
 * - 侧边栏已在 meta 里用 `...folder` 提取 + `---[图标]分隔符---` 平铺成一层分区，
 *   条目全部带图标。唯一例外是 OpenAPI 那 59 页端点，它们留在折叠目录里 ——
 *   这三条约定由 `scripts/check-sidebar.mjs` 钉住（图标缺失 / 名字拼错 /
 *   分区嵌套 / 非豁免目录出现折叠，四类退化本来一个都不报错）。
 */
export function DocsShell({
  tree,
  base,
  isPreview,
  children
}: {
  tree: PageTreeRoot
  base: BaseLayoutProps
  /** v7 是否仍是预览态（主版本未到 7，或带预发布后缀），版本下拉的标签由它决定 */
  isPreview: boolean
  children: ReactNode
}) {
  const pathname = usePathname()
  const links: LinkItemType[] = [
    {
      type: 'custom',
      on: 'menu',
      children: <VersionMenu isPreview={isPreview} />
    },
    ...(base.links ?? [])
  ]

  return (
    <DocsLayout {...base} links={links} tabs={pathname.startsWith('/docs/v6') ? V6_TABS : V7_TABS} tree={tree}>
      {children}
    </DocsLayout>
  )
}
