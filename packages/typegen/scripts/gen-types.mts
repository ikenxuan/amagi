// corpus → 生成的响应类型。生成逻辑全在 `src/plan.ts`，这个脚本只负责**读盘、写盘、比对**。
//
//   pnpm gen:types          从 corpus/ 生成类型，写进 packages/response-types/src/generated/
//   pnpm types:check        与已提交产物比对，不一致退出码 1（**只在本地有样本时有意义**）
//
// 契约照 `packages/core/scripts/gen-openapi.mts`：产物提交进 git、`--check` 与已提交内容
// 比对并置 `process.exitCode = 1`、行尾 CRLF→LF 归一（仓库按 CRLF 检出，产物按 LF 比对）。
//
// **与 gen-openapi 的根本不同：输入不在仓库里。** 响应样本是运行时内容，不提交进 git
// （见 `.gitignore` 的 corpus 段）。所以 `--check` 只能在**本地有样本的机器上**验
// 「产物与手上的证据一致」；CI 里没有样本，它验不了任何东西 —— 这时它明说自己没验，
// 不假装通过（早先那句「0 个文件一致」是个假绿灯：产物有 24 个文件时它也会那么说）。
//
// 两处与 gen-openapi 不同，都是因为这里是「一棵目录树」而不是单文件：
//
// 1. `--check` 按有本地样本的端点比对内容和残留文件，barrel 则根据完整产物树自检。
//    响应样本不进 git，因此缺少某个端点的本地样本时，只能跳过该端点的内容比对。
//    有样本的端点仍会检查判别式取值改名等变化留下的旧文件。
// 2. 写盘前**先清空输出目录**，理由同上。清的是整棵 generated/ 树，所以那底下不能放手写文件。

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  type BreakingChange,
  type CorpusEndpointInput,
  type CorpusSample,
  detectBreakingChanges,
  type DocSidecar,
  type JsonValue,
  parseDocSidecar,
  parseRequestCollection,
  pascal,
  planCorpusTypes,
  reconcileBarrels,
  type RequestCollection
} from '../src/index'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = join(here, '..', '..', '..')
const CORPUS_DIR = join(ROOT, 'corpus')
/**
 * 产物根。整棵树由脚本管，别在里面放手写文件 —— 生成时会被清掉。
 *
 * 落在 `packages/response-types` 而不是 core 的 `types/generated/`：那棵树要被整体清空重建，
 * 而 core 的 `src/` 里有 26,258 行手写响应类型；两者住在同一个包里，「清空输出目录」
 * 这个必要行为就永远离手写类型只有一个路径拼接的距离。
 */
const OUT_DIR = join(ROOT, 'packages', 'response-types', 'src', 'generated')

/** 样本文件名就是参数哈希：12 位十六进制。这条也顺手把 `seeds.json` / `<端点>.doc.json` 排除掉 */
const SAMPLE_FILE = /^[0-9a-f]{12}\.json$/

const check = process.argv.includes('--check')
const readJson = (path: string): JsonValue => JSON.parse(readFileSync(path, 'utf8')) as JsonValue
/** 行尾归一：仓库按 CRLF 检出，产物按 LF 比对（同 gen-openapi.mts） */
const normalize = (text: string): string => text.replace(/\r\n/g, '\n')

const listDirs = (path: string): string[] => {
  try {
    return readdirSync(path)
      .filter((name) => statSync(join(path, name)).isDirectory())
      .sort()
  } catch {
    return []
  }
}

/** 递归列出目录下所有文件，返回相对 `root` 的、用 `/` 分隔的路径（跨平台可比对） */
const listFiles = (root: string, current = root): string[] => {
  let entries: string[]
  try {
    entries = readdirSync(current)
  } catch {
    return []
  }
  return entries
    .flatMap((name) => {
      const full = join(current, name)
      return statSync(full).isDirectory() ? listFiles(root, full) : [relative(root, full).split(sep).join('/')]
    })
    .sort()
}

/* ------------------------------------------------------------------ 读 corpus */

const endpoints: CorpusEndpointInput[] = []
const readErrors: string[] = []

