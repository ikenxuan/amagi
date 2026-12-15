/**
 * 前后端之间的**线上契约**。这个文件是两边唯一共享的东西。
 *
 * **它一个 import 都没有，而且必须保持这样。**
 *
 * 为什么不让前端直接 `import type` server 那半边的类型（那样声明处只有一个，看起来更好）：
 * 试过，不行。`import type` 在运行时确实被擦掉、不会有 core 的代码进浏览器包 ——
 * 但 **tsc 仍然要把整条 import 图编译一遍**，于是浏览器侧的 tsconfig（没有 `types: ["node"]`，
 * 那是它存在的理由）会去编译 core 的签名算法，然后报几十条
 * 「Cannot find name 'Buffer'」。`@ikenxuan/amagi-typegen` 也一样用 `node:crypto`。
 *
 * 所以契约必须**自己独立成一层**，两边各自 import 它。代价是 `JsonValue` 这类
 * 结构性类型在这里重新声明了一遍 —— 那不算重复：线上格式就是 JSON，
 * 它与 typegen 内部那份是两件不同的事（一份描述线协议，一份描述生成器的输入）。
 */

/** 线上能出现的任何 JSON 值 */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

/** JSON Schema 里前端认的那几个关键字。宽松放行其余字段 */
export interface FieldSchema {
  /** JSON Schema permits a union of primitive types, for example `string | null`. */
  type?: string | string[]
  enum?: JsonValue[]
  const?: JsonValue
  description?: string
  default?: JsonValue
  [key: string]: unknown
}

/** 端点 params 的 JSON Schema（`zod.toJSONSchema(def.params, { io: 'input' })` 的结果） */
export interface ParamsSchema {
  properties?: Record<string, FieldSchema>
  required?: string[]
  [key: string]: unknown
}

/** 一个端点在清单里的样子 */
export interface EndpointInfo {
  /** 注册表里的键名，如 `videoWork` */
  name: string
  /** 端点文档里的一句话说明 */
  summary: string
  /** 参数表单由它派生 */
  schema: ParamsSchema
  /** 每个参数的可选取值（来自 `seeds.json`），表单预填用 */
  seeds: Record<string, readonly JsonValue[]>
  /** 本地已入库的样本数 */
  stored: number
  /** 参数矩阵能展开出多少组 —— 「一键补样本」会录这么多次 */
  combinations: number
  /** 必填但没有种子的参数名。非空 ⇒ 批量录不了 */
  unseeded: string[]
  /** 端点定义所在的源文件（仓库相对路径） */
  source: string
  /**
   * 这个端点**没有 HTTP 层**：值在本地算出来（core 的 `compute` 步骤），一发请求都不打。
   *
   * 今天只有两个（`bilibili.bvToAv` / `bilibili.avToBv`：bv ⇄ av 号互转），
   * 但它们在这个界面上要**不一样地对待**，而原先一处都没有区分：
   *
   * - 「发送」照样能按，而回来的东西**看起来像坏了** —— `ctx.send` 一次都没被调用，
   *   于是录制那侧拿不到 raw、判定说「一发请求都没打出去」、面板上渲出一个 `null`。
   *   那是这个字段被加出来的原因（用户报的 bug）。
   * - **批量与生成类型对它没有意义。** 参数矩阵展开出来的每一组都录不到样本，
   *   而「生成类型」要的是样本。
   * - 它的形状**压根不需要录**：`compute` 的返回值由本仓库的 TS 类型完全决定
   *   （`BvToAvData`），没有平台漂移可言 —— 而这个工具存在的理由正是抓平台漂移。
   *
   * 判据与 core 里那个短路**逐字相同**（`runtime/execute.ts` 的 `if (def.compute)`），
   * 不靠「raw 为空」去猜：那个信号分不开「平台回了个空 body」（204）与「这个端点不打请求」。
   */
  computed: boolean
}

