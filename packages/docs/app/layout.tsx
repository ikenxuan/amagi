import { defineTranslations } from 'fumadocs-core/i18n'
import { gitChangelogTranslations, zhCN } from 'fumadocs-page-history/i18n'
import { i18nProvider } from 'fumadocs-ui/i18n'
import { RootProvider } from 'fumadocs-ui/provider/next'

import './global.css'
import type { Metadata } from 'next'
import localFont from 'next/font/local'

import StaticSearchDialog from '@/components/search-dialog'
import { WebMCP } from '@/components/webmcp'
import { siteUrl } from '@/lib/site'

const translations = defineTranslations().extend(gitChangelogTranslations()).preset(zhCN())

/**
 * 站点字体 Inter：本地自托管（`next/font/local`），不用 `next/font/google`。
 * 后者在 `next build` 期要去 fonts.googleapis.com 下载 Inter，连不上就是致命
 * build error（本机在代理后连不上；CI 能连）。收进仓库后构建不碰外网、离线可跑、更快。
 *
 * woff2 是 latin 子集的可变字重（一个文件覆盖 `100 900`），取自
 * `@fontsource-variable/inter@5.3.0` 复制进 `app/fonts/`。更新：重装该包 → 重新复制 → 移除。
 * Inter 不含 CJK，中文照旧走系统 fallback（与原 `subsets: ['latin']` 一致）。
 */
const inter = localFont({
  src: [
    { path: './fonts/inter-latin-wght-normal.woff2', style: 'normal', weight: '100 900' },
    { path: './fonts/inter-latin-wght-italic.woff2', style: 'italic', weight: '100 900' }
  ],
  display: 'swap'
})

/**
 * 站点根地址。
 *
 * 不设 `metadataBase` 时 Next 会退回 `http://localhost:3000` 并对每张 og 图打一行
 * 警告 —— 生产环境里 `openGraph.images` 就都指向 localhost，社交预览取不到图。
 * Vercel 的预览部署用它自己给的域名，正式环境用固定域名。
 * 推导规则在 `lib/source.ts` 的 `siteUrl`（llms.txt 也用它拼绝对链接），
 * 这里只是转成 `metadataBase` 要的 URL 对象。
 */
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: '@ikenxuan/amagi 文档',
    template: '%s | @ikenxuan/amagi'
  },
  description: '抖音、B站、快手、小红书 Web 端相关数据接口的 Node.js 封装与服务',
  keywords: ['douyin', 'bilibili', 'kuaishou', 'xiaohongshu', 'api', 'nodejs']
}

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="zh-CN" className={inter.className} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        {/* 静态站：搜索索引是构建期导出的一个文件，浏览器下下来自己算。
            v17 改为显式传入使用 `useStaticSearch()` 的弹窗组件。 */}
        <RootProvider i18n={i18nProvider(translations)} search={{ SearchDialog: StaticSearchDialog }}>
          <WebMCP />
          {children}
        </RootProvider>
      </body>
    </html>
  )
}