for (const platform of listDirs(CORPUS_DIR)) {
  for (const endpoint of listDirs(join(CORPUS_DIR, platform))) {
    const dir = join(CORPUS_DIR, platform, endpoint)
    const files = readdirSync(dir)
      .filter((name) => SAMPLE_FILE.test(name))
      .sort()
    if (files.length === 0) continue
    const samples: CorpusSample[] = []
    for (const file of files) {
      try {
        samples.push(readJson(join(dir, file)) as unknown as CorpusSample)
      } catch (error) {
        readErrors.push(`${platform}/${endpoint}/${file} 读不了：${error instanceof Error ? error.message : String(error)}`)
      }
    }

    // 注释 sidecar 放在端点目录**外面**（`corpus/<platform>/<endpoint>.doc.json`）：
    // 与样本分开，也就不用担心哪天参数哈希撞上某个保留名字
    let sidecar: DocSidecar | undefined
    try {
      const parsed = parseDocSidecar(readJson(join(CORPUS_DIR, platform, `${endpoint}.doc.json`)))
      for (const error of parsed.errors) readErrors.push(`${platform}/${endpoint}.doc.json：${error}`)
      sidecar = parsed.sidecar
    } catch {
      // 没有 sidecar 是正常状态，不是错误
    }
    // 请求集合（`corpus/<platform>/<endpoint>.requests.json`）**进 git**，而样本不进 —— 所以
    // 溯源块里那句人写的说明只能从这里来（见 `plan.ts` 的 `renderProvenance`）。
    // 读不出来不是错误：多数端点还没人点过「保存并共享参数」
    let requests: RequestCollection | undefined
    try {
      const parsed = parseRequestCollection(readJson(join(CORPUS_DIR, platform, `${endpoint}.requests.json`)))
      for (const error of parsed.errors) readErrors.push(`${platform}/${endpoint}.requests.json：${error}`)
      requests = parsed.collection
    } catch {
      // 没有请求集合是正常状态，不是错误
    }
    endpoints.push({ platform, endpoint, samples, sidecar, requests })
  }
}

const plan = planCorpusTypes({ endpoints, now: new Date() })

for (const error of readErrors) console.error(`❌ ${error}`)
for (const warning of plan.warnings) console.warn(`⚠️  ${warning}`)
for (const line of plan.summary) console.log(`   ${line}`)
if (readErrors.length > 0) process.exitCode = 1

/* ------------------------------------------------------------------ 写盘 / 比对 */

const paths = [...plan.files.keys()]

/** 这一轮读到的样本总数。零份意味着「没有证据」，而不是「证据说这棵树该是空的」 */
const sampleCount = endpoints.reduce((sum, entry) => sum + entry.samples.length, 0)

const committed = new Map(listFiles(OUT_DIR).map((path) => [path, normalize(readFileSync(join(OUT_DIR, path), 'utf8'))]))

// 样本按端点留在本机，检查范围由这些端点决定。相同端点下的旧变体仍属于检查范围。
const sampledDirectories = new Set(
  endpoints.filter((entry) => entry.samples.length > 0).map(({ platform, endpoint }) => `${platform}/${pascal(endpoint)}`)
)
const hasLocalSamples = (path: string): boolean => sampledDirectories.has(path.split('/').slice(0, 2).join('/'))
const sampledCommitted = new Map([...committed].filter(([path]) => hasLocalSamples(path)))

// 检查模式只比较有本地证据的端点。全量生成会重建整棵树，仍须报告所有将被删除的产物。
// 破坏性变更用于提醒下游适配，退出码由后面的产物一致性检查决定。
const breaking: BreakingChange[] = sampleCount === 0 ? [] : detectBreakingChanges(check ? sampledCommitted : committed, plan.files)
if (breaking.length > 0) {
  const red = breaking.filter((change) => change.breaksReaders)
  console.warn(`\n💥 破坏性变更 ${red.length} 处（另有 ${breaking.length - red.length} 处不影响下游读取）：`)
  for (const change of breaking) console.warn(`   ${change.breaksReaders ? '✗' : '·'} ${change.file}：${change.message}`)
  console.warn('   平台真改了字段的话这些都是对的 —— 但要在提交信息里说清，下游得跟着改\n')
}

/** 两层 barrel 的路径判据：根 `index.ts` 与 `<平台>/index.ts`。形状文件不参与 barrel 自检 */
const isBarrelPath = (path: string): boolean => path === 'index.ts' || /^[^/]+\/index\.ts$/.test(path)

