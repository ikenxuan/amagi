# `@ikenxuan/amagi-web` —— 响应类型控制台

本地开发工具，不发版。做一件事：**把「发请求 → 看清响应形状 → 决定要不要」这条路变顺手。**

主循环三步：**选端点 → 填参数发送 → 在「结果」栏里看响应、在「样本处理」栏决定留不留**。
决定留下就顺手写进 corpus，参数与结论记进**请求集合**（那个文件进 git），响应样本只留在本地。

## 版面：请求 40% / 右侧 60%，右侧再分响应 70% / 样本处理 30%

```
┌─────────┬──────────────────┬──────────────────────────────────────┐
│ 端点     │ 请求 40%          │ 响应 70%                             │
│ （搜索、 │ [发送][重置][连录] │ [响应][声明][结构][diff·N] 收据[生成][仓库▸]│
│  分组）  │ 参数表单          │ ──────────────────────────────       │
│         │ [集合 5]          │ [原始|样本] 响应 JSON（四个 tab 各自滚）│
│ 最近     │                  ├──────────────────────────────────────┤
│         │                  │ 样本处理 30%                          │
│         │                  │ 判定摘要 [只保存样本][丢掉][复制]       │
└─────────┴──────────────────┴──────────────────────────────────────┘
```

**页面本身不滚，三块各自滚**（`lg` 以上；判据全在 `src/lib/pane.ts`）。这不是审美：
上一版是「一列卡片往下堆」，批量录 24 组之后结果区有几十屏高，而人一次只看一份 ——
「往下滚很久滚不到底」是那个版面的必然结果，不是没调好。同时横向空间几乎全空着，
而「换一组参数再打一发」恰恰要表单与结果并排才顺。

主循环被明确成「发送请求 → 检查响应 → 处理样本」三步，**每一步有自己可拖拽的空间**：
两处分隔条都可拖、尺寸分别持久化（`amagi-panes-horizontal` 与 `amagi-result-stack-vertical`），
用户拖过的比例优先于默认值。样本处理区**未发送时也占着那 30%**（一句空态），首发之后版面不跳。

为什么样本处理要独立成栏：它原先被压成「结果」栏底下的一条动作带，长诊断（一屏脱敏告警）
会挤占响应的阅读空间，也不能单独调高。现在它是一格完整面板：能保存时给两条互斥路径
（`只保存样本` 一键、`保存并共享参数` 只填一句中文说明 —— 身份是 server 算的参数哈希，
没有英文名可填）；不能保存时**常驻只有摘要**（结论、平台状态），讲原理的一律进 tooltip。

「保存 / 丢掉 / 批量 / 生成 / 对比 / 集合」**一个都没删**，它们退到了各自的位置：「这份样本」
的动作（保存 / 丢掉 / 复制 / 共享参数）在「样本处理」栏，仓库的两页（已提交 / 对比）在
标题行「仓库」开的抽屉里，端点级的动作（批量 / 集合）在请求栏，「生成」贴着它的产物 ——
结果栏标题行的类型声明旁边。那是这个工具的第二层（这份样本要不要进 corpus），
而它原先与第一层（打一发看看）混在同一列，于是最常做的事和偶尔做的事一样显眼。

窄屏（`lg` 以下）上三块叠成三行、页面照常滚 —— 在那个宽度上锁死视口高度会让每栏只剩几行可见。

## 一条命令起两个进程

```bash
pnpm console
```

前后端是**两个进程**，这不是选择：`packages/core` 是 Node-only（axios / express /
protobufjs / node:crypto），打不进浏览器包。所以上面那条命令做的是「一个父进程看着两个
子进程」（`scripts/console.mts`）—— 合并的是你要敲的命令，不是进程本身。

它顺手解决三件事：`build:core` 只跑一次（原先两条命令各跑一遍，而那是最慢的一步）；
**同生共死**（`tsx watch` 因为语法错误退出之后 Vite 还在跑、界面照常打开而每个请求 500，
这种骗人的状态没了）；输出带 `[server]` / `[web]` 前缀，「端口被占」是谁在说分得清。

参数原样透传给 Node 侧（需要参数的只有它）：

```bash
pnpm console --port 7346 --token <至少 8 位>
```

两侧也可以分开起（想单独重启一边、或者只要其中一个时）：

```bash
pnpm console:server   # Node 侧（发请求、算 diff、写盘）。默认只监听 127.0.0.1:7345
pnpm console:web      # 浏览器侧（Vite dev server，把 /api/* 代理到上面那个）
```

分开起时**两个都要起**。只起浏览器侧的话界面能打开，但每个请求都会失败 ——
而且失败的样子会骗人：Vite 的代理打到一个空端口时报 `Failed to fetch`，
打到**另一个在监听的服务**上时（比如 core 的 `pnpm dev` 占着 4567）会回那个服务的
404 HTML。所以 `lib/api.ts` 里专门有一层 `readableError`，
认出「这是 HTML 不是 server 的响应」并直接告诉你去起 server。

