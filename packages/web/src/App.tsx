/**
 * 请求单列滚动，响应及保存与类型结果位于可拖拽的底部面板。
 * 请求队列、服务端待定样本与 URL 选择状态由本组件统一管理。
 * 生成前显式保存当前样本；生成只读取已入库样本，保留其他待审核响应。
 */

import { Breadcrumbs } from '@heroui/react/breadcrumbs'
import { Button } from '@heroui/react/button'
import { Chip } from '@heroui/react/chip'
import { Kbd } from '@heroui/react/kbd'
import { Popover } from '@heroui/react/popover'
import { Surface } from '@heroui/react/surface'
import { toast, Toast } from '@heroui/react/toast'
import { Tooltip } from '@heroui/react/tooltip'
import { Typography } from '@heroui/react/typography'
import { useKeyPress, useRequest } from 'ahooks'
import { PanelLeftClose, PanelLeftOpen, Settings2, X } from 'lucide-react'
import { useListData } from 'react-aria-components'
import { lazy, Suspense, useState } from 'react'

import { DetailDrawer } from './components/DetailDrawer'
import { EndpointJumper } from './components/EndpointJumper'
import { EndpointList } from './components/EndpointList'
import { HistoryList } from './components/HistoryList'
import { RequestPane } from './components/RequestPane'
import { copyToClipboard, type PayloadView } from './components/Result'
import { ResultPane } from './components/ResultPane'
import type { ShapeChoice } from './components/SamplePane'
import { ThemeSwitch } from './components/ThemeSwitch'
import { WorkbenchLayout } from './components/WorkbenchLayout'
import {
  type CookiesResult,
  discardSample,
  fetchCookies,
  fetchEndpoints,
  generateTypes,
  type JsonValue,
  recordBatch,
  recordOne,
  type RecordOutcome,
  type ResponseDirection,
  saveCookies,
  setResponseDirection,
  setSampleShape,
  type StoreOptions,
  storeSample
} from './lib/api'
import { GENERATE_TOAST_KEY, generateCopyText, warningSummaryLine } from './lib/generateNotice'
import { PANE, PANE_BODY, PANE_HEAD, PANE_TITLE } from './lib/pane'
import { storeNotice } from './lib/storeNotice'
import { useUrlFlag, useUrlParam, useUrlSet } from './lib/urlState'
import { useWorkbenchNarrow } from './lib/viewport'
import { canGenerateAfterStore } from './lib/workbench'
import { ACTION_CONTENT } from './lib/workbenchStyles'

/**
 * cookie 抽屉。「触发钮族」四块之一 —— 触发按钮住在 lazy 组件里、无条件渲染，chunk 随
 * 宿主首帧就拉（这里是顶栏）；同族的还有 `SplitLayout`（≥64rem 那一档，`PaneShell.tsx`）、
 * 「请求」栏里的集合抽屉与「结果」栏里的仓库抽屉。真正「没点开就不下载」的只剩仓库抽屉
 * 里那两块面板（开抽屉 + 选中那一页才拉）；`JsonViewer` 是有结果之后才拉（「响应」是
 * 默认页）。这七处 lazy 钉的都是同一笔账：一块都不许有静态 import（`lazy.test.ts`），
 * `Table` 那 104 KB 不进入口包（入口预算只剩四万字节）。
 *
 * `lazy()` 要 default 导出，而这个组件是命名导出（测试直接 import 它），所以 `.then` 转一手。
 */
const CookieDrawer = lazy(() => import('./components/CookieDrawer').then((module) => ({ default: module.CookieDrawer })))
const SamplePane = lazy(() => import('./components/WorkbenchReview').then((module) => ({ default: module.WorkbenchReview })))
const WorkbenchInspector = lazy(() => import('./components/WorkbenchInspector').then((module) => ({ default: module.WorkbenchInspector })))

const ReviewFallback = () => (
  <section className="flex min-h-0 flex-1 items-center justify-center p-4 text-xs text-muted" aria-label="样本审核" role="status">
    正在准备审核面板…
  </section>
)

/**
 * cookie 抽屉那颗触发按钮还在路上时占的位。
 *
 * 它待的地方是顶栏那个靠右的 flex 行 —— 缺一颗按钮，左右两边的主题开关与 `⌘K` 会横着
 * 挪一下再挪回来。所以这里渲的是**同一颗按钮**的 disabled 版本，连那枚计数 Chip 一起：
 * 宽高由构造相同，没有可跳的余地。Chip 的颜色判据与 `CookieDrawer.tsx:53` 那行逐字相同 ——
 * 抄一份是为了让 chunk 落地时连颜色都不闪，抄错了也只是颜色差一档。
 */
const CookieTriggerFallback = ({ status }: { status: CookiesResult | undefined }) => {
  const configured = status?.platforms.filter((entry) => entry.hasCookie).length ?? 0
  const total = status?.platforms.length ?? 0
  return (
    <Button variant="secondary" size="sm" isDisabled>
      Cookie
      <Chip size="sm" color={configured === 0 ? 'warning' : configured === total ? 'success' : 'accent'} variant="soft">
        <Chip.Label>
          {configured}/{total}
        </Chip.Label>
      </Chip>
    </Button>
  )
}

