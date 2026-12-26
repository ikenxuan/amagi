/**
 * 常驻可浏览的树：平台 → 通道或功能分组 → 端点。
 * EndpointJumper.tsx 是临时跳转入口，这里保留分组、覆盖率和缺种子提示。
 * 显式展开的路径存入 URL；搜索和通道筛选只临时展开，不改写这些路径。
 */
import { Button } from '@heroui/react/button'
import { Chip } from '@heroui/react/chip'
import { Description } from '@heroui/react/description'
import { Disclosure } from '@heroui/react/disclosure'
import { Header } from '@heroui/react/header'
import { Label } from '@heroui/react/label'
import { ListBox } from '@heroui/react/list-box'
import { SearchField } from '@heroui/react/search-field'
import { Select } from '@heroui/react/select'
import { Skeleton } from '@heroui/react/skeleton'
import { Tooltip } from '@heroui/react/tooltip'
import { Typography } from '@heroui/react/typography'
import {
  BookOpen,
  ChevronsDownUp,
  ChevronsUpDown,
  Cookie,
  Filter,
  Layers3,
  Monitor,
  Play,
  Smartphone,
  TriangleAlert,
  Video
} from 'lucide-react'
import { useMemo, useState } from 'react'

import type { EndpointInfo, PlatformInfo } from '../lib/api'
import { endpointGroups, type EndpointGroup } from '../lib/endpointGroups'
import { ACTION_CONTENT, MENU_ITEM } from '../lib/workbenchStyles'
import { MenuOption } from './MenuOption'

const SCOPES = [
  { id: 'all', label: '全部平台', description: '浏览所有平台和接口通道。', icon: Layers3, tone: 'accent' },
  { id: 'douyin/web', label: '抖音 · Web', description: '只显示抖音网页端接口。', icon: Monitor, tone: 'default' },
  { id: 'douyin/app', label: '抖音 · App', description: '只显示抖音 App 接口。', icon: Smartphone, tone: 'accent' },
  { id: 'bilibili', label: 'B站', description: '浏览哔哩哔哩的内容与用户接口。', icon: Play, tone: 'default' },
  { id: 'kuaishou', label: '快手', description: '浏览快手的作品、用户与直播接口。', icon: Video, tone: 'default' },
  { id: 'xiaohongshu', label: '小红书', description: '浏览小红书的笔记、用户与搜索接口。', icon: BookOpen, tone: 'default' }
] as const
const PLATFORM_LABELS: Record<string, string> = { douyin: '抖音', bilibili: 'B站', kuaishou: '快手', xiaohongshu: '小红书' }

export interface EndpointListProps {
  platforms: PlatformInfo[]
  selected: string | undefined
  onSelect: (platform: string, endpoint: string) => void
  /** Empty means all platforms and nested groups start collapsed. */
  expanded: readonly string[]
  onToggleExpanded: (key: string) => void
  onExpandedChange: (keys: readonly string[]) => void
  isLoading: boolean
  /** Refresh keeps the existing tree; only the first load gets skeletons. */
  isFirstLoad: boolean
}

function SeedWarning({ endpoint }: { endpoint: EndpointInfo }) {
  if (endpoint.unseeded.length === 0) return null
  return (
    <Tooltip delay={200}>
      <span title="缺少种子取值" className="shrink-0 text-warning-soft-foreground">
        <TriangleAlert size={12} aria-hidden="true" />
        <span className="sr-only">缺少种子取值</span>
      </span>
      <Tooltip.Content>
        <p className="max-w-xs">
          {endpoint.unseeded.join(' / ')} 在 corpus/seeds.json 里没有取值，无法批量录制。仍可手动填参或从集合载入参数后发送请求。
        </p>
      </Tooltip.Content>
    </Tooltip>
  )
}