export interface PlatformInfo {
  platform: string
  /** **只有布尔，绝不回 cookie 本身**（PRD 七那条纪律） */
  hasCookie: boolean
  endpoints: EndpointInfo[]
}

/**
 * 一个平台的 cookie 状态。**这里一个字节的 cookie 值都没有。**
 *
 * 长度与来源是有用的（`sessionid=…` 少一截时看得出来、「这是 shell 里 export 的
 * 还是 `.env` 里的」决定改哪儿），而值本身在页面上没有任何用途 ——
 * 显示它只是多一个泄漏面（截图、录屏、贴日志）。
 */
export interface CookieStatus {
  platform: string
  /** 环境变量名，如 `AMAGI_COOKIE_DOUYIN` */
  envName: string
  hasCookie: boolean
  /** cookie 的字符数。0 表示没有 */
  length: number
  /**
   * 这个值从哪来。`env` = 进程环境变量（shell export / CI 注入，**改 `.env` 覆盖不了它**）；
   * `file` = `.env`；`none` = 两处都没有。
   */
  source: 'env' | 'file' | 'none'
}

/** `GET /api/cookies` 的结果 */
export interface CookiesResult {
  platforms: CookieStatus[]
  /**
   * `.env` 到底被 git 忽略了吗。**false 时前端必须拦住保存** ——
   * 往一个会被提交的文件里写 cookie 是不可撤销的错误。
   */
  envIsGitIgnored: boolean
  /** `.env` 的仓库相对路径，给提示文案用 */
  envPath: string
  /** `.env` 存在吗（不存在时保存会创建它） */
  envExists: boolean
}

/** `POST /api/cookies` 的结果 */
export interface SaveCookiesResult {
  written: number
  removed: number
  /** 保存后的最新状态，省一次往返 */
  status: CookiesResult
}

/**
 * 一段**在 server 侧渲好**的代码。前端直接 `dangerouslySetInnerHTML`，自己不做高亮。
 *
 * 为什么高亮在 Node 那一侧：shiki 打进浏览器包过不了体积门禁（仅底座 164 KB，
 * 而余量 133 KB），而 `server/` 从不打包，所以这条路上浏览器包增长 0 字节。
 * 完整的判据与实测数字在 `server/highlight.ts` 的文件头。
 */
export interface HighlightedCode {
  /** shiki 渲出来的 HTML（`<pre class="shiki">…`）。双主题变量，配色由 CSS 选，见 `CodeBlock.tsx` */
  html: string
  /**
   * 高亮前的原始文本。
   *
   * 浏览器只需要 `html`，命令行与 AI 工具需要可直接保存、复制和继续处理的源码。
   * 这是可选字段，为了让旧 server 返回的结果仍然能被旧浏览器消费。
   */
  source?: string
  /** `html` 里实际渲了多少个字符 */
  chars: number
  /**
   * 原文一共多少个字符。**大于 `chars` ⇒ 尾巴被截掉了，界面必须把这件事说出来。**
   *
   * 两个数一起回而不是只回 HTML：一份 1.3 MB 的响应渲出来会让页面卡死，所以截断是必须的；
   * 而「硬截断不许悄悄吃数据」是 PRD 阶段 3 记下的纪律（三处：diff 一批 400 条、
   * 高亮 20,000 字、样本视图的 trimSample）—— 无声的截断是要修的东西，不是要抄的。
   */
  totalChars: number
}

/** 一处变化属于哪一类。四类都是**字段级**的判据，不是行的增删 */
export type DiffKind =
  /** 新版多了这个字段 */
  | 'added'
  /** 新版没有它了 */
  | 'removed'
  /** 两版都有，类型不同 */
  | 'type'
  /** 两版都有，必需 / 可选变了 */
  | 'optionality'
  /** 字段级判据说不出话时的回落（barrel / `guards.ts` / 溯源注释那一类） */
  | 'line'