/**
 * 顶栏那条 `平台 / 端点`。**换掉的是一枚 Chip 里塞的 `"bilibili/videoInfo"` 字符串**：
 * 那个斜杠是文本里的一个字符，读屏念出来是「bilibili 斜线 videoInfo」，
 * 而层级关系一个比特都没进 DOM。
 *
 * 三件事由组件给：`<ol>` / `<li>`（层级真的在结构里）、分隔符是装饰性的 svg 而不是文本、
 * 末级自动带 `aria-current="page"`（`react-aria-components` 的 `Breadcrumbs.mjs`：
 * `isCurrent = node.nextKey == null`）。
 *
 * **`<nav>` 是自己包的。** RAC 把 `useBreadcrumbs` 的 `navProps` 挂在那个 `<ol>` 上、
 * 外面没有 nav，于是这条路径不成地标 —— 而 WAI-ARIA 的面包屑范式要的是 `nav > ol > li`。
 *
 * **平台那一级刻意 `isDisabled`。** 这个工具里没有「平台页」，而不给 `href` 的 `Link`
 * **仍然会渲成** `role="link"` 且 `tabIndex=0`（RAC `Link.mjs:29` 按 `href && !isDisabled`
 * 挑元素类型）—— 那就是一个键盘能聚焦、按下去什么也不发生的死链接。
 */
export const EndpointCrumbs = ({ platform, endpoint }: { platform: string; endpoint: string }) => (
  <nav aria-label="当前端点" title={`${platform}/${endpoint}`} className="min-w-0 max-w-[40%] shrink overflow-hidden max-[959px]:hidden">
    <Breadcrumbs className="min-w-0 flex-nowrap font-mono text-sm">
      <Breadcrumbs.Item isDisabled>{platform}</Breadcrumbs.Item>
      <Breadcrumbs.Item>{endpoint}</Breadcrumbs.Item>
    </Breadcrumbs>
  </nav>
)

/** 一次动作打向哪个端点。**跟着动作的参数走，不从当前选中态读** —— 见 `push` 的注释 */
interface Target {
  platform: string
  endpoint: string
}

/** 队列里的一条。`settled` 记「已入库到哪 / 已丢弃」，让人看得见自己刚做了什么 */
interface QueueItem extends Target {
  resolution?: 'saved' | 'generated' | 'discarded'
  key: string
  outcome: RecordOutcome
  settled?: string
  /** 有 `settled` 那句话、但 server 那边条目还在（见 `store` 里那段与 `SamplePaneProps.retryable`） */
  retryable?: boolean
  /**
   * 这一发**被消费掉了** —— 生成过类型、或丢弃过。只有这两个动作写它。
   *
   * 与 `settled` 分开是一次实测事故的结论：`settled` 只是「有一句收据要显示」，而
   * 「保存并共享参数」也写它 —— 于是动作区跟着 `settled` 一起收走，共享一次参数之后
   * 生成入口整块消失，人想接着生成类型都没有按钮可点。收走动作的判据只有这一个
   * （`SamplePaneProps.consumed`）。
   */
  consumed?: boolean
}

/** 自增的队列 key。**不用时间戳** —— 批量 push 时同一毫秒会撞，撞了 React 会复用错行 */
let queueSeq = 0

/**
 * 把 `runAsync` 的 rejection 咽掉。
 *
 * `useRequest` 的 `run` 本身不抛（错误进它自己的 `error` 状态），但它返回 `void`，
 * 没法被 `SamplePane` 里的 `useLockFn` 等 —— 而那把锁靠 `await` 才知道动作何时结束。
 * `runAsync` 能等但会抛。错误已经由下面 `shell.onError` 记进 `failure` 并显示在顶部那条红条上，
 * 再抛一遍只会变成一条没人接的 unhandled rejection。
 */
const quiet = async (pending: Promise<unknown>): Promise<void> => {
  try {
    await pending
  } catch {
    // 已经记在 `failure` 里了
  }
}

/**
 * 一条 toast 的 description 里那几句话，**真的分行**。
 *
 * `.toast__description` 只有 `text-sm text-muted`（`@heroui/styles` 的 `components/toast.css:126-128`）
 * —— 没有 `whitespace-pre-line`，于是光把几句话用 `\n` 接起来会被 HTML 折成一段挤成一坨，
 * 而这里每一句都是一条独立的信息（路径、server 的原话、下一步做什么）。
 */
const toastLines = (lines: readonly string[]) => <span className="whitespace-pre-line">{lines.join('\n')}</span>

/**
 * 两块面板标题的 id。**`aria-labelledby` 而不是再抄一遍 `aria-label`**：标签就是那两个
 * 可见标题本身，抄一份的话改了标题、读屏那边还念旧的。
 *
 * 用写死的字符串而不是 `useId()`：这两块在树里各只有一份，而写死的 id 能被源码判据指名
 * （`test/appLayout.test.ts`）。三栏各自的 id 在它们自己的组件文件里，同一条理由。
 */
const HISTORY_TITLE = 'pane-history-title'
const EMPTY_TITLE = 'pane-empty-title'