`build:core` 是两侧都要的前置 —— core 的 `exports` 里那个 `development` 条件
（指向 `src/index.ts`）在 Node 与 tsx 下默认不启用，所以它得先构建出 `dist`。
`packages/docs` 的 `dev` / `build` / `typecheck` 三个 script 也都是这么开头的。

## 无浏览器环境用 CLI

`packages/web` 的 Node server 已经包含录制、判定、脱敏、响应方向与形状选择、样本保存、请求集合、类型生成、已生成类型读取、样本结构查看和样本对比。CLI 只是这套 HTTP API 的终端适配层，所以它与浏览器控制台共享同一套业务逻辑。

CLI 需要 Node.js `>=22`。它面向 AI Agent，默认输出使用低 token 的 Agent-friendly TOON。TTY 中的数据输出遵循 Incur 的 `agent-only` 策略，管道、MCP 和显式格式请求仍会返回结构化结果。

先让 server 常驻，再在另一个终端运行 CLI：

```bash
pnpm console:server
pnpm console:cli --help
pnpm console:cli endpoints list --json
```

默认连接 `http://127.0.0.1:7345`。也可以用 `--url` 或环境变量 `AMAGI_CONSOLE_URL` 指向别的 server，用 `--token` 或 `AMAGI_CONSOLE_TOKEN` 传远程 server 的口令。全局选项可以放在命令前或命令后：

```bash
pnpm console:cli --url http://127.0.0.1:7356 endpoints list --json
```

`--json` 输出适合脚本和 AI 工具继续处理。`--schema` 返回当前命令的输入和输出 Schema，`--llms` 输出完整的 Markdown 命令说明。Incur 还提供 `--mcp`、`mcp add` 和 `skills add`，可以把 CLI 注册为 stdio MCP server 或生成 Agent Skill。MCP 使用 progressive discovery，Agent 先搜索命令目录，再按需读取单个命令的 Schema，最后调用对应工具，避免一次加载所有命令参数。

CLI 返回 JSON 响应正文和 TypeScript 源码，不携带浏览器专用的 Shiki HTML。CLI 不返回 cookie 值，只返回是否存在、长度和来源。

命令树对应 Web 控制台的业务动作：

```text
endpoints list|search|show
record one|batch
pending list|show|update|store|discard
cookies status|set|clear
requests list|get|groups|upsert|remove
types generate|show
samples inspect|compare
```

常用录制流程如下：

```bash
pnpm console:cli endpoints show bilibili videoInfo --json
pnpm console:cli record one bilibili videoInfo --params '{"bvid":"BV1xx411c7mD"}'
pnpm console:cli record one bilibili videoInfo --params-file params.json --save --generate
pnpm console:cli record one bilibili videoInfo --params - --json < params.json
pnpm console:cli record batch bilibili videoInfo --save
```

`record one` 默认只预览结果，会回传 `pendingId`。参数来源按以下优先级合并，当前端点 schema 中对应的首个配置 seed 值、`--request-hash` 指向的请求集合预设、`--params` 或 `--params-file` 的显式参数。`--omit` 会在发送前移除可选字段，必填字段不能省略。无参数端点会使用空对象参数。

`--save` 保存样本，`--share "说明"` 同时保存样本和请求参数，`--generate` 保存这次待审核样本并生成该端点的类型。`--direction success|error` 可以在录制后声明响应方向，`--shape-index <n>` 选择类型形状序号，`--shape-choice merge|separate` 选择合并现有形状或新建形状。批量录制使用端点的配置 seed 矩阵。

待定样本也可以拆成多条命令处理：

```bash
pnpm console:cli pending list --json
pnpm console:cli pending show <pendingId> --json
pnpm console:cli pending update <pendingId> --direction success --shape-choice merge
pnpm console:cli pending store <pendingId>
pnpm console:cli pending store <pendingId> --share "公开视频样本"
pnpm console:cli pending discard <pendingId>
```

`pending list` 只返回队列摘要，不会为每条样本重新生成类型声明和语法高亮。`pending show` 会返回完整响应、脱敏样本、类型声明、类型 diff 和 HTTP 收据。`samples inspect <pendingId> --raw` 查看原始响应，默认查看脱敏样本。也可以对本地 JSON 做结构树查看：

```bash
pnpm console:cli samples inspect --payload '{"code":0,"data":{"id":1}}' --json
pnpm console:cli samples inspect --payload-file response.json --json
```

待定样本放在 server 的进程内存中，录制、修改方向、保存或丢弃需要连接同一个常驻 server。server 重启后这些 `pendingId` 会失效。请求集合和类型产物会写入仓库，`cookies status` 显示存在状态、长度和来源，凭证值留在 server 与 `packages/web/.env` 内：