/**
 * diff 的一条。**结构化**：前端不再从一句拼好的话里反猜「哪个字段怎么变了」。
 *
 * `text` 仍然留着，它是「一行一句话」的人读版本，复制出去与终端里那份对得上；
 * 而 `kind` / `path` / `before` / `after` 是给字段变更列表按类筛选与排版用的。
 */
export interface DiffLine {
  /** 产物相对路径 */
  file: string
  /** 新版那一侧还有没有这个字段。`+` 有、`-` 没有 —— 上色的兜底判据 */
  sign: '+' | '-'
  /** 人读的一句话（复制出去的那份用它） */
  text: string
  kind: DiffKind
  /**
   * 字段路径（`data.replies[].member.uname`）。`kind: 'line'` 那类没有路径可言，
   * 此时是空串 —— 那条回落走的是行差，判据在 `server/outcome.ts` 的 `lineDiff`。
   */
  path: string
  /** 变化前那一侧的说法：类型表达式，或 `必需` / `可选`。新增时不在 */
  before?: string
  /** 变化后那一侧的说法。删除时不在 */
  after?: string
  /**
   * 这条差异算**形状**变化吗。
   *
   * `false` 的那些是溯源块注释与 barrel 噪音 —— 它们每录一份同形样本都会变，
   * 而 `shapeChanged` 只数 `true` 的那些（判据从「按行首猜注释」换成了这个字段）。
   */
  shape: boolean
}

/**
 * 一个**变了的产物文件**：完整的前后源码 + 这个文件里有多少条差异。
 *
 * 「左右代码对比」那一档读的就是它，而不是让前端自己拼 —— 两侧必须与字段列表同源，
 * 否则同一份结果会有两套口径（那正是这套工具反复要消灭的那件事）。
 *
 * `before` 为空串表示这个文件**之前不存在**（第一份样本、或布局翻转后的新文件）；
 * `after` 为空串表示它**不再产出**。
 */
export interface DiffFile {
  /** 产物相对路径 */
  file: string
  /** 加这份样本**之前**那一版的完整源码 */
  before: string
  /** 加这份样本**之后**那一版的完整源码 */
  after: string
  /** 这个文件里的差异条数（与 {@link DiffLine} 按 `file` 分组后的条数一致） */
  changes: number
}

/** 响应方向。由开发者声明，不从响应内容推断 */
export type ResponseDirection = 'success' | 'error'

/** 类型形状的选择。`separate` 的具体序号由 server 根据现有样本分配 */
export type ShapeChoice = 'merge' | 'separate'

