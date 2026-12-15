# Amagi 开发指南

Amagi（`@ikenxuan/amagi`）是面向抖音 Web / App、B站、快手和小红书的 Node.js / TypeScript 数据接口 SDK，提供统一的参数校验、响应结构和 HTTP 服务。仓库还包含从真实响应样本生成类型的工具链，以及供开发者和 AI Agent 使用的 Web 控制台与 CLI。

## 项目结构

这是一个由 pnpm workspace 管理的 TypeScript monorepo。使用 Node.js 22 或更新版本，以及仓库指定的 pnpm 版本（见根目录 `package.json` 的 `packageManager`）。

- `packages/core` 是可发布的 SDK，包含平台端点注册表、请求执行、参数校验和签名逻辑。
- `packages/typegen` 从 `corpus/` 样本推导响应形状、生成 TypeScript 类型并校验请求集合。
- `packages/response-types` 保存生成后的响应类型，供 core 和下游代码引用。
- `packages/web` 提供响应类型控制台、Node API server 和面向 AI Agent 的 Incur CLI。
- `packages/docs` 是 Next.js 与 Fumadocs 文档站。
- `packages/codemod` 提供从 v6 迁移到 v7 的代码转换工具。

## 快速开始

从仓库根目录执行命令：

```bash
pnpm install
pnpm console
```

`pnpm console` 会启动控制台 API server 和 Vite 前端。也可以在不同终端分别运行 `pnpm console:server` 与 `pnpm console:web`。只运行 Web CLI 时，先启动 `pnpm console:server`，再执行：

```bash
pnpm console:cli --help
```

Web 控制台使用的本地环境文件位于 `packages/web/.env`。首次配置时可复制模板：

```bash
cp packages/web/.env.example packages/web/.env
```

根目录 `.gitignore` 会忽略各层级的 `.env`。Cookie 属于凭证，不得提交，也不要在日志、测试输出、命令结果或回复中打印其值。Web server 会读取 `packages/web/.env`，`packages/core/scripts/record-corpus.mts` 使用当前进程的环境变量。

## CLI 录制样本与生成类型

在独立终端保持 `pnpm console:server` 运行，其余命令均从仓库根执行。CLI 默认连接 `http://127.0.0.1:7345`，可通过 `--url` 或 `AMAGI_CONSOLE_URL` 指定地址，通过 `AMAGI_CONSOLE_TOKEN` 提供远程 server 的口令。

CLI 基于 Incur，默认使用 TOON 输出。AI Agent 可显式传 `--json` 获取 JSON，使用 `--help` 查看命令、`--schema` 查询当前命令的输入输出 Schema、`--llms` 读取完整命令说明。

### 查询端点与凭证状态

```bash
pnpm console:cli cookies status --json
pnpm console:cli endpoints list --platform bilibili --json
pnpm console:cli endpoints search --query video --json
pnpm console:cli endpoints show bilibili videoInfo --json
```

`endpoints show` 返回参数 Schema、必填字段、seed、源码位置和已有样本数量。Cookie 可以配置在 `packages/web/.env`，也可以使用 `cookies set <platform> --value-file <file>` 从本地凭证文件导入。`cookies status` 返回存在状态、长度和来源。

### 录制与审核样本

先录制一次请求，查看返回的 `outcome`。

```bash
pnpm console:cli record one bilibili videoInfo --params '{"bvid":"BV1xx411c7mD"}' --json
```

参数按 seed、`--request-hash` 指定的请求集合预设、显式参数的顺序覆盖。也可以通过 `--params-file params.json` 提供参数，用 `requests list bilibili videoInfo --json` 查询可重放的预设。`--omit <field>` 可移除可选字段。

录制通过入库判定后，结果包含 `outcome.pendingId`。将下面的 `PENDING_ID` 替换为该值，检查响应、脱敏结果、类型声明和 diff，再声明方向与形状并保存样本。

```bash
pnpm console:cli pending list --platform bilibili --endpoint videoInfo --json
pnpm console:cli pending show PENDING_ID --json
pnpm console:cli samples inspect PENDING_ID --json
pnpm console:cli pending update PENDING_ID --direction success --shape-choice merge --json
pnpm console:cli pending store PENDING_ID --json
```

按实际业务响应选择 `--direction success` 或 `--direction error`。`--shape-choice merge` 合并到形状 0，`--shape-choice separate` 分配新的独立形状。也可用 `--shape-index <n>` 指定序号，它与 `--shape-choice` 互斥。