```bash
pnpm console:cli cookies status --json
pnpm console:cli cookies set bilibili --value-file bilibili.cookie
pnpm console:cli cookies clear bilibili --json
pnpm console:cli requests list bilibili videoInfo --json
pnpm console:cli requests get bilibili videoInfo <paramsHash> --json
pnpm console:cli requests groups bilibili videoInfo --json
pnpm console:cli requests upsert bilibili videoInfo --params '{}' --label "公开视频" --verdict ok --json
pnpm console:cli requests remove bilibili videoInfo <paramsHash> --json
pnpm console:cli types show bilibili videoInfo --json
pnpm console:cli types generate bilibili videoInfo --pending-id <pendingId> --json
pnpm console:cli samples compare bilibili videoInfo <leftHash> <rightHash> --json
```

`requests upsert` 必须显式传 `--params` 或 `--params-file`，即使端点没有参数也要传 `--params '{}'`。paramsHash 由 server 根据参数计算，CLI 不要求 Agent 自己计算哈希。`types generate` 可以用重复的 `--pending-id` 先保存指定的待定样本，再生成端点类型。`samples compare` 会返回字段级差异和两份独立的 TypeScript 声明。

完整命令可以运行 `pnpm console:cli --help` 查看。CLI 通过调用一个常驻 server 工作，server 的生命周期、端口、绑定地址和口令由调用者控制，多个命令共享同一个 pending 样本队列。主题、面板拖拽、URL 状态和剪贴板属于浏览器交互，没有对应的 CLI 业务命令。

### 端口被占用时

不会只说一句「被占用了」——它会查出占用者 PID，并给一条能直接粘贴执行的命令
（Windows 是 `taskkill /PID <pid> /F`，macOS / Linux 是 `kill -9 <pid>`），
四周画框、上下留空行，这样它不会被前面几十行构建日志推着滚过去。判定在
`server/port.ts`（`describePortInUse` 与 `killCommandFor` 是纯函数，14 条测试）。

**最常见的成因不是「你起了两遍」，是幽灵进程**：VSCode 的 auto attach 会给终端里的
node 注入 `--inspect`，这种进程收到终止信号后会先打一句
`Waiting for the debugger to disconnect...` 并**继续占着端口**，而在 VSCode 里
「停止调试」只断开调试器、不结束它。它在任务管理器里只是一个普通的 `node.exe`，认不出来
—— 所以提示里必须带上真实 PID。

检查跑在 `build:core` **之前**：构建要几秒、刷几十行日志，而端口被占是必然失败的。

## cookie 在界面里配，写进 `packages/web/.env`

右上角「Cookie」抽屉里填，保存后写进 `packages/web/.env` 并**立刻对当前进程生效**，不用重启。
`packages/web/.env.example` 是模板（进 git），`packages/web/.env` 本身被 gitignore 挡着。首次配置可从仓库根运行 `cp packages/web/.env.example packages/web/.env`。

也可以直接写 `packages/web/.env`。`record-corpus.mts` 只读取 shell 提供的环境变量，不读取这个文件：

```bash
AMAGI_COOKIE_DOUYIN=...
AMAGI_COOKIE_BILIBILI=...
AMAGI_COOKIE_KUAISHOU=...
AMAGI_COOKIE_XIAOHONGSHU=...
```

**进程环境变量压过 `packages/web/.env`**（所有 dotenv 实现的一致行为）。所以 shell 里 export 过之后，
在界面上改那一项不会生效 —— 抽屉里会标出「来自进程环境变量」并说清这件事。

三条纪律：

- **值一个字都不回给前端。** 接口只回「有没有、多长、从哪来」。长度有用
  （`sessionid=…` 少一截时看得出来），值本身在页面上没有任何用途、只是多一个泄漏面。
- **写之前先确认 `packages/web/.env` 真被 git 忽略。** 判据是仓库根 `.gitignore` 里有一条光秃秃的 `.env`；
  找不到就拒绝写并说清原因（server 端拦，curl 也绕不过去）—— 往一个会被提交的文件里写
  cookie 是不可撤销的。
- **重写时保留文件里其它的行**（包括注释）。`.env` 是人手改的文件，整体覆盖会吃掉别人写的东西。

没有某个平台的 cookie 也能用——那些端点大多会拿回登录页或风控页，而入库判定会把它们拒掉，
界面上会说清是哪一类。

## 绑在回环上**不等于**别人碰不到

三道闸，正常使用永远不会碰到，但它们拦的东西是真的。判定全在 `server/guard.ts` 的
`checkRequest` 里（纯函数，22 条测试盯着）：

- **DNS rebinding**：任何网页都能把自己控制的域名解析到 `127.0.0.1`，然后从那个页面往
  `http://攻击者域名:7345/api/record` 发请求 —— 浏览器认为同源（域名没变），
  而请求真的打到了本机这个服务上。于是那个页面能用**你的 cookie** 发请求、
  能让服务往 `corpus/` 与 `packages/response-types/` 写文件。
  所以回环模式下只认回环 `Host`（`127.0.0.1` / `localhost` / `[::1]`），别的一律 403。