/** 一次录制的结果 */
export interface RecordOutcome {
  /**
   * 能不能入库。判定拒掉的样本连 sample 都拿不到（`ok: false`、没有 `pendingId`）；
   * 判定通过的就一定能入库 —— 这个工具的请求参数全是公开 ID，
   * 脱敏的「残留」不再是阻断条件（那一道闸已随隐私模型的重新判定一起删除）。
   */
  ok: boolean
  /** 入库判定的结论与理由。`confident: false` 表示判定器在这份响应上没有依据 */
  verdict: { kind: string; reason: string; confident?: boolean }
  /**
   * 开发者声明的响应方向。它决定这份样本进 `_V0` 还是 `_Error_V0`，
   * 与 HTTP 状态、响应体内容、平台业务码都无关。
   *
   * 缺省表示旧 server / 旧结果，前端按 `success` 处理。
   */
  direction?: ResponseDirection
  /**
   * 这一发的**形状序号**（产物文件名里那个 `_V<n>`），由人在「类型产出」栏选。
   *
   * `0` = 合并进现有类型（常态）；`1` 及以上 = 单独建一个新形状，不与 `_V0` 合并。
   * 缺省表示旧 server / 旧结果，前端按 `0` 处理。
   */
  shapeIndex?: number
  /**
   * 选「单独建新形状」会落到哪个序号 —— **server 算的，前端原样送回来。**
   *
   * 界面上那两档只表达意图（合并 / 分开），而「分开」到底是 `_V1` 还是 `_V7` 取决于
   * **盘上有什么**，只有 server 读得到 corpus。前端写死 1 的后果是：这个端点已经有一份
   * `_V1` 时，选「单独建新形状」会静默合并进那一份，而界面上写着「新形状」。
   *
   * 定义是「同方向、且会与这一发共存的样本里，最小的那个空序号（≥ 1）」：
   * 空出来的序号先填（联合里不留洞）、成功与错误各算一套（`plan.ts` 里那两个 Map 是两套
   * 命名空间）、**被这一发覆盖的那份不算已占用**（否则重选一次序号就爬一格）。
   */
  nextShapeIndex?: number
  /** 待定样本 id。**只有 `ok` 时才有** —— 没有它前端就没有「保存」这个动作可点 */
  pendingId?: string
  /** 脱敏统计（换了几处、几处可疑）。只报数量与路径，不含原值 */
  scrub?: { replacements: number; suspects: string[] }
  /** 脱敏后的响应（`normalized` 优先），给「响应 JSON」那块面板 */
  payload?: JsonValue
  /**
   * 这一份响应**裁剪 + 脱敏之前**的样子 —— `trimSample` 会把每个数组截到前 3 条
   * （`packages/typegen/src/trim.ts`），而 {@link payload} 是截完再脱敏的那一份，
   * 于是它天生比真实响应小。界面上「响应」页**默认显示这一份、可切样本**。
   *
   * **与 {@link payload} 同一层，只是不裁**：有 `normalize` 时用归一化后那一层
   * （`RawCapture.normalized`），否则用 `decode` 之后那一层（`RawCapture.decoded`，
   * 缺席时回落到 wire body）。优先 `normalized` 而不是 wire body 修两件事：
   * ① **翻页端点的 wire body 只有最后一页**（`captureRaw` 留的是最后一发），完整响应
   * 要靠 `paginate` 累积、`normalize` 之后才齐 —— 只回 wire body 会让「原始」档在翻页端点上
   * 只显示最后一页；② 抖音 `search` 的 wire body 是「多个 JSON 粘连成一个字符串」的反爬
   * 格式，直接显示是一段读不了的字符串而不是 JSON。两者都由「优先 normalized」一并修掉。
   * 与 {@link http.bytes} 刻意不同源：那个数回答「平台回了多大一坨」，是传输事实。
   *
   * 为什么可以不脱敏就回给前端：这个控制台只在本机跑（回环，或带口令的局域网），
   * 看它的人就是提供 cookie 的那个人 —— 响应里本来就有他自己的昵称与 UID。
   * 要落盘的那一份（corpus 样本）走的仍然是脱敏后的路，一个字节都没放松。
   *
   * **缺失是正常状态**：跑着的 server 比这份浏览器包旧、或 `compute` / 一发都没打出去
   * 那几条路都没有它，那时前端回落样本视图，「原始 / 样本」切换整个不渲。
   */
  rawPayload?: JsonValue
  /**
   * {@link payload} 相对原始值被 `trimSample` 裁掉了哪些数组（`path` + 截断前后各几条）。
   * **跟着 payload 那一层走**（payload 用 normalized 就用 normalized 的裁剪记录）——
   * 「已截断」Chip 说的话必须对着屏幕上那份样本为真，而样本可能换过层。
   * 空数组 = 一个数组都没截，那时 Chip 不出现。
   */
  payloadTrimmed?: { path: string; from: number; to: number }[]
  /**
   * 同一份 `payload`，已经高亮好的那一份（`JSON.stringify(payload, null, 2)` 之后过 shiki）。
   *
   * **`payload` 仍然回**，两者不是替代关系：原始值是数据（将来要按字段做对比、要 pick 路径），
   * 这一份只是显示。哪天面板不显示 JSON 了，删掉的应该是这一份。
   */
  payloadHighlight?: HighlightedCode
  /**
   * 这一发响应**单独**生成的类型声明，已在 server 侧高亮（`typescript`）。
   * 「单独」要紧：它比合并全部样本得出的类型更严 —— 出现过的键全是必需、
   * 空数组是 `unknown[]`、只见过 `string` 就不会有 `| null`（同 `CompareSide.code` 那条）。
   * 与 {@link diff} 不是一回事：diff 说的是「产物文件会怎么变」，这一份是「这份响应本身长什么形状」。
   */
  typeSource?: HighlightedCode
  /** 生成那份声明时出的问题。**非空 ⇒ `typeSource` 不在** —— 静默少一块面板是要修的东西 */
  typeIssue?: string
  /** 这一发的 HTTP 收据。界面上那排「200 · 312ms · 9.7 KB」就是它 */
  http?: {
    status: number
    statusText?: string
    /** 从发出到拿到响应体的墙上时间。**含 prepare 的内部请求与重试** —— 那是人等的那段 */
    durationMs: number
    /**
     * **真实响应**（wire body，未经 decode / 裁剪 / 脱敏）序列化成 UTF-8 之后多少字节。
     * 0 表示一发都没打出去。原先数的是脱敏后的样本，于是一份 280 KB 的响应在收据上只报
     * 4 KB —— 数字与人的直觉对不上正是它被换掉的理由。
     *
     * **不是 {@link rawPayload} 那一份**，两者在三个 `decode` 端点上差得远（抖音 `search`
     * 实测 721 KB 的 multi-JSON 字符串 vs 解码后的对象）。这个数要回答的是「平台回了多大
     * 一坨东西」—— 那是传输事实，是「这一发贵不贵」的量，与我们把它解成了什么无关。
     */
    bytes: number
    /**
     * **展示样本**（{@link payload}，裁剪 + 脱敏后那一层）序列化后的字节数。只有 payload
     * 存在时才有（被入库判定拒掉的那发没有样本）。与 {@link bytes} 并排报出来 ——
     * 「差这么多」本身就是截断最直观的量。
     */
    sampleBytes?: number
  }
  /** 「即将写入的类型 diff」那块面板：字段变更列表读它 */
  diff?: DiffLine[]
  /**
   * 变了的每个产物文件的**完整前后源码**。「左右代码对比」那一档读它。
   *
   * 与 {@link diff} 同源、同一次计算产出 —— 一个说「哪些字段怎么变了」，
   * 一个说「文件整体长什么样」，两者不许各自推导。
   */
  diffFiles?: DiffFile[]
  /**
   * 这份样本**带来新形状了吗**。`false` ⇒ 它对类型的贡献是零，可以直接丢掉。
   *
   * 为什么不让前端自己判「diff 是不是空的」：产物文件头里有溯源块
   * （几份样本、参数哈希、录制日期），所以多录一份样本必然让 diff 至少多两行注释 ——
   * 哪怕形状一模一样。这个字段只数形状行，注释行不算。
   */
  shapeChanged?: boolean
  /** 会让下游编译红的那些变更 */
  breaking?: string[]
  /** 一发都没打出去时的错误文案 */
  message?: string
}

