import { AlertDialog } from '@heroui/react/alert-dialog'
import { Button } from '@heroui/react/button'
import { Chip } from '@heroui/react/chip'
import { Drawer } from '@heroui/react/drawer'
import {
  DropdownRoot as Dropdown,
  DropdownPopover,
  DropdownMenu,
  DropdownItem,
  DropdownSection,
} from '@heroui/react/dropdown'
import { Header } from '@heroui/react/header'
import { Label } from '@heroui/react/label'
import { ListBox } from '@heroui/react/list-box'
import { Select } from '@heroui/react/select'
import { Separator } from '@heroui/react/separator'
import { ToggleButton } from '@heroui/react/toggle-button'
import { ToggleButtonGroup } from '@heroui/react/toggle-button-group'
import { useLockFn } from 'ahooks'
import {
  ChevronDown,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  FileCode2,
  FileDiff,
  FileJson,
  GitFork,
  Inbox,
  Layers2,
  Save,
  Share2,
  Trash2
} from 'lucide-react'
import { useState } from 'react'

import {
  ACTION_CONTENT,
  DANGER_MENU_ITEM,
  MENU_ITEM,
  REVIEW_PANEL,
  REVIEW_HEADING,
  EMPTY_STATE,
  EMPTY_SYMBOL,
  DETAIL_DIALOG,
  DETAIL_BODY,
  WORKBENCH_FOOTER
} from '../lib/workbenchStyles'
import { DetailDrawer } from './DetailDrawer'
import { MenuOption } from './MenuOption'
import { copyableOf, copyToClipboard, ShareParamsForm } from './Result'
import type { SamplePaneProps } from './SamplePane'