- **跨站写请求**：`POST` 带了 `Origin` 且主机名不是回环时拒绝。无 `Origin` 的放过 ——
  那是 curl 与本机脚本，浏览器发跨站请求时一定带它。
  **有口令时这道闸让路**：口令不是 cookie，浏览器不会替攻击者页面带上它，那道闸更强
  （这也是绑局域网时界面能用的原因 —— Vite 的 `changeOrigin` 只改 `Host` 不改 `Origin`，
  所以从另一台机器打开时 `Origin` 是那台机器看到的局域网地址）。
- **免预检的跨站写**：写接口只收 `content-type: application/json`，别的一律 415。
  这一条补的是 `Origin` 闸的漏洞：`Origin` 只比得了主机名、比不了端口
  （合法前端在 Vite 的 5173，本来就与 API 端口不同源），于是本机任何一个
  `http://localhost:<别的端口>` 的页面都能过那道闸 —— 而 `text/plain` 属于 CORS
  安全列表值，**不触发预检**，请求会真的打出去。要求 JSON 之后跨源请求必须先预检，
  而这个服务从不回 CORS 头，浏览器自己就拦了。
  用 curl 打写接口时记得带上这个头。

绑局域网时第一条不适用（那时 Host 就是那个局域网地址），改由口令把关。

## 绑局域网必须给口令，否则拒绝启动

```bash
pnpm --filter @ikenxuan/amagi-web server --host 0.0.0.0 --token <至少 8 位>
```

这是**硬拒绝**而不是告警：这个服务能拿本机 cookie 发请求，裸奔在局域网上等于把账号借出去。
给了口令之后每个请求都验（query 参数 `token` 或请求头 `x-amagi-token`）。

口令**不会打进启动日志** —— 那会让它进终端回滚、进截图、进任何贴出来的日志。

## 就地生成：它做什么、不做什么

「生成这个端点的类型」只碰**这一个端点**的目录（`packages/response-types/src/generated/<平台>/<Endpoint>/`）。
两件事要知道：

- **它会清掉那个目录里的残留。** 补一份样本让判别式忽然可发现之后，布局会从
  `Comments/Comments_V0.ts` 翻成 `Comments/guards.ts` + `Comments/<取值>/…` ——
  旧文件留着的话平台 barrel 仍然导出它，`tsc` 全绿而下游拿到的是**旧类型**。
  清理范围只有那个端点目录、只删 `.ts`、路径至少三段（所以根 barrel 与平台 barrel
  在判据上就碰不到）。清掉了什么会在结果里列出来。
- **两层 barrel 的完整性只有全量 `pnpm gen:types` 能保证。** 这个动作不重写它们 ——
  `planCorpusTypes` 只喂了一个端点，它产的 barrel 描述的是「这棵树只有这一个端点」，
  写下去会把别的端点整个抹掉。所以录完一轮之后仍然要跑一次全量。
  这句话每次都在结果里，不是只在没有告警时才说。

「结果」栏的四个 tab 与「仓库」抽屉说的是四件不同的事，别混：

- **声明**（tab）—— 刚打回来的这一份响应**单独**跑一次生成器得到的声明（`RecordOutcome.typeSource`，
  `server/declare.ts`）。它就是「这段 JSON 的类型是什么」这个问题的直接答案。
- **已提交**（「仓库」抽屉）—— `packages/response-types/` 里**当前提交**的那一份（`GET /api/generated`）。
  它回答「我是不是在重复劳动」。**它与「声明」不可直接比**：这一份由这个端点的全部样本
  **合并**而来，比单份样本严不了 —— 出现过的键全是必需、空数组是 `unknown[]`、
  只见过 `string` 就不会有 `| null`。那句话在这一页顶上的 tooltip 里。
- **diff**（tab）—— 留下这份样本会让产物文件**变成什么样**。它与「生成类型」读**同一份**
  `.doc.json`（`discriminantPath` 决定文件布局）—— 两条路不读同一份的后果实测过：
  界面上显示一棵判别联合目录树，而生成出来的是单类型。默认是**字段变更列表**
  （路径 + 前 → 后，可按新增 / 删除 / 类型 / 可选性筛选）；另一个视图是**左右代码对比**
  （同一份 `diffFiles` 的完整前后源码，桌面并排、窄屏上下，纵向滚动同步）。
- **对比**（「仓库」抽屉）—— 同一个端点两组参数各自的形状差在哪。

`corpus/seeds.json` 写坏了（一个尾逗号就够）会在界面上说清楚，不再退化成
「所有端点都缺种子 · 0 组」—— 那是**当时**界面上的原文，那个标签现在叫「缺少参数」
（它说的是「必填参数没有可用取值」，而不是「`seeds.json` 里没写」）。
那份文件的解析错误原先被整段吞掉了，而它恰好报得出「`params` 拼成了 `parms`」这类最难查的手误。