export const App = () => {
  /** 顶部那条红条要说的话。为什么不直接读各个 `useRequest.error`，见 `shell` */
  const [failure, setFailure] = useState<string | undefined>(undefined)

  /**
   * 每个动作共用的错误壳子。
   *
   * **为什么不直接读 `useRequest` 自己的 `error`**：它只在**成功时**清掉
   * （`Fetch.runAsync` 开跑时只设 `loading` / `params`），于是「录制失败 → 换个参数 →
   * 生成类型成功」之后那条红条还挂在上面，说的是一件早就过去的事。
   *
   * 能当成一个对象字面量给所有实例共用，是因为这两个回调都不看参数；而 ahooks 每次渲染
   * 都会重新赋 `fetchInstance.options`，所以这里不会读到旧闭包。
   */
  const shell = {
    onBefore: () => setFailure(undefined),
    onError: (cause: Error) => setFailure(cause.message)
  }

  // 界面状态存 URL：刷新后还在、能分享、前进后退能用
  const [selected, setSelected] = useUrlParam('endpoint')
  const [navOpen, toggleNav] = useUrlFlag('nav')
  const narrow = useWorkbenchNarrow()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const toggleNavigation = () => (narrow ? setMobileNavOpen((open) => !open) : toggleNav())
  const [expanded, toggleExpanded, setExpanded] = useUrlSet('expanded')

  /**
   * 首屏两拨数据。
   *
   * `useRequest` 默认自动跑一次，且 `loading` 从**第一帧**就是 `true` ——
   * 那正是「加载中被误报成后端没起」的解药（见 `EndpointList` 的 `isLoading`）。
   * 拆成两个而不是一个 `Promise.all`：两件事失败的理由不同，也不该互相拖着。
   */
  const endpoints = useRequest(fetchEndpoints, shell)
  const cookies = useRequest(fetchCookies, shell)
  const platforms = endpoints.data ?? []

  /**
   * **首屏**：还没拿到过任何数据，所以真的没东西可显示。
   *
   * 与 `endpoints.loading` 分开是必须的 —— `refreshAsync()`（入库后、存 cookie 后各一次）
   * 只把 `loading` 置 true，**`data` 仍是上一份**。拿 `loading` 当「没东西可显示」用的话，
   * 每次刷新都会在还在的列表上方插四条骨架，版面白跳一下。
   */
  const firstLoad = endpoints.loading && endpoints.data === undefined

  /**
   * 结果队列。用 React Aria 自带的 `useListData` 而不是 `useState<QueueItem[]>` ——
   * 它带 `prepend` / `update(key, fn)`，省掉「全量重建数组」那两处手写。
   *
   * **刻意不持久化过刷新**（那会是 `useLocalStorageState`）：`pendingId` 存在 server
   * 进程内存里，重启即失效，持久化只会造出一堆点了就 404 的行。
   */
  const queue = useListData<QueueItem>({ getKey: (item) => item.key })

  /**
   * 「最近」那份清单里人手动点中的那一行。
   *
   * **`undefined` 不表示「没有」，表示「没挑过」** —— 那时右边两栏显示的是当前端点最新的
   * 那一份（见 `shown`）。两者分开是必须的：发一发请求之后人要看的是刚回来的那份，
   * 而不是上一次手动点开的那份；把「挑过的」与「该显示的」合成一个状态的话，
   * 每次 `push` 都得记着去覆盖它，漏一处就会出现「发了请求但屏幕没变」。
   */
  const [picked, setPicked] = useState<string | undefined>(undefined)

  /**
   * 队头 push：新的在上面。
   *
   * `platform` / `endpoint` 从**动作的参数**来而不是从当前选中态读 —— 请求飞在路上时
   * 人可能已经切走了，那时按选中态标注就会给结果贴错标签，而队列刻意不随切端点清空，
   * 于是贴错的标签会一直留在那儿。
   *
   * `setPicked(undefined)` 是「回到最新那一份」：新结果一到，右边两栏就该跟着换。
   */
  const push = (target: Target, outcomes: RecordOutcome[]) => {
    queue.prepend(...outcomes.map((outcome) => ({ key: `q${queueSeq++}`, ...target, outcome })))
    setPicked(undefined)
  }

  const record = useRequest(
    async (target: Target, params: Record<string, JsonValue>) => push(target, [await recordOne({ ...target, params })]),
    { manual: true, ...shell }
  )

  const batch = useRequest(
    async (target: Target) => {
      const result = await recordBatch(target)
      push(target, result.outcomes)
      if (result.notes.length > 0) {
        toast('参数矩阵有话说', { description: result.notes.join('；'), variant: 'warning' })
      }
    },
    { manual: true, ...shell }
  )

  /**
   * 「已提交」那页重拉的计数器。
   *
   * 那一页显示的是 `packages/response-types/` 里当前提交的那一份，而改动它的是下面
   * `generate` —— 面板自己无从知道（理由写在 `GeneratedPanel.tsx:24`）。计数器放在这一层，
   * 是因为按钮在这一层。
   */
  const [generatedRevision, setGeneratedRevision] = useState(0)

  const generate = useRequest(
    async (target: Target, item?: QueueItem) => {
      const result = await generateTypes({ ...target, savedOnly: true })
      /*
       * **生成会顺手把待定样本落盘**（server 侧 `storePendingFor`），于是这一条在
       * server 那边已经不在待定队列里了 —— 界面上也得跟着收走「生成 / 丢掉」，
       * 否则再按一次会撞 404。那一位就是 `consumed`。
       *
       * **`consumed` 不看 `storedSamples.length`，收据才看。** 那个数为 0 有一条正常路径：
       * 先点过「保存并共享参数」，样本已经在盘上了 —— 那时 `storePendingFor` 没有东西可落，
       * 但待定条目一样是空的（在上一步就被消费了）。按那个数去收按钮的话，这条路上
       * 「生成 / 丢掉」会留在屏幕上，而两颗都已经必然 404。
       */
      if (item !== undefined) {
        queue.update(item.key, (previous) => ({
          ...previous,
          settled: result.storedSamples.length > 0 ? '已保存样本并生成类型' : '已生成类型',
          retryable: false,
          consumed: true,
          resolution: 'generated'
        }))
      }
      // 端点的样本数变了（刚落盘一份），重拉端点清单 —— 同 `store` 那条路
      if (result.storedSamples.length > 0) await endpoints.refreshAsync()
      // 盘上的产物刚被改过，让「已提交」那页重拉一次。**不看 `written.length`**：
      // `removed` 那条（清理残留产物）同样改了盘上的东西，而重拉只是一个 GET
      setGeneratedRevision((previous) => previous + 1)
      // 摘要进 toast，全文一键复制。判据在 `lib/generateNotice.ts`：同一端点的收据去重
      // （连点不再一屏一屏地叠），18 条告警压成一行数，长文不再溢出屏幕
      toast.close(GENERATE_TOAST_KEY)
      const lines = [
        ...(result.storedSamples.length > 0 ? [`已保存 ${result.storedSamples.length} 份样本：${result.storedSamples.join('、')}`] : []),
        ...(result.removed.length > 0 ? [`清理了 ${result.removed.length} 个残留产物：${result.removed.join('、')}`] : []),
        ...result.summary,
        ...(result.warnings.length > 0 ? [warningSummaryLine(result.warnings)] : []),
        result.note
      ]
      toast(result.written.length === 0 ? '没有产出文件' : `已写出 ${result.written.length} 个文件`, {
        description: toastLines(lines),
        variant: result.warnings.length > 0 ? 'warning' : 'success',
        actionProps:
          result.warnings.length > 0
            ? {
                children: '复制详情',
                onPress: () =>
                  void copyToClipboard({
                    id: 'copy-generate',
                    label: `生成诊断（全部 ${result.warnings.length} 条）`,
                    text: generateCopyText(result)
                  })
              }
            : undefined
      })
    },
    { manual: true, ...shell }
  )

  /**
   * 「集合」与「对比」两页重读的计数器。
   *
   * 它们读的是**同一个文件**（`corpus/<平台>/<端点>.requests.json`）：一页显示里面那几条记录，
   * 另一页从里面带 `sampleHash` 的条目取出「能比哪两份样本」。所以共用一个计数器不是省事 ——
   * 那个文件变一次，两页同时该重读，这是同一件事。
   *
   * **与 `generatedRevision` 分开则是必须的**：产物由「生成类型」改，集合由入库改，
   * 两件事不同时发生。合成一个的话，生成一次类型会让这两页白拉一趟，
   * 而入库一次又不会让「已提交」跟上。
   */
  const [requestsRevision, setRequestsRevision] = useState(0)

  const store = useRequest(
    async (item: QueueItem, options: StoreOptions) => {
      // `options` 就是「参数进不进 git」那个开关：「样本处理」栏的两条路径各自给出完整的
      // StoreOptions（`sample-only` 一键，`sample-and-params` 带那句说明），这里只透传 ——
      // 不再由这一层猜「有没有 id」，猜的那层正是「凭证命中被说成还没起 id」的成因
      const result = await storeSample(item.outcome.pendingId!, options)
      // 集合可能刚被追加了一条（`sample-and-params` 那条路），让那两页重读一遍。
      // **不看 `requestsAppended`**：它为 false 的三种理由里有一条是「盘上那份集合读不了」，
      // 而那时集合那页正该重读一遍把 issues 显示出来
      setRequestsRevision((previous) => previous + 1)
      /**
       * 「样本存了，参数进 git 了吗」这句话。**判定在 `lib/storeNotice.ts`**（纯的、可测），
       * 这里只负责把它说出口 —— 把「这一次选了哪条路径、label 是什么」传过去，
       * 「凭证命中」才不会被说成「还没共享」。
       */
      const notice = storeNotice(result, options.mode === 'sample-and-params' ? options.label : undefined)
      /*
       * **toast 与版面留存两者都要，因为它们说的是两件事。**
       *
       * toast 说的是「刚才那一次动作的收据」：两个路径能粘进 `git status`，凭证命中 /
       * 集合文件坏掉这两档的原话也在里面 —— 那是一次性的信息。
       *
       * 而「参数没进 git」是一个**持续的状态**（这个端点的集合里就是没有这条记录），
       * toast 一走它还在。所以那半句挂到这一条的 `settled` 上：它跟着这一份样本，
       * 就在人刚点过的那颗按钮的位置上。
       *
       * `retryable` 是「那句话在，但按钮别收」那一档：**凭证命中**与**集合文件坏了**这两格里
       * server 刻意留着待定条目（`server/index.ts` 那个 `if`），为的就是让人改一处再点一次。
       * 判据与那一行逐字对齐（`sample-only` = 只写样本那条正常路径，条目照常清掉）。
       */
      /*
       * 这里这个 `consumed` 说的是**server 那边的待定条目还在不在**，与 `QueueItem.consumed`
       * （「这一发被消费掉了，动作区收走」）不是同一件事 —— 所以下面只写 `retryable`，
       * 一个字都不碰 `QueueItem.consumed`：共享参数写的是**请求集合**，
       * 与「这一发要不要进类型」是两件事，它不该收走生成入口。
       */
      const consumed = canGenerateAfterStore(result, options)
      queue.update(item.key, (previous) => ({
        ...previous,
        settled: notice.settled,
        retryable: !consumed,
        resolution: consumed ? 'saved' : previous.resolution
      }))
      toast(notice.title, { description: toastLines(notice.lines), variant: notice.variant })
      // 端点的样本数变了，重拉端点清单。**只拉这一份** —— cookie 状态与入库无关
      await endpoints.refreshAsync()
      return consumed
    },
    { manual: true, ...shell }
  )

  const discard = useRequest(
    async (item: QueueItem) => {
      await discardSample(item.outcome.pendingId!)
      // 丢掉也是消费：server 那边的待定条目真的没了，动作区跟着收走
      queue.update(item.key, (previous) => ({ ...previous, settled: '已丢弃', consumed: true, resolution: 'discarded' }))
    },
    { manual: true, ...shell }
  )

  const changeDirection = useRequest(
    async (item: QueueItem, direction: ResponseDirection) => {
      const outcome = await setResponseDirection(item.outcome.pendingId!, direction)
      queue.update(item.key, (previous) => ({ ...previous, outcome }))
    },
    { manual: true, ...shell }
  )

  /**
   * 换这一发的形状序号（`_V<n>`）。
   *
   * **序号不在这一层算。** 「分开」落到哪一格由 server 从 corpus 算好、跟着 outcome 回来
   * （`RecordOutcome.nextShapeIndex`），这里只在两档之间选一个数：合并 = 0，
   * 分开 = server 报的那个空序号。写死 1 的后果是这个端点已有 `_V1` 时会静默合并进那一份，
   * 而界面上写着「新形状」—— 整套理由在契约 `nextShapeIndex` 那个字段上。
   *
   * 回来的是一份**重算过 diff 的新 outcome**（`rebuildOutcome`：样本本体、rawPayload、
   * 收据一个字不动，变的只有 metadata、diff 与 `_V<n>` 的分流），原样换进队列那一条。
   */
  const changeShape = useRequest(
    async (item: QueueItem, choice: ShapeChoice) => {
      const target = choice === 'merge' ? 0 : (item.outcome.nextShapeIndex ?? 1)
      const outcome = await setSampleShape(item.outcome.pendingId!, target)
      queue.update(item.key, (previous) => ({ ...previous, outcome }))
    },
    { manual: true, ...shell }
  )

  const saveCookieUpdates = useRequest(
    async (updates: Record<string, string>) => {
      const result = await saveCookies(updates)
      // server 把新的状态一并回来了，`mutate` 直接写进去，不用再拉一趟
      cookies.mutate(result.status)
      // 但端点清单里的 `hasCookie` 也变了，那份得重拉
      await endpoints.refreshAsync()
      toast(`已写进 packages/web/.env：${result.written} 项${result.removed > 0 ? `，清空 ${result.removed} 项` : ''}`, {
        description: '当前进程已生效，不用重启',
        variant: 'success'
      })
    },
    { manual: true, ...shell }
  )

  /**
   * 有动作在跑。
   *
   * 每个动作有自己的 `loading`，按钮上的 `isPending` 各读各的 —— 但**跨动作的互斥要留着**：
   * 批量录制刻意每组间隔 1.5 秒（那是给平台风控留的余量），这时再手工发一发等于把那个间隔白留了。
   */
  const busy =
    record.loading ||
    batch.loading ||
    generate.loading ||
    store.loading ||
    discard.loading ||
    changeDirection.loading ||
    changeShape.loading ||
    saveCookieUpdates.loading

  // `[` 收起 / 展开左栏。不用 Cmd/Ctrl 组合键 —— 这是本机工具，单键更快。
  //
  // 键位判据**必须是谓词而不是 `useKeyPress('[', …, { exactMatch: true })`**：
  // ahooks 的字符串键名要经 `aliasKeyCodeMap` 查 `keyCode`，而那张表里没有 `'['`
  // （它在表里的名字是 `openbracket` / 219），写 `'['` 的话 `genFilterKey` 永远返回 false，
  // 这个快捷键会**静默失效**。改写成 `'openbracket'` 又会按 keyCode 匹配**物理键位** ——
  // 德语 / AZERTY 布局上 219 不是 `[`，而 Kbd 上印的是 `[`。所以判据仍然用 `event.key`。
  // 谓词形式下 `exactMatch` 被忽略（`genKeyFormatter` 直接返回函数），修饰键也就要自己判。
  //
  // 「焦点在输入框里不触发」那段本来就得手写 —— ahooks 没有这个选项，而输入框里
  // 按 `[` 不该把左栏收起来。
  useKeyPress(
    (event) => event.key === '[' && !event.metaKey && !event.ctrlKey && !event.altKey,
    (event) => {
      const target = event.target as HTMLElement | null
      if (target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      toggleNavigation()
    }
  )

  const [platformName, endpointName] = selected?.split('/') ?? []
  const platform = platforms.find((entry) => entry.platform === platformName)
  const endpoint = platform?.endpoints.find((entry) => entry.name === endpointName)

  /**
   * 右边两栏显示哪一份结果 —— **整条是派生的，没有第二份状态。**
   *
   * 两步：先按当前端点过滤（队列整份留着，但这两栏永远只说一个端点的事 —— 否则「请求」栏
   * 是端点 A、「结果」栏是端点 B），再在这个端点里挑：人点过就用那一行，
   * 没点过就是最新的那一份（`prepend`，所以是第 0 个）。
   *
   * `picked` 指向别的端点那一行时这里会落回最新的一份，那是对的：`HistoryList` 的
   * `onSelect` 会**连端点一起切**，所以那种状态只在切换的那一帧存在。
   */
  const mine = queue.items.filter((item) => `${item.platform}/${item.endpoint}` === selected)
  const shown = mine.find((item) => item.key === picked) ?? mine[0]

  /**
   * 「响应」页显示哪一档（原始 / 样本）。**状态在这里而不是 `ResultPane` 里**：
   * 「样本处理」栏的复制按钮与「结果」栏的切换控件共享同一份 —— 不共享的话，
   * 切到「原始」的人复制出去的却是「样本」。
   *
   * **默认原始**（`ResultPane.tsx` 文件头那条披露纪律），而且换一份结果（新录一发、
   * 或从「最近」里换一发）就重置回原始：视图是跟着「这一份」走的，不跟着人上一次的选择。
   * 重置写在 render 里而不是 effect：这是 React 认可的「props 变了就调整 state」写法，
   * effect 那条路在 SSR 里不跑、真机上还会先拿旧视图闪一帧。
   * `rawPayload` 缺失时的样本档回落在 `ResultPane` 那一侧算（它没有第二档可切）。
   */
  const [payloadViewState, setPayloadViewState] = useState<{ outcome?: RecordOutcome; view: PayloadView }>({ view: 'raw' })
  if (payloadViewState.outcome !== shown?.outcome) setPayloadViewState({ outcome: shown?.outcome, view: 'raw' })
  const payloadView = payloadViewState.view

  /** 还没处理、且能入库的那些 —— 「最近」那块的标题行上报的就是这个数 */
  const unsettled = queue.items.filter((item) => item.resolution === undefined && item.outcome.pendingId !== undefined).length

  return (
    <>
      {/* **必须是自闭合的兄弟节点，不能包住界面。** HeroUI v3 的 `Toast.Provider` 只渲染
          toast 那一小块区域，它的 `children` 类型是 `ReactNode | ((props: { toast }) => ReactNode)`
          —— 那是「一条 toast 长什么样」的插槽，不是提供 context 的包装层。
          把 `<main>` 塞进去的后果是：队列为空时 children 一次都不被调用，整个页面渲染成
          **零字节**，而且控制台一条错误都没有（不是崩溃，是它认为没东西要渲染）。
          `toast(...)` 走的是模块级全局队列，不依赖 React context，所以调用点无需在树内。 */}
      <Toast.Provider placement="bottom end" />
      <main
        id="main-content"
        className="wb-app flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden bg-background text-[13px] text-foreground [padding:env(safe-area-inset-top)_env(safe-area-inset-right)_env(safe-area-inset-bottom)_env(safe-area-inset-left)]"
      >
        <a
          className="wb-skip-link fixed top-2 left-3 z-100 -translate-y-[200%] rounded border-2 border-focus bg-surface px-3 py-2 text-foreground focus-visible:translate-y-0"
          href="#workbench-content"
        >
          跳到工作区域
        </a>
        <header className="wb-header flex h-[49px] min-h-[49px] items-center gap-3 border-b border-border bg-surface px-4 max-[959px]:gap-2 max-[959px]:px-2.5 max-[500px]:gap-1.5">
          <Tooltip delay={400}>
            <Button
              isIconOnly
              variant="tertiary"
              size="sm"
              aria-label={(narrow ? mobileNavOpen : navOpen) ? '收起端点列表' : '展开端点列表'}
              onPress={toggleNavigation}
            >
              {(narrow ? mobileNavOpen : navOpen) ? (
                <PanelLeftClose size={16} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={16} aria-hidden="true" />
              )}
            </Button>
            <Tooltip.Content>
              <p>
                {navOpen ? '收起' : '展开'}端点列表（
                <Kbd>
                  <Kbd.Content>[</Kbd.Content>
                </Kbd>
                ）
              </p>
            </Tooltip.Content>
          </Tooltip>

          {/* `Typography.Heading` 而不是手写 `<h1>`：**层级由 `level` 说**（渲出来的就是 `<h1>`），
              字号仍由工具类说 —— `typography--h1` 是 `text-4xl`，那是文章标题的尺寸，
              而这里是一条 40 px 高的工具条。组件样式在 `layer(components)`、工具类在其后的
              `utilities` 层，同特异性下后者胜，不用 `!important` */}
          <Typography.Heading level={1} className="shrink-0 text-[17px] font-[650] tracking-[-0.5px] max-[500px]:text-[15px]">
            amagi
          </Typography.Heading>

          {endpoint !== undefined && <EndpointCrumbs platform={platform!.platform} endpoint={endpoint.name} />}

          {/* 右侧三颗：主题 → Cookie → `⌘K`。整组 `ml-auto` 靠右，所以少一颗按钮时其余几颗
              会横着挪 —— 那正是下面那个 fallback 要占位的理由 */}
          <div className="wb-header-actions ml-auto flex min-w-0 shrink-0 items-center gap-2 max-[500px]:flex-1 max-[500px]:justify-end max-[500px]:gap-1">
            <Popover>
              <Button className={`${ACTION_CONTENT} max-[500px]:w-9 max-[500px]:px-0`} size="sm" variant="tertiary" aria-label="设置">
                <Settings2 size={14} aria-hidden="true" />
                <span className="max-[500px]:hidden">设置</span>
              </Button>
              <Popover.Content>
                <Popover.Dialog>
                  <Popover.Heading>外观与连接</Popover.Heading>
                  <div className="flex flex-col gap-4 pt-3">
                    <ThemeSwitch />
                    <Suspense fallback={<CookieTriggerFallback status={cookies.data} />}>
                      <CookieDrawer
                        status={cookies.data}
                        onSave={(updates) => quiet(saveCookieUpdates.runAsync(updates))}
                        busy={saveCookieUpdates.loading}
                      />
                    </Suspense>
                  </div>
                </Popover.Dialog>
              </Popover.Content>
            </Popover>
            {/* `⌘K` 跳转器。**摆在头部而不是左栏里**：左栏可以被收起（`?nav=off`），
                而这个快捷键在那个状态下恰恰最有用 —— 它是收着左栏时唯一的换端点入口。
                选中走的是同一个 `setSelected`，与左栏共一条状态线，没有第二份真相 */}
            <EndpointJumper
              platforms={platforms}
              selected={selected}
              onSelect={(p, e) => {
                setSelected(`${p}/${e}`)
                setMobileNavOpen(false)
              }}
            />
          </div>
        </header>
        {failure !== undefined && (
          <div className="wb-error-bar flex h-9 min-h-9 shrink-0 items-center gap-2 bg-danger-soft px-4 text-xs text-danger" role="alert">
            <span className="min-w-0 flex-1 truncate">操作失败，请查看详情后重试</span>
            <DetailDrawer label="错误详情" title="操作错误详情" tone="danger-soft">
              <pre>{failure}</pre>
            </DetailDrawer>
            <Button size="sm" variant="tertiary" isIconOnly aria-label="关闭错误提示" onPress={() => setFailure(undefined)}>
              <X size={14} aria-hidden="true" />
            </Button>
          </div>
        )}
        <WorkbenchLayout
          mode="workbench"
          responseKey={shown?.key}
          requestKey={selected}
          navigationOpen={mobileNavOpen}
          onNavigationClose={() => setMobileNavOpen(false)}
          history={
            queue.items.length > 0 && (
              <Surface
                className="wb-history flex h-[42px] max-h-[42px] min-h-0 min-w-0 shrink-0 flex-row items-center overflow-hidden rounded-none border-t border-border"
                aria-labelledby={HISTORY_TITLE}
                render={(props) => <section {...props} />}
              >
                <div className="flex h-full shrink-0 items-center gap-1.5 px-2.5 max-[500px]:px-2">
                  <h2 className="shrink-0 text-[11px] font-semibold" id={HISTORY_TITLE}>
                    最近
                  </h2>
                  {/* 两个数：**还等着人处理的**与一共几条。前者才是要人动手的那个，
                          所以它带单位、且只在非零时出现 */}
                  {unsettled > 0 && (
                    <Chip size="sm" variant="soft" color="accent" className="max-[500px]:hidden">
                      <Chip.Label className="tabular-nums">{unsettled} 待处理</Chip.Label>
                    </Chip>
                  )}
                  <span className="text-muted ml-auto shrink-0 text-xs tabular-nums max-[500px]:hidden">{queue.items.length}</span>
                </div>
                <div className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden px-2 py-1 scrollbar">
                  <HistoryList
                    items={queue.items}
                    selectedKey={shown?.key}
                    onSelect={(key) => {
                      const item = queue.items.find((entry) => entry.key === key)
                      if (item === undefined) return
                      // **连端点一起切。** 这份清单里混着好几个端点的行（队列不随切端点清空），
                      // 而右边两栏永远只说一个端点的事 —— 只设 `picked` 的话 `shown` 会把它
                      // 过滤掉，点下去什么都不会发生
                      setSelected(`${item.platform}/${item.endpoint}`)
                      setPicked(key)
                    }}
                  />
                </div>
              </Surface>
            )
          }
          nav={
            navOpen || narrow ? (
              <>
                {/* 端点树是这一页的第二个 `<nav>`（第一个是顶栏那条面包屑），所以两个都得
                    带自己的 `aria-label` —— 同名的地标在读屏的地标清单里分不开。
                    **`flex-1` + `min-h-0` 是它与下面「最近」分高度的方式**：61 行的树按内容量
                    会把整栏吃光，于是「最近」被压成只剩标题行 —— 那正是这块面板不能出现的样子。
                    `<nav>` 由 `render` 保住：`Surface` 自己渲的是 div，而地标标签不能丢 */}
                <Surface
                  className="wb-endpoints flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-none"
                  aria-label="端点"
                  render={(props) => <nav {...props} />}
                >
                  <div className="wb-rail-heading flex h-11 shrink-0 items-center gap-2 px-3 text-xs">
                    <Typography.Heading level={2} className="text-xs font-semibold">
                      接口目录
                    </Typography.Heading>
                    <span className="ml-auto text-[11px] text-muted tabular-nums">
                      {platforms.reduce((sum, entry) => sum + entry.endpoints.length, 0)}
                    </span>
                    <Button size="sm" variant="ghost" isIconOnly aria-label="收起接口目录" onPress={toggleNav}>
                      <PanelLeftClose size={16} aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <EndpointList
                      platforms={platforms}
                      selected={selected}
                      onSelect={(p, e) => {
                        setSelected(`${p}/${e}`)
                        setMobileNavOpen(false)
                      }}
                      expanded={expanded}
                      onToggleExpanded={toggleExpanded}
                      onExpandedChange={setExpanded}
                      isLoading={endpoints.loading}
                      isFirstLoad={firstLoad}
                    />
                  </div>
                </Surface>

                {/* 「最近」**只在真发过之后才占位置**：空着的时候它只会从端点树上切走一块高度。
                    `shrink-0` 加 `max-h-72`：它要多少给多少、但最多占到 18rem ——
                    端点树是主角，这份清单是查历史用的。
                    原先那个上限带 `lg:` 前缀（窄屏上不限高），现在窄屏那一档整块左栏被
                    `PaneShell` 收进一个 `shrink-0` 的壳子里，限高在三档上都是对的 */}
              </>
            ) : undefined
          }
          panes={
            endpoint === undefined
              ? [
                  {
                    id: 'amagi-pane-empty',
                    node: (
                      <Surface className={PANE} aria-labelledby={EMPTY_TITLE} render={(props) => <section {...props} />}>
                        <div className={PANE_HEAD}>
                          <h2 className={PANE_TITLE} id={EMPTY_TITLE}>
                            先选一个端点
                          </h2>
                        </div>
                        <div className={PANE_BODY}>
                          {/* 原先这里是一段说明加一份三步走的 `<ol>`（带编号徽章）。三步说的都是同一件事
                              「选个端点然后发一发」，而它占着首屏一整块 —— 缩成两行：一行报数
                              （左栏有多少可选），一行说这一屏之后会发生什么。
                              加载中不报数 —— 「一共 0 个端点」和「后端没起」一样是误报；
                              但只有**首屏**才不报数，刷新时上一份计数还在，把它换成「正在读…」
                              只是让这段文案闪一下，而那个数并没有变得不可信 */}
                          <p className="text-muted text-sm">
                            {firstLoad
                              ? '正在读端点清单…'
                              : `左栏按平台分组，一共 ${platforms.reduce((sum, entry) => sum + entry.endpoints.length, 0)} 个端点。`}
                          </p>
                          <p className="text-muted text-sm">
                            选一个端点开始。
                            <Kbd>
                              <Kbd.Content>⌘</Kbd.Content>
                              <Kbd.Content>K</Kbd.Content>
                            </Kbd>{' '}
                            也能跳。
                          </p>
                          {cookies.data !== undefined && cookies.data.platforms.every((entry) => !entry.hasCookie) && (
                            <p className="text-warning-soft-foreground text-sm">
                              还没配置任何 cookie —— 右上角「Cookie」里填，会写进 <code className="font-mono">packages/web/.env</code>。
                            </p>
                          )}
                        </div>
                      </Surface>
                    )
                  }
                ]
              : [
                  {
                    id: 'amagi-pane-request',
                    defaultSize: '40%',
                    minSizeByOrientation: { horizontal: '22rem', vertical: '5rem' },
                    node: (
                      <RequestPane
                        compact
                        // **`key` 带端点名。** 这一栏里有两份跟着端点走的状态（当前 tab、
                        // 「载入了集合里哪一条」），而它们对另一个端点没有意义 ——
                        // 换 key 让整栏重挂是最省的清法（`ParamForm` 自己那把 key 仍然要留着，
                        // 它还管「同一个端点里换一组预填值」那件事）
                        key={`${platform!.platform}/${endpoint.name}`}
                        platform={platform!}
                        endpoint={endpoint}
                        busy={busy}
                        sending={record.loading}
                        onSend={(params) => record.run({ platform: platform!.platform, endpoint: endpoint.name }, params)}
                        onBatch={() => batch.run({ platform: platform!.platform, endpoint: endpoint.name })}
                        batchLoading={batch.loading}
                        requestsRevision={requestsRevision}
                      />
                    )
                  },
                  {
                    id: 'amagi-pane-result',
                    defaultSize: '60%',
                    minSizeByOrientation: { horizontal: '28rem', vertical: '21.5rem' },
                    node: null,
                    children: [
                      {
                        id: 'amagi-pane-response',
                        defaultSize: '70%',
                        minSize: '12rem',
                        node: (
                          <ResultPane
                            workbench
                            platform={platform!.platform}
                            endpoint={endpoint.name}
                            outcome={shown?.outcome}
                            stored={endpoint.stored}
                            generatedRevision={generatedRevision}
                            requestsRevision={requestsRevision}
                            payloadView={payloadView}
                            onPayloadViewChange={(view) => setPayloadViewState({ outcome: shown?.outcome, view })}
                          />
                        )
                      },
                      {
                        id: 'amagi-pane-sample-actions',
                        defaultSize: '30%',
                        minSize: '9rem',
                        node: (
                          <Suspense fallback={<ReviewFallback />}>
                            <WorkbenchInspector
                              key={`${selected}/${shown?.key ?? ''}`}
                              platform={platform!.platform}
                              endpoint={endpoint.name}
                              revision={generatedRevision}
                              generated={shown?.resolution === 'generated'}
                            >
                              <Suspense fallback={<ReviewFallback />}>
                                <SamplePane
                                  workbench
                                  outcome={shown?.outcome}
                                  payloadView={payloadView}
                                  saved={shown?.resolution === 'saved' || shown?.resolution === 'generated'}
                                  generateLabel={
                                    shown?.resolution === 'saved'
                                      ? '生成类型'
                                      : shown?.resolution === 'generated'
                                        ? '重新生成类型'
                                        : '保存并生成类型'
                                  }
                                  onSaveOnly={shown === undefined ? undefined : () => quiet(store.runAsync(shown, { mode: 'sample-only' }))}
                                  endpointLabel={shown === undefined ? undefined : `${shown.platform}/${shown.endpoint}`}
                                  settled={shown?.settled}
                                  retryable={shown?.retryable}
                                  busy={busy}
                                  // 两条路径各自给出完整的 `StoreOptions`（`sample-only` 一键、
                                  // `sample-and-params` 带那句说明），一路送到 `POST /api/store` 的 body 上
                                  // —— 参数就是这样进 git 的。`shown!` 安全：没有 `shown` 时按钮都不渲
                                  onStore={(options: StoreOptions) => quiet(store.runAsync(shown!, options))}
                                  onDiscard={() => quiet(discard.runAsync(shown!))}
                                  onDirectionChange={(direction: ResponseDirection) => quiet(changeDirection.runAsync(shown!, direction))}
                                  stored={endpoint.stored}
                                  onGenerate={async () => {
                                    try {
                                      if (shown?.outcome.pendingId !== undefined && shown.resolution === undefined) {
                                        const stored = await store.runAsync(shown, { mode: 'sample-only' })
                                        if (!stored) return
                                      }
                                      await generate.runAsync({ platform: platform!.platform, endpoint: endpoint.name }, shown)
                                    } catch {
                                      /* 各动作的错误由 shell 统一显示。 */
                                    }
                                  }}
                                  generateLoading={generate.loading}
                                  computed={endpoint.computed}
                                  // 收走动作区的判据只有这一个 —— **不是 `settled`**（共享参数也写它，
                                  // 那时生成入口必须留着）。见 `QueueItem.consumed`
                                  consumed={shown?.consumed ?? false}
                                  onShapeChoiceChange={(choice: ShapeChoice) => void changeShape.run(shown!, choice)}
                                />
                              </Suspense>
                            </WorkbenchInspector>
                          </Suspense>
                        )
                      }
                    ]
                  }
                ]
          }
        />
      </main>
    </>
  )
}
