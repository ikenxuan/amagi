import { Button } from '@heroui/react/button'
import { DropdownRoot as Dropdown, DropdownPopover, DropdownMenu, DropdownItem } from '@heroui/react/dropdown'
import { ChevronDown, ListVideo, RotateCcw } from 'lucide-react'

import { ACTION_CONTENT, MENU_ITEM } from '../lib/workbenchStyles'
import { MenuOption } from './MenuOption'

/** 菜单独立加载，Menu 与子菜单逻辑不进入首屏包。 */
export function RequestOptions({
  formId,
  busy,
  computed,
  combinations,
  unseeded,
  onBatch
}: {
  formId: string
  busy: boolean
  computed: boolean
  combinations: number
  unseeded: readonly string[]
  onBatch: () => void
}) {
  return (
    <Dropdown>
      <Button className={`max-[399px]:px-1.5 ${ACTION_CONTENT}`} size="sm" variant="tertiary" aria-label="请求更多操作">
        更多 <ChevronDown size={14} aria-hidden="true" />
      </Button>
      <DropdownPopover placement="bottom end" className="w-[min(22rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)]">
        <DropdownMenu aria-label="请求更多操作">
          <DropdownItem
            className={MENU_ITEM}
            id="reset"
            textValue="重置参数"
            isDisabled={busy}
            onAction={() => (document.getElementById(formId) as HTMLFormElement | null)?.reset()}
          >
            <MenuOption icon={RotateCcw} label="重置参数" description="将参数表单恢复到当前载入组的初始值。" />
          </DropdownItem>
          {!computed && combinations > 1 && (
            <DropdownItem
              className={MENU_ITEM}
              id="batch"
              textValue={`连录 ${combinations} 种组合`}
              isDisabled={busy || unseeded.length > 0}
              onAction={onBatch}
            >
              <MenuOption
                icon={ListVideo}
                label={`连录 ${combinations} 种组合`}
                description={
                  unseeded.length > 0 ? `请先补齐这些参数的种子：${unseeded.join('、')}` : '依次采集种子和可选参数组合，在最近请求中审核。'
                }
                tone="accent"
              />
            </DropdownItem>
          )}
        </DropdownMenu>
      </DropdownPopover>
    </Dropdown>
  )
}