## 接口一览

全部在 `server/index.ts` 的 `handle` 里，一条路由一段。前三条是只读的，写在
`method !== 'POST'` 那道判断**之前** —— 副作用是 `PUT /api/generated` 也能拿到那份数据
（只读、不是安全问题，但将来加 REST 风格路由时得记着这个先后，`server/index.ts:466-468`）。

| 接口                     | 做什么                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/endpoints`     | 注册表 → 端点清单：schema、种子、已入库样本数、缺哪些参数                                                                                                                                                                                                                                                                                                                |
| `GET /api/cookies`       | cookie 状态：有没有、多长、从哪来。**一个字节的值都不回**                                                                                                                                                                                                                                                                                                                |
| `GET /api/generated`     | 这个端点**已提交**的类型产物，高亮由 server 渲好。一份都没有回空数组而不是 404                                                                                                                                                                                                                                                                                           |
| `POST /api/cookies`      | 写 `.env`。唯一会把凭证写到盘上的一条路                                                                                                                                                                                                                                                                                                                                  |
| `POST /api/record`       | 发一次请求 → 入库判定 + 脱敏统计 + 类型 diff + 高亮好的样本（`payloadHighlight`）+ **这一发单独生成的类型声明**（`typeSource`，出问题时是 `typeIssue`）+ HTTP 收据（`http`：状态码 / 墙上耗时 / **真实响应与样本两个体积**，失败那条路上也回）。**`payload` 是裁剪 + 脱敏后的样本**（每个数组只留前 3 条），全量原始响应在 `rawPayload`、裁了哪些数组在 `payloadTrimmed` |
| `POST /api/record-batch` | 按参数矩阵连录，每组之间隔 1.5 秒（给风控留的余量）                                                                                                                                                                                                                                                                                                                      |
| `POST /api/direction`    | 响应回来之后把待定样本标成 `success` / `error`，并重算声明、diff 与 `shapeChanged`。方向只由开发者声明，不看 HTTP 状态或响应内容                                                                                                                                                                                                                                         |
| `POST /api/store`        | 待定样本落盘。**显式 mode**：`sample-only` 只写样本；`sample-and-params`（带非空 `label`）写样本之后按 `paramsHash` 往请求集合 upsert 一条                                                                                                                                                                                                                               |
| `POST /api/discard`      | 丢掉待定样本。未知 id 也回 200 —— 这个动作在语义上是幂等的                                                                                                                                                                                                                                                                                                               |
| `POST /api/requests`     | 请求集合的读写，`op` 三档：`list` / `upsert` / `remove`。身份是 `paramsHash`（upsert 送 `params` 由 server 重算，remove 直接送哈希）                                                                                                                                                                                                                                     |
| `POST /api/compare`      | 两个 `sampleHash` 的**字段级**对比（路径级、名字无关，不是行差）                                                                                                                                                                                                                                                                                                         |
| `POST /api/generate`     | 就地生成这一个端点的类型。**先把这个端点还在内存里的待定样本落盘**（`storedSamples` 回报落了哪几份），再合并全部样本生成 —— 所以界面上没有单独的「保存样本」那一步                                                                                                                                                                                                       |

五处值得单独记：

- **`/api/record` 的 `payload` 是样本，不是原始响应。** 它是「先裁剪（`trimSample`，每个数组
  留前 3 条 + 形状没见过的条目）再脱敏」之后的那一份 —— 入库的就是它，界面上「响应」页的
  「样本」档显示的也是它。全量原始响应在 `rawPayload`（未裁剪、未脱敏），「响应」页**默认
  显示原始、可切样本**；有裁剪时（`payloadTrimmed`）「样本处理」栏多一枚「已截断」Chip（如
  `emoji_list 371→3`），收据把真实响应与样本两个体积并排报出来。复制按钮跟着当前视图走，
  标签说清复制的是「原始」还是「样本（裁剪 + 脱敏后）」。缺 `rawPayload` 的那几条路
  （旧 server、`compute`、一发都没打出去）回落样本视图，切换不渲。
- **`/api/record` 回的「类型声明」与「类型 diff」不是一回事。** `typeSource` 是**这一份响应
  单独**跑一次生成器（`server/declare.ts`，纯函数、不读盘、不落盘）—— 界面「结果」栏的「声明」tab。
  `diff` 是「留下这份样本会让产物文件变成什么样」。一个已经有类型的端点上后者可能只有两行
  溯源注释，而前者仍然是一整份可以直接读、直接抄走的声明。生成失败时回 `typeIssue`
  而不是静默少一个字段 —— 那一页会把失败原因显示出来。
- **`/api/store` 现在做两件事，但只做你显式选的那件。** `mode: 'sample-only'` 只写样本 ——
  那是正常完成，不是失败（静默跳过会让人以为参数已经进 git）；`mode: 'sample-and-params'`
  先写样本、后按 `paramsHash` upsert 集合条目：`sampleHash` 是指向样本的指针，
  反过来的顺序会造出指向不存在文件的指针。追加没成时**待定条目留着**，
  因为样本已经落盘，参数改一处只该花人一次点击。
- **读集合也走 POST**（`op: 'list'`），不新加 GET —— 上面那个「GET 在 POST 判断之前」的既有
  顺序这一轮不碰。代价只是多两道闸（`Origin`、`Content-Type`），而这条路只有界面在走。
- **状态码分两档，这个区分是有用的**：`400` = 改你的输入（凭证命中、mode / label / `paramsHash`
  不合法、`verdict` 不认识、两个下拉框选了同一份样本）；`409` = 先去修盘上那个文件
  （集合是坏 JSON、有坏条目，或 v1 迁移冲突）。后者不是调用方的错，修法也完全不同。
  `404` 留给「没有这个端点 / 没有这份样本」。

## 包里两个半边

```
server/     Node 侧。依赖 core（注册表 + 执行管线）与 typegen（纯函数生成）
  index.ts      HTTP 路由、命令行、内存里的待定队列
  record.ts     唯一非纯的地方：发一次请求，拿 wire body 与 decode 之后的响应
  outcome.ts    拿到响应之后的**全部判断**（纯函数，有测试）
  compare.ts    两份样本的字段级对比（纯函数，有测试）
  declare.ts    一份响应 → 它的 TypeScript 声明（纯函数，有测试）。「声明」tab 就是它
  batch.ts      批量录制的循环（纯函数，有测试）
  guard.ts      三道闸与口令的判定（纯函数，有测试）
  port.ts       端口被占用时那段提示（纯函数，有测试）
  highlight.ts  shiki 高亮。**只在这一侧**，浏览器包因此一个字节都不涨（理由在文件头）
  endpoints.ts  注册表 → 前端能渲染的端点清单
  storage.ts    读写样本、请求集合与产物
  env.ts        读写 `.env`（唯一会把凭证写到盘上的地方）