export function WorkbenchReview({
  outcome,
  payloadView,
  saved = false,
  consumed,
  retryable = false,
  settled,
  endpointLabel,
  busy,
  stored,
  computed,
  generateLoading,
  generateLabel = '生成类型',
  onGenerate,
  onSaveOnly,
  onDiscard,
  onStore,
  onDirectionChange,
  onShapeChoiceChange
}: SamplePaneProps) {
  const [shareOpen, setShareOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const generate = useLockFn(async () => {
    await onGenerate()
  })
  const save = useLockFn(async () => {
    await onSaveOnly?.()
  })
  const discard = useLockFn(async () => {
    await onDiscard()
    setDiscardOpen(false)
  })
  const share = useLockFn(async (label: string) => {
    await onStore({ mode: 'sample-and-params', label })
  })
  const canReview = outcome?.pendingId !== undefined && !saved && (!consumed || retryable)
  const canGenerate = !computed && (canReview || saved)
  const copies = outcome === undefined ? [] : copyableOf(outcome, payloadView)
  const changes = outcome?.breaking ?? []
  const shape = (outcome?.shapeIndex ?? 0) === 0 ? 'merge' : 'separate'
  const state = saved ? (consumed ? '已生成' : '已入库') : consumed ? '已丢弃' : canReview ? '待审核' : computed ? '本地计算' : '不可入库'
  return (
    <section className={REVIEW_PANEL} aria-label="样本审核">
      <header className={REVIEW_HEADING} title={endpointLabel}>
        <h2 className="flex items-center gap-1.5">
          <ClipboardCheck size={14} className="text-muted" aria-hidden="true" />
          当前样本
        </h2>
        {outcome && (
          <Chip size="sm" variant="soft" color={saved ? 'success' : canReview ? 'accent' : 'default'}>
            <Chip.Label>{state}</Chip.Label>
          </Chip>
        )}
      </header>
      <div className="wb-review-scroll flex min-h-0 min-w-0 flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-1 pb-4 scrollbar [&>*]:shrink-0">
        {outcome === undefined ? (
          <div className={EMPTY_STATE}>
            <span className={EMPTY_SYMBOL} aria-hidden="true">
              <Inbox size={20} aria-hidden="true" />
            </span>
            <p>等待一份响应</p>
            <small>获取数据后，在这里审核、保存和生成类型。</small>
          </div>
        ) : (
          <>
            {canReview && (
              <>
                <div className="wb-review-field flex flex-col gap-2 text-xs">
                  <span id="wb-direction-label" className="leading-5">
                    响应方向
                  </span>
                  <ToggleButtonGroup
                    className="w-full"
                    aria-labelledby="wb-direction-label"
                    selectionMode="single"
                    disallowEmptySelection
                    size="sm"
                    isDisabled={busy}
                    selectedKeys={[outcome.direction ?? 'success']}
                    onSelectionChange={(keys) => {
                      const key = [...keys][0]
                      if (key === 'success' || key === 'error') void onDirectionChange(key)
                    }}
                  >
                    <ToggleButton id="success" className={`flex-1 ${ACTION_CONTENT}`}>
                      <CircleCheck size={13} aria-hidden="true" />
                      成功响应
                    </ToggleButton>
                    <ToggleButton id="error" className={`flex-1 ${ACTION_CONTENT}`}>
                      <CircleAlert size={13} aria-hidden="true" />
                      错误响应
                    </ToggleButton>
                  </ToggleButtonGroup>
                </div>
                {!computed && (
                  <Select
                    className="gap-2"
                    aria-label="样本保存形状"
                    selectedKey={shape}
                    isDisabled={busy}
                    onSelectionChange={(key) => {
                      if ((key === 'merge' || key === 'separate') && key !== shape) onShapeChoiceChange(key)
                    }}
                  >
                    <Label className="text-xs leading-5">保存到</Label>
                    <Select.Trigger>
                      <Select.Value className="min-w-0 truncate">
                        {({ isPlaceholder, defaultChildren, selectedText }) => (isPlaceholder ? defaultChildren : selectedText)}
                      </Select.Value>
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item className={MENU_ITEM} id="merge" textValue="现有形状 · V0">
                          <MenuOption icon={Layers2} label="现有形状 · V0" description="与已有样本合并，补充默认响应类型。" tone="accent" />
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                        <ListBox.Item
                          className={MENU_ITEM}
                          id="separate"
                          textValue={`独立形状${outcome.nextShapeIndex === undefined ? '' : ` · V${outcome.nextShapeIndex}`}`}
                        >
                          <MenuOption
                            icon={GitFork}
                            label={`独立形状${outcome.nextShapeIndex === undefined ? '' : ` · V${outcome.nextShapeIndex}`}`}
                            description="保留独立的响应结构，生成新的类型版本。"
                            tone="accent"
                          />
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                )}
              </>
            )}
            <div className="wb-sample-facts flex items-center justify-between gap-2 text-[11px] text-muted">
              <span>已入库样本</span>
              <strong className="font-medium text-foreground tabular-nums">{stored} 份</strong>
            </div>
            {outcome.shapeChanged === false && canReview && (
              <p className="text-[11px] leading-[1.7] text-muted wrap-anywhere">与已有样本结构一致，可选择丢弃。</p>
            )}
            {!canReview && !saved && (
              <p className="text-[11px] leading-[1.7] text-muted wrap-anywhere">
                {computed ? '本地计算结果无需录制样本。' : consumed ? '这份样本已丢弃，可重新采集。' : '这份响应无法保存，请查看诊断详情。'}
              </p>
            )}
            <div className="wb-diagnostic-row flex items-center justify-between gap-2 text-[11px]">
              {changes.length > 0 && <span className="min-w-0 text-danger-soft-foreground">{changes.length} 项类型变更需注意</span>}
              <DetailDrawer label="诊断详情" title="本次响应诊断" tone={changes.length > 0 ? 'danger-soft' : 'tertiary'}>
                <section>
                  <h3>入库判定</h3>
                  <p>{outcome.verdict.reason}</p>
                  {outcome.message && <p>{outcome.message}</p>}
                </section>
                {changes.length > 0 && (
                  <section>
                    <h3>类型变更（{changes.length}）</h3>
                    <ul>
                      {changes.map((change, index) => (
                        <li key={index}>{change}</li>
                      ))}
                    </ul>
                  </section>
                )}
                {settled && (
                  <section>
                    <h3>操作回执</h3>
                    <p>{settled}</p>
                  </section>
                )}
                {outcome.scrub && (
                  <section>
                    <h3>脱敏处理</h3>
                    <p>已替换 {outcome.scrub.replacements} 处敏感内容。</p>
                    <ul>
                      {outcome.scrub.suspects.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </section>
                )}
                {!!outcome.payloadTrimmed?.length && (
                  <section>
                    <h3>样本裁剪</h3>
                    <ul>
                      {outcome.payloadTrimmed.map((item) => (
                        <li key={item.path}>
                          {item.path || '根数组'}：{item.from} → {item.to}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </DetailDrawer>
            </div>
            {retryable && (
              <p className="text-[11px] leading-[1.7] text-warning wrap-anywhere">样本已保存，但参数共享未完成。打开更多操作重试。</p>
            )}
          </>
        )}
      </div>
      {outcome && (
        <footer className={`wb-review-footer flex min-w-0 items-center gap-2 bg-surface px-3 ${WORKBENCH_FOOTER}`}>
          {canGenerate && (
            <Button
              className={`min-w-0 flex-1 px-3 ${ACTION_CONTENT}`}
              size="sm"
              aria-label={generateLabel}
              isPending={generateLoading}
              isDisabled={busy}
              onPress={() => void generate()}
            >
              <FileCode2 size={14} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{generateLabel}</span>
            </Button>
          )}
          {(copies.length > 0 || canReview) && (
            <Dropdown>
              <Button
                className={`${canGenerate ? 'shrink-0' : 'min-w-0 flex-1'} px-2.5 ${ACTION_CONTENT}`}
                size="sm"
                variant="secondary"
                aria-label="样本更多操作"
              >
                更多操作 <ChevronDown size={13} aria-hidden="true" />
              </Button>
              <DropdownPopover placement="top end" className="w-[min(22rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)]">
                <DropdownMenu aria-label="样本更多操作">
                  {canReview && (onSaveOnly !== undefined || endpointLabel) && (
                    <DropdownSection>
                      <Header>保存与共享</Header>
                      {onSaveOnly && (
                        <DropdownItem
                          className={MENU_ITEM}
                          id="save-only"
                          textValue="仅保存样本"
                          isDisabled={busy}
                          onAction={() => void save()}
                        >
                          <MenuOption icon={Save} label="仅保存样本" description="将这份响应入库，稍后再生成类型。" tone="success" />
                        </DropdownItem>
                      )}
                      {endpointLabel && (
                        <DropdownItem
                          className={MENU_ITEM}
                          id="share"
                          textValue="保存并共享参数"
                          isDisabled={busy}
                          onAction={() => setShareOpen(true)}
                        >
                          <MenuOption
                            icon={Share2}
                            label="保存并共享参数"
                            description="同时保存样本和请求参数，方便再次载入。"
                            tone="accent"
                          />
                        </DropdownItem>
                      )}
                    </DropdownSection>
                  )}
                  {copies.length > 0 && (
                    <DropdownSection>
                      <Header>复制数据</Header>
                      {copies.map((action) => (
                        <DropdownItem
                          className={MENU_ITEM}
                          key={action.id}
                          id={action.id}
                          textValue={action.id === 'copy-payload' ? '复制 JSON' : '复制 diff'}
                          onAction={() => void copyToClipboard(action)}
                        >
                          <MenuOption
                            icon={action.id === 'copy-payload' ? FileJson : FileDiff}
                            label={action.id === 'copy-payload' ? '复制 JSON' : '复制 diff'}
                            description={action.id === 'copy-payload' ? '复制当前查看的响应内容。' : '复制本次响应与已有类型的差异。'}
                          />
                        </DropdownItem>
                      ))}
                    </DropdownSection>
                  )}
                  {canReview && (
                    <>
                      {(copies.length > 0 || onSaveOnly !== undefined || endpointLabel) && <Separator />}
                      <DropdownItem
                        className={DANGER_MENU_ITEM}
                        id="discard"
                        textValue="丢弃这份样本"
                        isDisabled={busy}
                        variant="danger"
                        onAction={() => setDiscardOpen(true)}
                      >
                        <MenuOption icon={Trash2} label="丢弃这份样本" description="移除待审核样本，操作前需要确认。" tone="danger" />
                      </DropdownItem>
                    </>
                  )}
                </DropdownMenu>
              </DropdownPopover>
            </Dropdown>
          )}
        </footer>
      )}
      <Drawer.Backdrop isOpen={shareOpen} onOpenChange={setShareOpen}>
        <Drawer.Content placement="right">
          <Drawer.Dialog className={DETAIL_DIALOG}>
            <Drawer.CloseTrigger aria-label="关闭参数共享" />
            <Drawer.Header>
              <Drawer.Heading>保存并共享参数</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className={DETAIL_BODY}>
              {endpointLabel && (
                <ShareParamsForm expanded endpointLabel={endpointLabel} busy={busy || !canReview} onKeep={(label) => share(label)} />
              )}
              {saved && <p role="status">参数与样本已保存。</p>}
            </Drawer.Body>
            <Drawer.Footer>
              <Button variant="secondary" onPress={() => setShareOpen(false)}>
                关闭
              </Button>
            </Drawer.Footer>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
      <AlertDialog.Backdrop isOpen={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>丢弃这份样本？</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>这份待定样本会被移除，已入库的样本和类型文件不受影响。</AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" onPress={() => setDiscardOpen(false)}>
                保留样本
              </Button>
              <Button variant="danger" isDisabled={busy} onPress={() => void discard()}>
                确认丢弃
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </section>
  )
}