/** server 进程内仍待审核的一份样本。用于无浏览器环境下查看和继续处理最近结果。 */
export interface PendingSampleInfo {
  pendingId: string
  platform: string
  endpoint: string
  /** 待写入的样本路径 */
  path: string
  /** 请求参数由调用者提供，不含 server cookie */
  params: Record<string, JsonValue>
  outcome: RecordOutcome
}

/** `GET /api/pending` 的结果 */
export interface PendingResult {
  pending: PendingSampleInfo[]
}

/** `GET /api/pending?summary=true` 的轻量结果，供 CLI 列队列时避免生成高亮与类型声明 */
export interface PendingSummaryInfo {
  pendingId: string
  platform: string
  endpoint: string
  path: string
  params: Record<string, JsonValue>
  ok: boolean
  verdict: RecordOutcome['verdict']
  direction?: ResponseDirection
  shapeIndex?: number
  nextShapeIndex?: number
  shapeChanged?: boolean
  scrub?: RecordOutcome['scrub']
  http?: RecordOutcome['http']
  diffCount: number
  breaking: string[]
  message?: string
}

export interface PendingSummaryResult {
  pending: PendingSummaryInfo[]
}

/** `/api/record-batch` 的结果 */
export interface BatchResult {
  /** 缺种子的参数名。非空时一组都没录 */
  unseeded: string[]
  /** 参数矩阵的告知性信息（比如组合数被截断了） */
  notes: string[]
  outcomes: RecordOutcome[]
}