scripts/
  console.mts   `pnpm console` 的父进程：起两个子进程、同生共死、输出加前缀
  cli.mts       无浏览器 CLI：调用常驻 Node server

shared/     两边唯一共享的东西
  contract.ts   线上契约。**一个 import 都没有，必须保持这样**（见下）

src/        浏览器侧。Vite + React + Tailwind CSS v4 + @heroui/react
  App.tsx                    版面（两栏 + 左栏导航）+ 动作编排
  lib/pane.ts                「一块面板」的唯一定义：每栏自己滚、页面不滚的那几个 class
  lib/urlState.ts            界面状态 ↔ URL（见下）
  lib/api.ts                 HTTP 客户端，含「后端没起」的可读诊断
  lib/theme.ts               主题三档的判定（纯函数，有测试；见下）
  components/EndpointList     左栏：搜索 + 按平台折叠
  components/HistoryList      左栏底下的「最近」：发过的每一发一行，选哪一行决定右边两栏
  components/RequestPane      「请求」栏：顶部动作行（发送/重置/连录）+ 参数表单 + 集合抽屉
  components/ResultPane       「结果」栏：响应（原始 / 样本两档，默认原始）/ 声明 / 结构 / diff 四个 tab + 生成类型 + 仓库抽屉入口
  components/SamplePane       「类型产出」栏：响应方向（成功 / 错误）+ 生成类型（自己落盘这一发）/ 共享参数 / 丢掉 / 复制 + 判定证据 + 不可保存的紧凑诊断（摘要 + 分组详情 + 复制详情）
  components/RepoDrawer       「仓库」抽屉：已提交 / 对比 两页（说的不是这一发）
  components/ParamForm        由 JSON Schema 派生的表单（逐字段错误；数字只给有界的上步进器；按钮由请求栏顶部经原生 form 关联）
  components/Result           「结果」栏共用的块：响应 JSON、类型 diff、两条复制、「保存并共享参数」表单（只填一句说明）
  components/RequestTable     这个端点的请求集合。身份是参数哈希、名字是说明（撞名带哈希消歧）；四档 verdict 同一等，删除要确认
  components/ComparePanel     「仓库」抽屉的「对比」页：同端点两组参数各自的类型 + 逐字段差异
  components/GeneratedPanel   「仓库」抽屉的「已提交」页：这个端点已提交的产物
  components/CodeBlock        server 渲好的高亮 HTML 的唯一落点（连同「截断了」那句话）
  components/ThemeSwitch      深色 / 浅色 / 跟随系统
  components/CookieDrawer     cookie 配置
