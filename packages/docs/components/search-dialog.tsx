'use client'

import { useStaticSearch } from 'fumadocs-core/search/client'
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay
} from 'fumadocs-ui/components/dialog/search'
import type { SharedProps } from 'fumadocs-ui/contexts/search'

import { withBase } from '@/lib/site'

/**
 * 静态站搜索弹窗。
 *
 * v17 移除了内置的 `type: 'static'` 搜索配置，改为在调用处使用
 * `useStaticSearch()`。索引地址仍要经过 `withBase()`，GitHub Pages 的 `/amagi`
 * 子路径部署才能正确取到构建期导出的 `/api/search` 文件。
 */
export default function StaticSearchDialog(props: SharedProps) {
  const search = useStaticSearch({ from: withBase('/api/search') })

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  )
}