/** `/api/generate` 的结果 */
export interface GenerateResult {
  /** 写出的产物路径（相对产物根） */
  written: string[]
  /**
   * 清理掉的残留产物路径。
   *
   * 布局翻转时（补一份样本让判别式忽然可发现，`Comments_V0.ts` 变成
   * `guards.ts` + `<取值>/…`）上一次的文件必须消失 —— 留着的话平台 barrel 仍然导出它，
   * `tsc` 全绿而下游拿到的是旧类型。空数组是常态。
   */
  removed: string[]
  /**
   * 这次生成**顺手落盘**的样本路径（仓库相对）。
   *
   * 「生成类型」自己保存当前那一发（`server/index.ts` 的 `storePendingFor`）——
   * 原先要人先按一次「只保存样本」，而那两颗按钮说的是同一个意思。
   * 空数组是常态：这个端点没有待定样本时（人只是想重新生成一次）什么都不写。
   */
  storedSamples: string[]
  warnings: string[]
  summary: string[]
  /**
   * 这个动作**做不到**的那件事，每次都回。
   *
   * 放在契约里而不是靠前端拼：前端原先只在「没有 warnings」时才说这句，
   * 而样本超 90 天、注释孤立、样本读不了都很常见，于是这句最该说的话恰好被顶掉；
   * curl 用户则从来没见过它。
   */
  note: string
}

/* ------------------------------------------------------------------ 请求集合 */

/**
 * 一条请求记录的结论。**与 `packages/typegen/src/requests.ts` 的 `REQUEST_VERDICTS` 同值。**
 *
 * 手抄一份是那条零 import 铁律的代价（见文件头）。两份不会静默错开 ——
 * `server/index.ts` 两个方向各顶着一头：`/api/requests` 把校验器回的集合
 * `satisfies RequestsResult`（typegen ⊆ 契约），又把契约的 {@link RequestEntry}
 * 喂给 `appendRequest`（契约 ⊆ typegen）。任一边多一个取值，`pnpm typecheck` 就红。
 */
export type RequestVerdict = 'ok' | 'reject:risk-control' | 'reject:login' | 'reject:empty'

/**
 * 请求集合里的一条记录（`corpus/<平台>/<端点>.requests.json`）。
 *
 * **这是唯一进 git 的那一半：值是真值、不脱敏。** 所以只放公开内容（公开作品、公开账号、
 * 搜索关键词），凭证永不进 —— 后一条由校验器强制（命中就整条不收），不靠界面自觉。
 */
export interface RequestEntry {
  /**
   * 记录身份：真参数的规范哈希（12 位小写十六进制）。**server 算，客户端给的一律不算数**
   * （v2 校验器重算哈希并拒绝不一致，`typegen/src/requests.ts`）—— 界面上它不端上来当名字，
   * 只在撞名消歧与「照着 `.requests.json` 对」的证据位置出现
   */
  paramsHash: string
  /** 唯一面向贡献者的名字。可改、**可重复** —— 撞名时界面用 `paramsHash` 消歧 */
  label: string
  params: Record<string, JsonValue>
  recordedAt: string
  verdict: RequestVerdict
  sampleHash?: string
  shapeKey?: string
  note?: string
}

/** 一整份请求集合。`$comment` 是约定的注释键（JSON 没有注释） */
export interface RequestCollection {
  $comment?: string | readonly string[]
  version: number
  /** `<平台>/<端点>`，例如 `bilibili/videoInfo` */
  endpoint: string
  requests: RequestEntry[]
}