/**
 * 零样本也验得了的那一条：**barrel 与产物树是否一致**（树里有什么，barrel 就发布什么）。
 *
 * 与上面的一致性比对互补 —— 那条要有样本才跑得起来，而「barrel 忘了重算」这件事恰好
 * 不需要样本：产物树自己就是 barrel 的全部输入（见 `src/barrels.ts` 的文件头）。
 *
 * 这条是补出来的，因为 2026-09-10 之前它不存在，而那一次恰恰只落在这类里：
 * `3173ae8` 把整棵旧树删空、只提交了零样本的 `export {}` 之后全量生成再没被跑过，
 * 根 barrel 停在零样本状态 —— 这个包对外导出 **0 个类型**，而当时的四处门禁全绿。
 */
const findBarrelProblems = (expected: ReadonlyMap<string, string>): string[] => {
  const problems: string[] = []
  for (const [path, source] of expected) {
    const actual = committed.get(path)
    if (actual === undefined) problems.push(`缺文件：${path}`)
    else if (actual !== source) problems.push(`内容不一致：${path}`)
  }
  for (const path of committed.keys()) {
    if (isBarrelPath(path) && !expected.has(path)) problems.push(`多余的残留 barrel：${path}（树里没有对应的平台/端点）`)
  }
  // 平台目录下**没有 `index.ts`** 的二级目录：barrel 不会列它（列了就是指向不存在的模块），
  // 于是它会悄悄消失。判据与 `readGeneratedTree` 同源，这里只是把被过滤掉的那批报出来
  for (const platform of listDirs(OUT_DIR)) {
    for (const endpoint of listDirs(join(OUT_DIR, platform))) {
      if (!existsSync(join(OUT_DIR, platform, endpoint, 'index.ts'))) {
        problems.push(`端点目录里没有 index.ts：${platform}/${endpoint}`)
      }
    }
  }
  return problems
}

if (check) {
  if (sampleCount === 0) {
    console.log('corpus/ 里没有样本，跳过一致性比对 —— 样本是运行时内容、不进 git，这条只在本地有样本时能验')
    console.log(`已提交的产物：${committed.size} 个文件（本次没有可比的证据）`)
    console.log('破坏性变更也一并没查：拿空计划去比只会把每个文件都报成「不再产出」，那是同一个「没有证据」，不是发现')
  } else {
    const checkedPaths = paths.filter(hasLocalSamples)
    const stale = [...sampledCommitted.keys()].filter((path) => !plan.files.has(path))
    const missing = checkedPaths.filter((path) => !committed.has(path))
    const changed = checkedPaths.filter((path) => committed.has(path) && committed.get(path) !== plan.files.get(path))
    if (stale.length === 0 && missing.length === 0 && changed.length === 0) {
      console.log(`生成的响应类型与 corpus 一致：${checkedPaths.length} 个文件（${sampledDirectories.size} 个有本地样本的端点）`)
    } else {
      for (const path of missing) console.error(`缺文件：${path}`)
      for (const path of changed) console.error(`内容不一致：${path}`)
      for (const path of stale) console.error(`多余的残留文件：${path}（该端点的本地样本已不再生成此文件）`)
      console.error('在响应类型控制台重新生成对应端点并提交')
      process.exitCode = 1
    }
    const skippedCount = [...committed.keys()].filter((path) => !isBarrelPath(path) && !hasLocalSamples(path)).length
    if (skippedCount > 0) console.log(`另有 ${skippedCount} 个端点文件缺少本地样本，跳过内容比对`)
  }

  // 所有检查模式都根据完整产物树验证 barrel，包含本机没有响应样本的端点。
  const expected = reconcileBarrels(OUT_DIR)
  const barrelProblems = findBarrelProblems(expected)
  if (barrelProblems.length === 0) {
    console.log(`barrel 自检：${expected.size} 个 barrel 与产物树一致`)
  } else {
    for (const problem of barrelProblems) console.error(`❌ ${problem}`)
    console.error('barrel 是产物树的派生物：通过响应类型控制台重新生成端点以同步导出，并提交产物')
    process.exitCode = 1
  }
} else {
  // 先清空整棵树再写：端点删掉、判别式取值改名之后，旧文件留在树里会被下游 import
  rmSync(OUT_DIR, { recursive: true, force: true })
  for (const path of paths) {
    const full = join(OUT_DIR, path)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, plan.files.get(path)!, 'utf8')
  }
  const where = relative(ROOT, paths.length === 0 ? CORPUS_DIR : OUT_DIR)
    .split(sep)
    .join('/')
  console.log(paths.length === 0 ? `corpus 里还没有样本（${where}/）—— 没有可生成的类型` : `已写出 ${paths.length} 个文件到 ${where}/`)
}