`pending store` 保存脱敏样本到本地 corpus，追加 `--share "公开视频样本"` 会同时共享请求参数到受版本控制的请求集合。保存及所选的共享操作成功后，待定条目从队列移除。共享参数时检查返回的 `requestsIssues`，集合写入失败会保留待定条目供修正后重试。需要丢弃时使用 `pending discard PENDING_ID --json`。

录制结果中的 `outcome.ok`、`outcome.verdict` 和 `outcome.message` 表示入库判定情况。缺少 `pendingId` 时先检查这些字段和脱敏诊断。`computed` 端点执行本地计算，可通过 `record one` 查看计算结果。

### 生成与检查类型

保存样本后，按端点生成并读取 TypeScript 产物。

```bash
pnpm console:cli types generate bilibili videoInfo --json
pnpm console:cli types show bilibili videoInfo --json
pnpm types:check
pnpm test:types
```

`types generate` 使用该端点已保存的 corpus 样本，写入 `packages/response-types/src/generated/` 并同步导出。也可以执行 `types generate bilibili videoInfo --pending-id PENDING_ID --json`，先保存指定的待定样本再生成，多份样本可重复传 `--pending-id`。检查返回的 `storeFailures`、`generation.warnings` 和 `generation.written`，确认样本保存与生成结果。

需要全量重建时使用 `pnpm gen:types`。该命令先清空整个生成目录，再根据本机 corpus 重建，因此全量生成前应确认本地样本覆盖目标端点。

### 批量录制与快捷生成

```bash
pnpm console:cli record batch bilibili videoInfo --json
pnpm console:cli record one bilibili videoInfo --params-file params.json --generate --json
```

`record batch` 按配置的 seed 矩阵录制，逐条返回待定结果供审核。`record one` 和 `record batch` 都支持 `--save` 保存本次样本、`--share "说明"` 同时共享参数，以及 `--generate` 保存本次样本并生成端点类型。`--save` 与 `--share` 互斥。批量操作后检查 `batch.outcomes`、`storeFailures` 和 `adjustmentFailures`，分别处理失败条目。

## 常用命令

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test:types
pnpm openapi:check
pnpm types:check
pnpm deps:check
```

- `pnpm test` 运行仓库测试。
- `pnpm typecheck` 检查 workspace 各包的 TypeScript。
- `pnpm test:types` 构建响应类型后运行类型测试。
- `pnpm gen:types` 从 corpus 全量重建响应类型。
- `pnpm types:check` 检查生成结果是否与现有产物一致。
- `pnpm openapi` 重建 core 的 OpenAPI 文件，`pnpm openapi:check` 检查生成结果。
- 修改 docs 前先阅读 `packages/docs/AGENTS.md`，其中包含当前 Next.js 版本的开发规则。

## 数据与生成文件

- `corpus/seeds.json`、`corpus/**/*.doc.json` 和 `corpus/**/*.requests.json` 是受版本控制的项目资料。
- 其它 `corpus/**/*.json` 通常是本地录制的响应样本，属于运行产物。保留已有本地样本，避免无关清理。
- `packages/response-types/src/generated/` 是生成目录，不要手工编辑。修改样本或生成逻辑后运行 `pnpm gen:types`。
- OpenAPI 文件由 `packages/core/scripts/gen-openapi.mts` 生成。修改其源数据后运行 `pnpm openapi` 并检查差异。
- Web CLI 的 pending 样本保存在 server 进程内存中。server 重启后，对应的 `pendingId` 不再有效。

## 开发约定

- 先用 `rg` 定位功能入口、共享契约、调用方、测试和生成脚本，再按最小范围修改。
- Web API 契约位于 `packages/web/shared/contract.ts`。它需要保持独立，不要从 Node-only 模块导入类型。
- Web server 业务逻辑位于 `packages/web/server/`，CLI 入口位于 `packages/web/scripts/cli.mts`，界面位于 `packages/web/src/`。
- 修改 endpoint 注册、请求参数或签名时，同时检查 core 测试、OpenAPI 与类型生成结果。
- 修改 CLI 或 Web API 时，覆盖对应的契约测试，并确认 CLI 的正常命令入口仍可用。
- 完成改动前运行相关测试和类型检查，再运行 `pnpm format:check` 与 `git diff --check`。涉及跨包逻辑时再运行完整 `pnpm test` 和 `pnpm typecheck`。