/** `POST /api/requests` 的结果 */
export interface RequestsResult {
  /** 集合文件的仓库相对路径。**没写成时也回**（`absent` 那一档），人要知道说的是哪个文件 */
  path: string
  /** 动作**之后**盘上那一份（`read` 就是现在那一份）。界面直接拿它刷列表，省一次往返 */
  collection: RequestCollection
  /**
   * 这次动作到底改变了什么。
   *
   * `absent` 是 `remove` 一个不存在的 `paramsHash` —— **那也回 200**（幂等，同 `/api/discard`
   * 那条既有约定），而且不写盘：写一遍只会把这个进 git 的文件白刷一次 diff。
   */
  effect: 'read' | 'added' | 'replaced' | 'removed' | 'absent'
  /**
   * 集合文件自身的问题（坏 JSON、坏条目）。
   *
   * 只有 `read` 会带着它回 200 —— 读的时候「这个文件坏了」正是最该说出来的话。
   * 写那几档在有问题时一律 4xx（拒绝覆盖一份没读懂的文件），所以那时这里必定是空的。
   */
  issues: string[]
}

/** `/api/store` 的显式写入模式 */
export type StoreMode = 'sample-only' | 'sample-and-params'

/** `/api/store` 的 JSON 请求体（不 import typegen，保持浏览器契约独立） */
export type StoreInput = { pendingId: string } & StoreOptions

/** `storeSample` 的第二个参数；保留判别联合，禁止 sample-only 携带 label */
export type StoreOptions = { mode: 'sample-only' } | { mode: 'sample-and-params'; label: string }

/** `/api/store` 的结果 */
export interface StoreResult {
  /** 样本写到哪儿了（仓库相对路径）。人要能把这句话粘进 `git status` 去找 */
  written: string
  /**
   * 请求集合里那一条追加进去了吗。
   *
   * `false` 在 `sample-only` 是明确选择的正常结果，此时 issues 可为空；在 `sample-and-params`
   * 则表示集合没动，{@link requestsIssues} 必须说明原因。样本在两种情况下都已经写入。
   */
  requestsAppended: boolean
  /** 集合文件的仓库相对路径。**只有真追加了才有** */
  requestsPath?: string
  /** 追加时替换掉了同参数哈希的旧条目（而不是追加第二条） */
  requestsReplaced?: boolean
  /** 集合没动的原因：凭证命中 / 盘上那份读不了。`requestsAppended: false` 时按模式解释 */
  requestsIssues: string[]
}

/** `/api/discard` 的结果。`existed: false` 也回 200 —— 「丢掉」这个动作在语义上是幂等的 */
export interface DiscardResult {
  discarded: boolean
  existed: boolean
}

/**
 * 一个**已提交**的类型产物文件。
 *
 * 「已提交」是这块面板的全部意义：界面原先对「这个端点已经有类型了」一无所知，
 * 于是人只能靠翻 `packages/response-types/` 判断自己是不是在重复劳动。
 */
export interface GeneratedFile {
  /** 相对产物根（`packages/response-types/src/generated/`）的路径，`/` 分隔 */
  path: string
  code: HighlightedCode
}

/** `GET /api/generated` 的结果 */
export interface GeneratedResult {
  platform: string
  endpoint: string
  /**
   * 这个端点现在有哪些产物。
   *
   * **空数组是正常状态**（61 个端点里只有 12 个生成过），所以那种情况不是 404 ——
   * 回 404 会让前端把「还没生成过类型」显示成一条错误，而它是这个工具最常见的起点。
   */
  files: GeneratedFile[]
  /** 读盘时出的问题（某个产物读不了）。空数组 = 都好，其中包括「一个产物都没有」 */
  issues: string[]
}

/* ------------------------------------------------------------------ 两组参数的对比 */