function GroupEndpoints({
  group,
  platform,
  selected,
  onSelect
}: {
  group: EndpointGroup
  platform: string
  selected: string | undefined
  onSelect: EndpointListProps['onSelect']
}) {
  return (
    <ListBox
      aria-label={`${PLATFORM_LABELS[platform] ?? platform} · ${group.label}`}
      selectionMode="single"
      selectedKeys={selected === undefined ? [] : [selected]}
      onSelectionChange={(keys) => {
        const key = [...(keys as Set<string>)][0]
        const name = key?.split('/')[1]
        if (name !== undefined) onSelect(platform, name)
      }}
    >
      {group.sections.map((section) => (
        <ListBox.Section key={section.id} aria-label={section.label}>
          {group.sections.length > 1 && <Header>{section.label}</Header>}
          {section.endpoints.map((endpoint) => (
            <ListBox.Item
              key={`${platform}/${endpoint.name}`}
              id={`${platform}/${endpoint.name}`}
              textValue={`${endpoint.summary} ${endpoint.name}`}
            >
              <span className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                <span className="wb-endpoint-label flex min-w-0 flex-1 flex-col gap-0.5" title={`${endpoint.summary} · ${endpoint.name}`}>
                  <Typography slot="label" type="body-sm" weight="medium" className="truncate text-xs leading-4">
                    {endpoint.summary.replace(/^App\s+/, '') || endpoint.name}
                  </Typography>
                  <Description className="truncate font-mono text-[10px]">
                    {endpoint.name}
                    <span className="sr-only">
                      ，{endpoint.stored > 0 ? `已保存 ${endpoint.stored} 份样本` : '尚未录制样本'}
                      {endpoint.unseeded.length > 0 ? '，缺少种子取值' : ''}
                    </span>
                  </Description>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <SeedWarning endpoint={endpoint} />
                  {endpoint.stored > 0 && (
                    <Chip size="sm" variant="soft" aria-hidden="true">
                      <Chip.Label className="tabular-nums">{endpoint.stored}</Chip.Label>
                    </Chip>
                  )}
                </span>
              </span>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox.Section>
      ))}
    </ListBox>
  )
}

export const EndpointList = ({
  platforms,
  selected,
  onSelect,
  expanded,
  onToggleExpanded,
  onExpandedChange,
  isLoading,
  isFirstLoad
}: EndpointListProps) => {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [filterCollapsed, setFilterCollapsed] = useState<string[]>([])
  const needle = query.trim().toLowerCase()
  const filtering = needle !== '' || scope !== 'all'
  const filtered = useMemo(
    () =>
      platforms
        .filter((platform) => scope === 'all' || platform.platform === scope.split('/')[0])
        .map((platform) => ({
          ...platform,
          endpoints: platform.endpoints.filter(
            (endpoint) =>
              (endpoint.name.toLowerCase().includes(needle) || endpoint.summary.toLowerCase().includes(needle)) &&
              (!scope.includes('/') || (endpoint.source.includes('/app/') ? 'app' : 'web') === scope.split('/')[1])
          )
        }))
        .filter((platform) => platform.endpoints.length > 0),
    [platforms, needle, scope]
  )
  const trees = useMemo(() => filtered.map((platform) => ({ platform, groups: endpointGroups(platform) })), [filtered])
  const allKeys = useMemo(
    () => platforms.flatMap((platform) => [platform.platform, ...endpointGroups(platform).map((group) => group.id)]),
    [platforms]
  )
  const visibleKeys = trees.flatMap(({ platform, groups }) => [platform.platform, ...groups.map((group) => group.id)])
  const targetKeys = filtering ? visibleKeys : allKeys
  const isOpen = (key: string) => (filtering ? !filterCollapsed.includes(key) : expanded.includes(key))
  const toggleGroup = (key: string) => {
    if (filtering) setFilterCollapsed((current) => (current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]))
    else onToggleExpanded(key)
  }
  const allExpanded = targetKeys.length > 0 && targetKeys.every(isOpen)
  const totalShown = filtered.reduce((sum, platform) => sum + platform.endpoints.length, 0)

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="wb-directory-tools flex shrink-0 flex-col gap-1.5 px-2 pb-1.5">
        <SearchField
          className="w-full min-w-0"
          value={query}
          onChange={(value) => {
            setQuery(value)
            setFilterCollapsed([])
          }}
        >
          <Label className="sr-only">搜索端点</Label>
          <SearchField.Group className="w-full min-w-0">
            <SearchField.SearchIcon />
            <SearchField.Input className="min-w-0" placeholder="搜索端点…" autoComplete="off" spellCheck={false} />
            <SearchField.ClearButton aria-label="清空端点搜索" />
          </SearchField.Group>
        </SearchField>
        <div className="flex min-w-0 items-center gap-1">
          <Select
            className="min-w-0 flex-1"
            aria-label="筛选平台与通道"
            selectedKey={scope}
            onSelectionChange={(key) => {
              setScope(String(key))
              setFilterCollapsed([])
            }}
          >
            <Select.Trigger>
              <Filter size={14} className="shrink-0 text-muted" aria-hidden="true" />
              <Select.Value className="min-w-0 truncate">
                {({ isPlaceholder, defaultChildren, selectedText }) => (isPlaceholder ? defaultChildren : selectedText)}
              </Select.Value>
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover className="min-w-[min(19rem,calc(100vw-2rem))]">
              <ListBox>
                {SCOPES.map(({ id, label, description, icon, tone }) => (
                  <ListBox.Item className={MENU_ITEM} key={id} id={id} textValue={label}>
                    <MenuOption icon={icon} label={label} description={description} tone={tone} />
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            className={`shrink-0 ${ACTION_CONTENT}`}
            aria-label={allExpanded ? '收起全部分组' : '展开全部分组'}
            isDisabled={targetKeys.length === 0}
            onPress={() => {
              if (filtering) setFilterCollapsed(allExpanded ? visibleKeys : [])
              else onExpandedChange(allExpanded ? [] : allKeys)
            }}
          >
            {allExpanded ? <ChevronsDownUp aria-hidden="true" /> : <ChevronsUpDown aria-hidden="true" />}
          </Button>
        </div>
        {filtering && (
          <p aria-live="polite" className="px-1 text-[11px] text-muted">
            {totalShown === 0 ? '没有匹配的端点' : `匹配 ${totalShown} 个端点`}
          </p>
        )}
      </div>
      <div className="wb-directory-tree min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-1 pb-2 scrollbar">
        {isFirstLoad && (
          <>
            <div aria-hidden className="flex flex-col gap-1">
              {[0, 1, 2, 3].map((row) => (
                <Skeleton key={row} className="h-9 rounded-xl motion-reduce:animate-none" />
              ))}
            </div>
            <p aria-live="polite" className="p-2 text-xs text-muted">
              正在读端点清单…
            </p>
          </>
        )}
        {!isLoading && platforms.length === 0 && <p className="p-2 text-sm text-muted">还没读到端点清单 —— 后端可能没起。</p>}
        {trees.map(({ platform, groups }) => {
          const recorded = platform.endpoints.filter((endpoint) => endpoint.stored > 0).length
          return (
            <Disclosure
              key={platform.platform}
              isExpanded={isOpen(platform.platform)}
              onExpandedChange={() => toggleGroup(platform.platform)}
            >
              <Disclosure.Heading>
                <Button slot="trigger" variant="ghost" size="sm" fullWidth className="justify-between gap-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium">{PLATFORM_LABELS[platform.platform] ?? platform.platform}</span>
                    <span
                      className={platform.hasCookie ? 'text-success-soft-foreground' : 'text-warning-soft-foreground'}
                      title={platform.hasCookie ? '已配置 cookie' : '尚未配置 cookie'}
                    >
                      <Cookie size={12} aria-hidden="true" />
                      <span className="sr-only">{platform.hasCookie ? '已配置 cookie' : '尚未配置 cookie'}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="text-[10px] text-muted tabular-nums" title="已录制端点 / 总端点">
                      {recorded}/{platform.endpoints.length}
                    </span>
                    <Disclosure.Indicator />
                  </span>
                </Button>
              </Disclosure.Heading>
              <Disclosure.Content>
                <div className="pl-1">
                  {groups.map((group) => (
                    <Disclosure key={group.id} isExpanded={isOpen(group.id)} onExpandedChange={() => toggleGroup(group.id)}>
                      <Disclosure.Heading>
                        <Button slot="trigger" variant="ghost" size="sm" fullWidth className="justify-between gap-1.5">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {platform.platform === 'douyin' &&
                              (group.id.endsWith('/app') ? (
                                <Smartphone size={14} aria-hidden="true" />
                              ) : (
                                <Monitor size={14} aria-hidden="true" />
                              ))}
                            <span className="truncate text-xs">{group.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <span className="text-[10px] text-muted tabular-nums">
                              {group.sections.reduce((sum, section) => sum + section.endpoints.length, 0)}
                            </span>
                            <Disclosure.Indicator />
                          </span>
                        </Button>
                      </Disclosure.Heading>
                      <Disclosure.Content>
                        <GroupEndpoints group={group} platform={platform.platform} selected={selected} onSelect={onSelect} />
                      </Disclosure.Content>
                    </Disclosure>
                  ))}
                </div>
              </Disclosure.Content>
            </Disclosure>
          )
        })}
      </div>
    </div>
  )
}