```

<!-- 这一条值得单独记：它让整个界面白屏，而控制台一条错误都没有 -->

### `Toast.Provider` 必须自闭合，不能包住界面

HeroUI v3 的 `Toast.Provider` **只渲染 toast 那一小块区域**，它的 `children` 类型是
`ReactNode | ((props: { toast }) => ReactNode)` —— 那是「一条 toast 长什么样」的插槽，
不是提供 context 的包装层。把 `<main>` 塞进去的后果是：队列为空时 children 一次都不被调用，
整个页面渲染成**零字节**，而且**控制台一条错误都没有**（它不认为出了错，它认为没东西要渲染）。

正确写法是让它当自闭合的兄弟节点（`App.tsx` 里就是这么写的）。`toast(...)` 走的是
模块级全局队列、不依赖 React context，所以调用点不需要在它的树里。

### 主题三档：判定有两份，改一处要改两处

深色 / 浅色 / 跟随系统，走 `@heroui/react` 自带的 `useTheme`（不引 `next-themes`）。
`localStorage` 里存的是**意图**、可以是 `system`（存解析结果的话系统偏好变了它不跟），
键名 `heroui-theme` 不是我们能选的 —— `useTheme` 把它写死了。

判定（`resolveTheme`）在 `src/lib/theme.ts`，而 `index.html` 里那段 pre-paint 内联脚本
**照抄了一份**：它必须在 bundle 下载之前跑完，否则设了深色偏好的人首帧会闪一下白，
而 import 那个文件就等于又要等 bundle。两份必须逐字一致 —— 脚本先给 `<html>` 加一个主题类、
`useTheme` 随后又加一个别的，就会叠成 `class="light dark"`（`applyThemeToDOM` 只移除
「**它自己**上一次加的那个」，首次执行时那个 ref 是 `undefined`）。同理 `<html>` 上
**刻意没有**写死的主题 class，`src/index.css` 里也**刻意不再**声明 `dark` 变体
（HeroUI 自己那份更完整，重新声明会把它收窄成只剩 `.dark *`，于是 `<html class="dark">`
**自身**上的 `dark:` 工具类不生效）。

## 界面状态存在 URL 里

选中的端点（`?endpoint=bilibili/comments`）、左栏开合（`?nav=off`）、
折叠的平台分组（`?collapsed=douyin,kuaishou`）都在查询参数里。

理由很实在：这个工具的日常动作里**刷新很频繁**（改了 `seeds.json`、换了 cookie、
想看新的样本数），而每次刷新都把这些清空等于每次都要重新点一遍。
进了 URL 才有三件事：刷新后还在、能分享给别人、浏览器前进后退能用。

用 `replaceState` 而不是 `pushState` —— 折叠一个分组不该在历史里留一条记录，
否则「后退」就变成「逐个撤销我的折叠操作」。

左栏还能用 `[` 键收起（输入框里按不触发）。

`shared/contract.ts` 为什么不能有 import：试过让前端直接 `import type` server 的类型
（声明处只有一处，看着更好），不行。`import type` 运行时确实被擦掉，但 **tsc 仍要编译整条
import 图**，于是浏览器侧的 tsconfig（没有 `types: ["node"]`，那正是它存在的理由）会去编译
core 的签名算法，报几十条「Cannot find name 'Buffer'」。契约必须独立成一层。

同理 `tsconfig.app.json` 与 `tsconfig.node.json` 分成两份也不是洁癖：合成一份就等于允许
前端代码读 `process.env` / `Buffer`——**编译期绿、浏览器里炸**。反方向的代价小得多
（server 误用 `document` 在 Node 里第一行就 ReferenceError），所以 Node 侧的 `lib` 里
反而留着 DOM（core 用了 fetch 的 DOM 类型）。

## 样本落在哪

`corpus/<平台>/<端点>/<12位参数哈希>.json`，**不进 git**（`.gitignore:50-55` 那条
`corpus/**/*.json`）。三条例外都是「人或机器一条条维护、要给别人看」的东西：人写的
`corpus/seeds.json`、注释 sidecar `corpus/<平台>/<端点>.doc.json`，以及请求集合
`corpus/<平台>/<端点>.requests.json`（下一节）。样本本身是本地缓存：跨会话累积，
供重新生成与排查。

**别清掉它**：生成器是「N 份样本一次性进去」，没有 TS → 形状树的反解析。
样本丢了就只能重录，而重录不一定能撞回同一批变体。

类型产物落在 `packages/response-types/src/generated/`，**进 git**。
界面上「生成这个端点的类型」只写这个端点的产物；整棵树的一致性仍然要跑 `pnpm gen:types`
（那条命令会先清空整棵树再全量写，barrel 的完整性只有它能保证）。

## 请求集合：参数进 git

`corpus/<平台>/<端点>.requests.json`（与样本目录同级，同 `*.doc.json` 那条约定）。
它回答样本回答不了的那个问题：**别人拿什么参数才能重放出这份响应。**

样本给不出这个答案，两条原因都不小：**样本不进 git**，所以它那份 `metadata.params`
（这一轮起也是真值了，凭证键仍然连值带键整棵子树删掉）只有录它的那台机器看得见；
而且只有成功的那几发才有样本 —— 被拒的请求压根没生成，而那恰恰是最该给下一个人看的记录。
所以集合是**另一个文件**、另一套真值观：

- **进 git，值是真值。** 于是只放公开内容：公开作品、公开账号、搜索关键词 ——
  这也正是这个工具的全部请求参数的形状（视频 ID 这类互联网上直接搜得到的东西）。
  这三句话也写在文件自己的 `$comment` 里 —— 改这个 JSON 的人手上通常只有那个 JSON。
- **凭证永不进。** 判据在校验器内部（`typegen/src/requests.ts` 的 `findCredentialKeys`，
  嵌套对象与数组一起下钻，命中就整条不收），不靠界面自觉：这个文件进 git，提交出去收不回来。
  报错里只有**路径**（`headers.cookie` 这种），从不回值。
- **被拒的那几条一样留着，而且与 `ok` 同一等。** `verdict` 四档 `ok` / `reject:risk-control` /
  `reject:login` / `reject:empty`（`typegen/src/requests.ts:42`）—— 「我试过这组参数，
  拿回的是风控页」正是这个文件里最有用、而今天一个字都不留的那部分。那几条没有 `sampleHash`
  是正常状态而不是缺失：被拒的请求压根没生成样本。
- **不扩 `seeds.json`。** 那个文件的约束是「一律用公开账号与公开作品」，而集合必然含依赖图
  长出来的中间 ID（`cid` / `aid` / `oid`）。「值要不要进 git」这道决策得能单独拍，所以是两个
  文件、两个校验器（详细权衡在 `typegen/src/requests.ts` 的文件头与 PRD 三）。

界面上也有两条清楚分开的路：「样本处理」栏点「只保存样本」只把响应样本落在本地
（`sample-only`）；展开同栏的「保存并共享参数」、只填一句中文说明（`sample-and-params`），
则由 `/api/store` 在写样本之后把当前参数追加进这个集合。**身份是参数哈希，不需要人填**：
server 从待定样本的真值参数算 `paramsHash`，同参数幂等 —— 同哈希会整条替换；
凭证键命中或盘上集合有问题时，样本照常写入、集合一个字节都不动，并保留待定条目供修正后重试。

剩下几条纪律全是从「它进 git」推出来的：

- **要么整条写进去，要么一个字节都不动**（`server/storage.ts` 的 `appendRequest`）。
  校验的是**即将写盘的那些字节**（序列化 → `JSON.parse` → 校验器），所以凭证那道闸真的生效
  而不靠调用方自觉。盘上那份有任何问题一律不写 —— 写回去等于替人改文件（坏 JSON 会把人手写的
  那几条整个抹掉），先去修它（那就是 `409` 那一档）。
- **幂等按 `paramsHash`**：同哈希已存在就整条替换、不追加第二条（说明可以重复，身份不依赖它）。
  v1 文件（人填英文 `id` 的那一版）在读取时自动迁移：按每条的 `params` 重算哈希；
  两条 v1 记录算出同一个哈希是**迁移冲突**，拒绝静默覆盖，要人手工选保留哪条。
  任一次成功写操作都以 version 2 原子重写整个文件。
- **坏条目分两档**：`paramsHash` / `label` / `params` / `recordedAt` / `verdict` 错了整条不收
  （哈希会被重算，对不上的不收 —— 机器身份不信客户端）；`sampleHash` / `shapeKey` / `note`
  只丢那个字段、条目留着 —— 这个文件最有价值的部分是「什么参数 + 什么结论」，
  为一个多余的哈希把那句结论整条丢掉是本末倒置。
- **`shapeKey` 由 server 算，客户端给的一律忽略**（`server/index.ts` 的 upsert 段）。它是「这组参数
  渲出来的类型的指纹」（`sk1-` + 16 位，`typegen/src/shape.ts`），用途是「同指纹 ⇒ 类型逐字节
  相同 ⇒ 可以建议合并」：算它要跑生成器，客户端手上没有、拿到一个值也无从验证，而算错的代价
  是最贵的那种 —— 人照着「可以合并」去合，丢掉的是一份真实响应，重放一次也换不回来。
  当场算不出来时会沿用盘上同 `paramsHash` 那条的值，前提是它还指着同一份样本：**样本不进 git 而集合
  进 git**，新克隆一份仓库的人手上有指纹却没有样本，不留这一档他在界面上改一句 `label`
  就把一个已提交的指纹静默删掉了。
- `recordedAt` 是 ISO 8601 UTC **到秒**（`2026-09-05T06:11:00Z`）。毫秒没有信息量，
  而同一件事两种写法会让这个进 git 的文件在 diff 里多出一堆无意义的行。

## 前端产物不提交

`pnpm --filter @ikenxuan/amagi-web build` 产的 `dist/` 已被 gitignore 覆盖。
这是个本地工具，不发版也不部署——谁用谁自己构建。