/**
 * 一处字段级差异。**方向词在这里是 `left` / `right`，不是 `generated` / `handwritten`。**
 *
 * 底下那份实现（`packages/typegen/src/flatten.ts:129` 的 `FieldDiff`）四个 `kind` 里有两个叫
 * `only-generated` / `only-handwritten` —— 那套词是为「生成 vs 手写」那张迁移清单起的，
 * 而且**方向是它刻意的语义**（`flatten.ts:148-155`：`only-handwritten` 是要人决策的一类）。
 * 这条接口比的是**同一个端点的两组参数**，两边都是生成的。原样透出去的话，界面上会写着
 * 「只有手写的有」而这里根本没有手写的一侧 —— 那不是措辞不好，是把答案说成了另一件事。
 *
 * 所以在 `server/compare.ts` 那个接缝上映射一层。代价是两套词，而它们**不会静默错开**：
 * 那张映射表声明成 `Record<FieldDiff['kind'], CompareFieldDiff['kind']>`，typegen 那边多一个
 * 取值就少一个键、`pnpm typecheck` 当场红（同 {@link RequestVerdict} 那条两头对顶）。
 */
export interface CompareFieldDiff {
  /** 字段路径。对象键用 `.` 连、跨数组加 `[]`，如 `data.pages[].dimension.width` */
  path: string
  kind:
    | /** 只有左边那组参数的类型里有 */ 'only-left'
    | /** 只有右边那组参数的类型里有 */ 'only-right'
    | /** 两边都有，类型不一样 —— 「`string` 变成了 `string \| null`」落在这一类 */ 'type'
    | /** 两边都有，可选性不一样 */ 'optionality'
  /**
   * 左边这一侧的说法，随 `kind` 变：`type` 时是渲染出来的类型表达式（`string | null`）、
   * `optionality` 时是 `必需` / `可选`、`only-right` 时**这个键整个不在**（那一侧没有这个字段）。
   */
  left?: string
  /** 右边这一侧的说法。规则同 {@link left}，`only-left` 时不在 */
  right?: string
}

/** 参与对比的一边 */
export interface CompareSide {
  /**
   * 样本文件名那 12 位十六进制（`metadata.paramsHash`）。**回的是真正比了的那一份**，
   * 不是请求里那个字符串 —— 两者一致是现在的实现，但这个字段该回答「比的是谁」。
   */
  sampleHash: string
  /**
   * 这一组参数**单独**生成的类型源码，已在 server 侧高亮。
   *
   * 「单独」是要紧的，见 {@link CompareResult.note}：它比合并出来的类型更严。
   */
  code: HighlightedCode
  /** 摊平之后这一侧有多少个字段。与 `same` 一起才读得懂差异清单的规模 */
  fields: number
  /**
   * 因为类型自引用而没有继续下钻的路径（`Reply.replies: Reply[]` 这种）。
   *
   * **空数组是常态**；非空表示这些路径**底下没有比过** —— 那是一处必须说出来的截断，
   * 同 {@link HighlightedCode.totalChars} 那条约定。
   */
  recursive: string[]
}

/** `POST /api/compare` 的结果 */
export interface CompareResult {
  platform: string
  endpoint: string
  left: CompareSide
  right: CompareSide
  /** 逐字段差异，按路径排序 */
  diffs: CompareFieldDiff[]
  /** 两边一致的字段数 —— 差异清单的分母，不给分母没法判断「差异小到可以合并」 */
  same: number
  /** 各类差异的条数，给一眼看的结论。数的就是 {@link diffs} 里那些 */
  counts: Record<CompareFieldDiff['kind'], number>
  /**
   * 这个结果**做不到**的那件事，每次都回（同 {@link GenerateResult.note} 那条约定）。
   *
   * 说的是 PRD 4.3：两边都是**单份样本单独生成**的类型，比合并出来的更严 ——
   * 于是差异清单里有一部分是「样本量不够」的影子，不是平台真的改了字段。
   * 放在契约里而不是让前端拼：curl 用户也该看到这句，而前端忘了写这句的代价是
   * 有人照着一份假差异去改类型。
   */
  note: string
}
