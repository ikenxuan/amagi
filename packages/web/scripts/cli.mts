/** Agent-first CLI for the response-type workbench. */

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { Cli, Errors, z } from 'incur'

import type {
  BatchResult,
  CompareResult,
  CookiesResult,
  EndpointInfo,
  FieldSchema,
  GeneratedResult,
  GenerateResult,
  HighlightedCode,
  JsonValue,
  PendingResult,
  PendingSampleInfo,
  PendingSummaryInfo,
  PendingSummaryResult,
  PlatformInfo,
  RecordOutcome,
  RequestCollection,
  RequestEntry,
  RequestVerdict,
  RequestsResult,
  ResponseDirection,
  ShapeChoice,
  StoreResult
} from '../shared/contract'

const DEFAULT_SERVER_URL = 'http://127.0.0.1:7345'
const TOKEN_HEADER = 'x-amagi-token'
const INVOCATION_CWD = process.env.INIT_CWD ?? process.cwd()

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.null(), z.boolean(), z.number().finite(), z.string(), z.array(jsonValueSchema), z.record(z.string(), jsonValueSchema)])
)
const jsonObjectSchema = z.record(z.string(), jsonValueSchema)
const paramsOptionSchema = z.union([z.string(), jsonObjectSchema]).describe('参数 JSON 对象，命令行传 JSON 字符串，MCP 可直接传对象')

const outputObject = z.record(z.string(), z.unknown())
const cliCodeOutput = z.object({ source: z.string(), chars: z.number(), totalChars: z.number() })
const diffLineOutput = z.object({
  file: z.string(),
  sign: z.enum(['+', '-']),
  text: z.string(),
  kind: z.enum(['added', 'removed', 'type', 'optionality', 'line']),
  path: z.string(),
  before: z.string().optional(),
  after: z.string().optional(),
  shape: z.boolean()
})
const diffFileOutput = z.object({ file: z.string(), before: z.string(), after: z.string(), changes: z.number() })
const recordOutcomeOutput = z.object({
  ok: z.boolean(),
  verdict: z.object({ kind: z.string(), reason: z.string(), confident: z.boolean().optional() }),
  direction: z.enum(['success', 'error']).optional(),
  shapeIndex: z.number().int().optional(),
  nextShapeIndex: z.number().int().optional(),
  pendingId: z.string().optional(),
  scrub: z.object({ replacements: z.number(), suspects: z.array(z.string()) }).optional(),
  payload: jsonValueSchema.optional(),
  rawPayload: jsonValueSchema.optional(),
  payloadTrimmed: z.array(z.object({ path: z.string(), from: z.number(), to: z.number() })).optional(),
  typeSource: cliCodeOutput.optional(),
  typeIssue: z.string().optional(),
  http: z
    .object({
      status: z.number(),
      statusText: z.string().optional(),
      durationMs: z.number(),
      bytes: z.number(),
      sampleBytes: z.number().optional()
    })
    .optional(),
  diff: z.array(diffLineOutput).optional(),
  diffFiles: z.array(diffFileOutput).optional(),
  shapeChanged: z.boolean().optional(),
  breaking: z.array(z.string()).optional(),
  message: z.string().optional()
})
const storeResultOutput = z.object({
  written: z.string(),
  requestsAppended: z.boolean(),
  requestsIssues: z.array(z.string()),
  requestsPath: z.string().optional(),
  requestsReplaced: z.boolean().optional()
})
const generateResultOutput = z.object({
  written: z.array(z.string()),
  removed: z.array(z.string()),
  storedSamples: z.array(z.string()),
  warnings: z.array(z.string()),
  summary: z.array(z.string()),
  note: z.string()
})
const generatedResultOutput = z.object({
  platform: z.string(),
  endpoint: z.string(),
  files: z.array(z.object({ path: z.string(), code: cliCodeOutput })),
  issues: z.array(z.string())
})
const requestEntryOutput = z.object({
  paramsHash: z.string(),
  label: z.string(),
  params: jsonObjectSchema,
  recordedAt: z.string(),
  verdict: z.enum(['ok', 'reject:risk-control', 'reject:login', 'reject:empty']),
  sampleHash: z.string().optional(),
  shapeKey: z.string().optional(),
  note: z.string().optional()
})
const requestsResultOutput = z.object({
  path: z.string(),
  collection: z.object({
    $comment: z.union([z.string(), z.array(z.string())]).optional(),
    version: z.number(),
    endpoint: z.string(),
    requests: z.array(requestEntryOutput)
  }),
  effect: z.enum(['read', 'added', 'replaced', 'removed', 'absent']),
  issues: z.array(z.string())
})
const cookieStatusOutput = z.object({
  platform: z.string(),
  envName: z.string(),
  hasCookie: z.boolean(),
  length: z.number(),
  source: z.enum(['env', 'file', 'none'])
})
const cookiesResultOutput = z.object({
  platforms: z.array(cookieStatusOutput),
  envIsGitIgnored: z.boolean(),
  envPath: z.string(),
  envExists: z.boolean()
})
const endpointOutput = z.object({
  name: z.string(),
  summary: z.string(),
  schema: outputObject,
  seeds: z.record(z.string(), z.array(jsonValueSchema)),
  stored: z.number(),
  combinations: z.number(),
  unseeded: z.array(z.string()),
  source: z.string(),
  computed: z.boolean()
})
const compactEndpointOutput = z.object({
  platform: z.string(),
  hasCookie: z.boolean(),
  name: z.string(),
  summary: z.string(),
  stored: z.number(),
  combinations: z.number(),
  unseeded: z.array(z.string()),
  computed: z.boolean(),
  source: z.string()
})
const platformEndpointsOutput = z.object({
  platform: z.string(),
  hasCookie: z.boolean(),
  endpoints: z.array(
    z.object({
      name: z.string(),
      summary: z.string(),
      stored: z.number(),
      combinations: z.number(),
      unseeded: z.array(z.string()),
      computed: z.boolean()
    })
  )
})
const pendingSampleOutput = z.object({
  pendingId: z.string(),
  platform: z.string(),
  endpoint: z.string(),
  path: z.string(),
  params: jsonObjectSchema,
  outcome: recordOutcomeOutput
})
const pendingSummaryOutput = pendingSampleOutput.omit({ outcome: true }).extend({
  ...recordOutcomeOutput.pick({
    ok: true,
    verdict: true,
    direction: true,
    shapeIndex: true,
    nextShapeIndex: true,
    shapeChanged: true,
    http: true,
    scrub: true,
    message: true
  }).shape,
  diffCount: z.number().int(),
  breaking: z.array(z.string())
})
const compareSideOutput = z.object({
  sampleHash: z.string(),
  code: cliCodeOutput,
  fields: z.number(),
  recursive: z.array(z.string())
})
const compareDiffOutput = z.object({
  path: z.string(),
  kind: z.enum(['only-left', 'only-right', 'type', 'optionality']),
  left: z.string().optional(),
  right: z.string().optional()
})
const compareResultOutput = z.object({
  platform: z.string(),
  endpoint: z.string(),
  left: compareSideOutput,
  right: compareSideOutput,
  diffs: z.array(compareDiffOutput),
  same: z.number(),
  counts: z.record(z.string(), z.number()),
  note: z.string()
})

type CliTreeNode = { path: string; label: string; type: string; children?: CliTreeNode[] }
const typeTreeNodeOutput: z.ZodType<CliTreeNode> = z.object({
  path: z.string(),
  label: z.string(),
  type: z.string(),
  children: z.array(z.lazy(() => typeTreeNodeOutput)).optional()
})

type CliCode = { source: string; chars: number; totalChars: number }
type CliOutcome = Omit<RecordOutcome, 'payloadHighlight' | 'typeSource'> & { typeSource?: CliCode }
type ConnectionContext = {
  globals: { url?: string; token?: string }
  env: { AMAGI_CONSOLE_URL?: string; AMAGI_CONSOLE_TOKEN?: string }
}

class ConsoleClient {
  private readonly baseUrl: URL

  public constructor(
    baseUrl: string,
    private readonly token: string | undefined
  ) {
    try {
      this.baseUrl = new URL(baseUrl)
    } catch {
      throw new Errors.IncurError({ code: 'INVALID_CONSOLE_URL', message: `控制台 URL 格式无效：${JSON.stringify(baseUrl)}` })
    }
    if (this.baseUrl.protocol !== 'http:' && this.baseUrl.protocol !== 'https:') {
      throw new Errors.IncurError({
        code: 'INVALID_CONSOLE_URL',
        message: `控制台 URL 只能使用 http 或 https：${JSON.stringify(baseUrl)}`
      })
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers)
    if (this.token !== undefined && this.token !== '') headers.set(TOKEN_HEADER, this.token)

    let response: Response
    try {
      response = await fetch(new URL(path, this.baseUrl), { ...init, headers })
    } catch (error) {
      throw new Errors.IncurError({
        code: 'CONSOLE_UNAVAILABLE',
        message: `无法连接控制台 API ${this.baseUrl.origin}。原始错误：${error instanceof Error ? error.message : String(error)}`,
        hint: '先启动 pnpm console:server，并确认 AMAGI_CONSOLE_URL 指向该服务。',
        retryable: true
      })
    }

    const body = await response.text()
    if (!response.ok) {
      throw new Errors.IncurError({
        code: `CONSOLE_HTTP_${response.status}`,
        message: body.trim().slice(0, 12000) || `控制台 API 返回 HTTP ${response.status}`,
        retryable: response.status === 429 || response.status >= 500
      })
    }

    try {
      return JSON.parse(body) as T
    } catch {
      throw new Errors.IncurError({
        code: 'INVALID_CONSOLE_RESPONSE',
        message: `控制台 API 返回了非 JSON 响应：${body.slice(0, 500)}`,
        retryable: true
      })
    }
  }

  public get<T>(path: string): Promise<T> {
    return this.request<T>(path)
  }

  public post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
  }
}

const clientOf = (context: ConnectionContext): ConsoleClient =>
  new ConsoleClient(
    context.globals.url ?? context.env.AMAGI_CONSOLE_URL ?? DEFAULT_SERVER_URL,
    context.globals.token ?? context.env.AMAGI_CONSOLE_TOKEN
  )

const parseJsonObject = (raw: string, source: string): Record<string, JsonValue> => {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch (error) {
    throw new Errors.IncurError({
      code: 'INVALID_JSON',
      message: `${source} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`
    })
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Errors.IncurError({ code: 'INVALID_JSON_OBJECT', message: `${source} 必须是 JSON 对象` })
  }
  return jsonObjectSchema.parse(parsed)
}

const inputPath = (file: string): string => resolve(INVOCATION_CWD, file)

const readStdin = async (): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

const objectFromInput = async (
  input: string | Record<string, JsonValue> | undefined,
  file: string | undefined
): Promise<Record<string, JsonValue>> => {
  if (input !== undefined && file !== undefined) {
    throw new Errors.IncurError({ code: 'CONFLICTING_PARAMS', message: '--params 与 --params-file 只能选一个' })
  }
  if (typeof input === 'string') return parseJsonObject(input === '-' ? await readStdin() : input, '--params')
  if (input !== undefined) return jsonObjectSchema.parse(input)
  if (file !== undefined)
    return parseJsonObject(file === '-' ? await readStdin() : await readFile(inputPath(file), 'utf8'), `--params-file ${file}`)
  return {}
}

const readTextValue = async (value: string | undefined, file: string | undefined, valueName: string): Promise<string> => {
  if (value !== undefined && file !== undefined) {
    throw new Errors.IncurError({ code: 'CONFLICTING_VALUES', message: `--${valueName} 与 --${valueName}-file 只能选一个` })
  }
  if (value !== undefined) return value === '-' ? readStdin() : value
  if (file !== undefined) return file === '-' ? readStdin() : readFile(inputPath(file), 'utf8')
  throw new Errors.IncurError({ code: 'MISSING_VALUE', message: `需要 --${valueName} 或 --${valueName}-file` })
}

const compactEndpoint = (platform: PlatformInfo, endpoint: EndpointInfo) => ({
  platform: platform.platform,
  hasCookie: platform.hasCookie,
  name: endpoint.name,
  summary: endpoint.summary,
  stored: endpoint.stored,
  combinations: endpoint.combinations,
  unseeded: endpoint.unseeded,
  computed: endpoint.computed,
  source: endpoint.source
})

const endpointOf = (platforms: readonly PlatformInfo[], platformName: string, endpointName: string) => {
  const platform = platforms.find((item) => item.platform === platformName)
  if (platform === undefined) {
    throw new Errors.IncurError({
      code: 'PLATFORM_NOT_FOUND',
      message: `没有平台 ${JSON.stringify(platformName)}`,
      hint: '先运行 endpoints list 查看可用平台。'
    })
  }
  const endpoint = platform.endpoints.find((item) => item.name === endpointName)
  if (endpoint === undefined) {
    throw new Errors.IncurError({
      code: 'ENDPOINT_NOT_FOUND',
      message: `${platformName} 没有端点 ${JSON.stringify(endpointName)}`,
      hint: '先运行 endpoints search 或 endpoints list 查看端点名称。'
    })
  }
  return { platform, endpoint }
}

const sourceFromHtml = (html: string): string => {
  const withoutTags = html.replace(/<[^>]*>/g, '')
  return withoutTags.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi,
    (whole: string, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
      if (hex !== undefined) return String.fromCodePoint(Number.parseInt(hex, 16))
      if (decimal !== undefined) return String.fromCodePoint(Number(decimal))
      const entities: Record<string, string> = { amp: '&', apos: "'", gt: '>', lt: '<', quot: '"' }
      return entities[(name ?? '').toLowerCase()] ?? whole
    }
  )
}

const cliCode = (code: HighlightedCode): CliCode => ({
  source: code.source ?? sourceFromHtml(code.html),
  chars: code.chars,
  totalChars: code.totalChars
})

const cliOutcome = (outcome: RecordOutcome): CliOutcome => {
  const { typeSource, ...rest } = outcome
  delete rest.payloadHighlight
  return {
    ...rest,
    ...(typeSource === undefined ? {} : { typeSource: cliCode(typeSource) })
  }
}

const cliGenerated = (result: GeneratedResult) => ({
  platform: result.platform,
  endpoint: result.endpoint,
  files: result.files.map((file) => ({ path: file.path, code: cliCode(file.code) })),
  issues: [...result.issues]
})

const cliRequestEntry = (entry: RequestEntry) => ({
  paramsHash: entry.paramsHash,
  label: entry.label,
  params: entry.params,
  recordedAt: entry.recordedAt,
  verdict: entry.verdict,
  ...(entry.sampleHash === undefined ? {} : { sampleHash: entry.sampleHash }),
  ...(entry.shapeKey === undefined ? {} : { shapeKey: entry.shapeKey }),
  ...(entry.note === undefined ? {} : { note: entry.note })
})

const cliRequestCollection = (collection: RequestCollection) => ({
  ...(collection.$comment === undefined
    ? {}
    : { $comment: typeof collection.$comment === 'string' ? collection.$comment : Array.from(collection.$comment) }),
  version: collection.version,
  endpoint: collection.endpoint,
  requests: collection.requests.map(cliRequestEntry)
})

const cliRequests = (result: RequestsResult): z.output<typeof requestsResultOutput> => ({
  path: result.path,
  collection: cliRequestCollection(result.collection),
  effect: result.effect,
  issues: [...result.issues]
})

const cliStore = (result: StoreResult) => ({
  written: result.written,
  requestsAppended: result.requestsAppended,
  requestsIssues: [...result.requestsIssues],
  ...(result.requestsPath === undefined ? {} : { requestsPath: result.requestsPath }),
  ...(result.requestsReplaced === undefined ? {} : { requestsReplaced: result.requestsReplaced })
})

const cliGenerate = (result: GenerateResult) => ({
  written: [...result.written],
  removed: [...result.removed],
  storedSamples: [...result.storedSamples],
  warnings: [...result.warnings],
  summary: [...result.summary],
  note: result.note
})

const cliCompare = (result: CompareResult) => ({
  platform: result.platform,
  endpoint: result.endpoint,
  left: {
    sampleHash: result.left.sampleHash,
    code: cliCode(result.left.code),
    fields: result.left.fields,
    recursive: [...result.left.recursive]
  },
  right: {
    sampleHash: result.right.sampleHash,
    code: cliCode(result.right.code),
    fields: result.right.fields,
    recursive: [...result.right.recursive]
  },
  diffs: result.diffs.map((diff) => ({
    path: diff.path,
    kind: diff.kind,
    ...(diff.left === undefined ? {} : { left: diff.left }),
    ...(diff.right === undefined ? {} : { right: diff.right })
  })),
  same: result.same,
  counts: { ...result.counts },
  note: result.note
})

const pendingInfo = (item: PendingSampleInfo) => ({ ...item, outcome: cliOutcome(item.outcome) })

const typeOf = (value: JsonValue): string => {
  if (value === null) return 'null'
  if (Array.isArray(value)) return `array (${value.length})`
  switch (typeof value) {
    case 'object':
      return 'object'
    case 'number':
      return Number.isInteger(value) ? 'integer' : 'number'
    default:
      return typeof value
  }
}

const treeOf = (value: JsonValue, path: string, label: string, depth = 0): CliTreeNode => {
  const type = typeOf(value)
  if (depth >= 12) return { path, label, type }
  if (Array.isArray(value)) {
    if (value.length === 0) return { path, label, type }
    return { path, label, type, children: value.map((item, index) => treeOf(item, `${path}.${index}`, `[${index}]`, depth + 1)) }
  }
  if (value !== null && typeof value === 'object') {
    const children = Object.entries(value).map(([key, item]) => treeOf(item, `${path}.${key}`, key, depth + 1))
    if (children.length === 0) return { path, label, type }
    return { path, label, type, children }
  }
  return { path, label, type }
}

const pendingSummary = (item: PendingSummaryInfo) => ({
  pendingId: item.pendingId,
  platform: item.platform,
  endpoint: item.endpoint,
  path: item.path,
  params: item.params,
  ok: item.ok,
  verdict: item.verdict,
  direction: item.direction,
  shapeIndex: item.shapeIndex,
  nextShapeIndex: item.nextShapeIndex,
  shapeChanged: item.shapeChanged,
  http: item.http,
  scrub: item.scrub,
  diffCount: item.diffCount,
  breaking: item.breaking,
  message: item.message
})

const jsonTypeMatches = (value: JsonValue, type: string): boolean => {
  switch (type) {
    case 'null':
      return value === null
    case 'boolean':
      return typeof value === 'boolean'
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
    case 'integer':
      return typeof value === 'number' && Number.isSafeInteger(value)
    case 'string':
      return typeof value === 'string'
    case 'array':
      return Array.isArray(value)
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value)
    default:
      return true
  }
}

const jsonEquals = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right)

const fieldIssues = (name: string, value: JsonValue, field: FieldSchema): string[] => {
  const issues: string[] = []
  const types = Array.isArray(field.type) ? field.type : typeof field.type === 'string' ? [field.type] : []
  if (types.length > 0 && !types.some((type) => jsonTypeMatches(value, type))) {
    issues.push(`${name} 应为 ${types.join(' 或 ')}，收到 ${value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value}`)
    return issues
  }

  if (Array.isArray(field.enum) && !field.enum.some((candidate) => jsonEquals(value, candidate))) {
    issues.push(`${name} 必须是 enum 中的一个值`)
  }
  if (field.const !== undefined && !jsonEquals(value, field.const)) issues.push(`${name} 必须等于 const 值`)

  if (typeof value === 'number') {
    const minimum = typeof field.minimum === 'number' ? field.minimum : undefined
    const maximum = typeof field.maximum === 'number' ? field.maximum : undefined
    const exclusiveMinimum = typeof field.exclusiveMinimum === 'number' ? field.exclusiveMinimum : undefined
    const exclusiveMaximum = typeof field.exclusiveMaximum === 'number' ? field.exclusiveMaximum : undefined
    if (minimum !== undefined && value < minimum) issues.push(`${name} 不能小于 ${minimum}`)
    if (maximum !== undefined && value > maximum) issues.push(`${name} 不能大于 ${maximum}`)
    if (exclusiveMinimum !== undefined && value <= exclusiveMinimum) issues.push(`${name} 必须大于 ${exclusiveMinimum}`)
    if (exclusiveMaximum !== undefined && value >= exclusiveMaximum) issues.push(`${name} 必须小于 ${exclusiveMaximum}`)
  }
  if (typeof value === 'string') {
    if (typeof field.minLength === 'number' && value.length < field.minLength) issues.push(`${name} 长度不能少于 ${field.minLength}`)
    if (typeof field.maxLength === 'number' && value.length > field.maxLength) issues.push(`${name} 长度不能大于 ${field.maxLength}`)
    const pattern = field.pattern
    if (typeof pattern === 'string') {
      try {
        if (!new RegExp(pattern).test(value)) issues.push(`${name} 不符合声明的 pattern`)
      } catch {
        // JSON Schema may contain a dialect-specific pattern. The server remains the final validator.
      }
    }
  }
  return issues
}

const validateParams = (params: Record<string, JsonValue>, endpoint: EndpointInfo, platform: string): void => {
  const properties = endpoint.schema.properties ?? {}
  const known = new Set(Object.keys(properties))
  const issues = Object.keys(params)
    .filter((name) => !known.has(name))
    .map((name) => `未知参数 ${name}`)
  for (const required of endpoint.schema.required ?? []) {
    if (params[required] === undefined) issues.push(`缺少必填参数 ${required}`)
  }
  for (const [name, value] of Object.entries(params)) {
    const field = properties[name]
    if (field !== undefined) issues.push(...fieldIssues(name, value, field))
  }
  if (issues.length > 0) {
    throw new Errors.IncurError({
      code: 'INVALID_ENDPOINT_PARAMS',
      message: issues.join('；'),
      hint: `运行 endpoints show ${platform} ${endpoint.name} 并按 schema 提供参数。`
    })
  }
}

type RecordParamOptions = {
  params?: string | Record<string, JsonValue>
  paramsFile?: string
  requestHash?: string
  omit?: string[]
}

const paramsForRecord = async (
  client: ConsoleClient,
  platform: string,
  endpoint: EndpointInfo,
  options: RecordParamOptions
): Promise<Record<string, JsonValue>> => {
  const explicit = await objectFromInput(options.params, options.paramsFile)
  const properties = endpoint.schema.properties ?? {}
  const seeds = Object.fromEntries(
    Object.entries(endpoint.seeds).flatMap(([name, values]) =>
      properties[name] === undefined || values.length === 0 ? [] : [[name, values[0]!]]
    )
  ) as Record<string, JsonValue>

  let preset: Record<string, JsonValue> = {}
  if (options.requestHash !== undefined) {
    const result = await client.post<RequestsResult>('/api/requests', { platform, endpoint: endpoint.name, op: 'list' })
    const entry = result.collection.requests.find((request) => request.paramsHash === options.requestHash)
    if (entry === undefined) {
      throw new Errors.IncurError({
        code: 'REQUEST_PRESET_NOT_FOUND',
        message: `请求集合中没有 paramsHash ${JSON.stringify(options.requestHash)}`,
        hint: `运行 requests list ${platform} ${endpoint.name} 查看可用参数预设。`
      })
    }
    preset = entry.params
  }

  const params = { ...seeds, ...preset, ...explicit }
  for (const name of options.omit ?? []) {
    if (endpoint.schema.properties?.[name] === undefined) {
      throw new Errors.IncurError({ code: 'UNKNOWN_OMIT_PARAM', message: `不能省略未知参数 ${JSON.stringify(name)}` })
    }
    if (endpoint.schema.required?.includes(name)) {
      throw new Errors.IncurError({ code: 'REQUIRED_OMIT_PARAM', message: `必填参数 ${JSON.stringify(name)} 不能省略` })
    }
    delete params[name]
  }
  validateParams(params, endpoint, platform)
  return params
}

const requestName = (entry: Pick<RequestEntry, 'paramsHash' | 'label'>, all: readonly RequestEntry[]): string =>
  all.some((other) => other.paramsHash !== entry.paramsHash && other.label === entry.label)
    ? `${entry.label}（${entry.paramsHash}）`
    : entry.label

const sameShapeGroups = (requests: readonly RequestEntry[]) => {
  const byKey = new Map<string, RequestEntry[]>()
  for (const entry of requests) {
    if (entry.shapeKey === undefined) continue
    const members = byKey.get(entry.shapeKey)
    if (members === undefined) byKey.set(entry.shapeKey, [entry])
    else members.push(entry)
  }

  const groupNames = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  const sharedShapeGroups: { name: string; shapeKey: string; members: (RequestEntry & { displayName: string })[] }[] = []
  const uniqueFingerprint: (RequestEntry & { displayName: string })[] = []
  for (const [shapeKey, members] of byKey) {
    const namedMembers = members.map((entry) => ({ ...entry, displayName: requestName(entry, requests) }))
    if (members.length === 1) {
      uniqueFingerprint.push(namedMembers[0]!)
      continue
    }
    const index = sharedShapeGroups.length
    sharedShapeGroups.push({ name: groupNames[index] ?? String(index + 1), shapeKey, members: namedMembers })
  }
  return {
    sharedShapeGroups,
    uniqueFingerprint,
    unclassified: requests
      .filter((entry) => entry.shapeKey === undefined)
      .map((entry) => ({ ...entry, displayName: requestName(entry, requests) }))
  }
}

const updatePending = async (
  client: ConsoleClient,
  pendingId: string,
  options: { direction?: ResponseDirection; shapeIndex?: number; shapeChoice?: ShapeChoice }
): Promise<RecordOutcome> => {
  if (options.direction === undefined && options.shapeIndex === undefined && options.shapeChoice === undefined) {
    throw new Errors.IncurError({ code: 'MISSING_PENDING_UPDATE', message: '至少提供 direction、shape-index 或 shape-choice 之一' })
  }
  if (options.shapeIndex !== undefined && options.shapeChoice !== undefined) {
    throw new Errors.IncurError({ code: 'CONFLICTING_SHAPE_OPTIONS', message: '--shape-index 与 --shape-choice 只能选一个' })
  }
  return client.post<RecordOutcome>('/api/direction', { pendingId, ...options })
}

const storePending = (client: ConsoleClient, pendingId: string, share?: string): Promise<StoreResult> =>
  client.post<StoreResult>('/api/store', {
    pendingId,
    ...(share === undefined ? { mode: 'sample-only' } : { mode: 'sample-and-params', label: share })
  })

const generationForSavedSamples = (client: ConsoleClient, platform: string, endpoint: string): Promise<GenerateResult> =>
  client.post<GenerateResult>('/api/generate', { platform, endpoint, savedOnly: true })

const cli = Cli.create('amagi', {
  version: '0.1.0',
  description: 'Agent-first CLI for Amagi response recording, sample review, request collections, and type generation.',
  format: 'toon',
  outputPolicy: 'agent-only',
  globals: z.object({
    url: z.string().url().optional().describe('控制台 server URL，默认 http://127.0.0.1:7345'),
    token: z.string().optional().describe('远程控制台访问口令，放在请求头中传输')
  }),
  env: z.object({
    AMAGI_CONSOLE_URL: z.string().url().optional().describe('控制台 server URL'),
    AMAGI_CONSOLE_TOKEN: z.string().optional().describe('远程控制台访问口令')
  }),
  mcp: {
    command: 'pnpm --silent console:cli --mcp',
    name: 'amagi',
    title: 'Amagi API Workbench',
    tools: { discovery: 'progressive' },
    instructions:
      'Use endpoints search and endpoints show to discover endpoint schemas. Record one request at a time with record one, or use record batch for configured seed combinations. Review full samples with pending show. Set response direction and shape with pending update, then save with pending store or discard. Use requests list/get/groups to inspect shared presets, and pass --request-hash to record one to replay one. Types generate only consumes explicitly named pending IDs when supplied. Outputs are structured data. Cookies status never returns cookie values.'
  },
  sync: {
    command: 'pnpm --silent console:cli',
    suggestions: [
      'Find the endpoint schema for a platform and endpoint.',
      'Record a request using one of the saved request presets.',
      'Review pending samples and decide whether to store or discard them.'
    ]
  },
  update: false
})

const endpoints = Cli.create('endpoints', { description: 'Discover registered platforms and endpoints.' })
  .command('list', {
    description: 'List platform endpoints with summaries, stored sample counts, seed coverage, and cookie state.',
    mcp: { annotations: { readOnlyHint: true } },
    options: z.object({ platform: z.string().optional().describe('Limit the list to one platform') }),
    output: z.object({ endpoints: z.array(platformEndpointsOutput) }),
    async run({ options, ...context }) {
      const platforms = await clientOf(context).get<PlatformInfo[]>('/api/endpoints')
      return {
        endpoints: platforms
          .filter((platform) => options.platform === undefined || platform.platform === options.platform)
          .map((platform) => ({
            platform: platform.platform,
            hasCookie: platform.hasCookie,
            endpoints: platform.endpoints.map((endpoint) => ({
              name: endpoint.name,
              summary: endpoint.summary,
              stored: endpoint.stored,
              combinations: endpoint.combinations,
              unseeded: endpoint.unseeded,
              computed: endpoint.computed
            }))
          }))
      }
    }
  })
  .command('search', {
    description: 'Search endpoints by platform, name, summary, or source path.',
    mcp: { annotations: { readOnlyHint: true } },
    options: z.object({ query: z.string().min(1).describe('Case-insensitive search text') }),
    output: z.object({ matches: z.array(compactEndpointOutput) }),
    async run({ options, ...context }) {
      const platforms = await clientOf(context).get<PlatformInfo[]>('/api/endpoints')
      const query = options.query.toLocaleLowerCase()
      return {
        matches: platforms.flatMap((platform) =>
          platform.endpoints
            .filter((endpoint) =>
              [platform.platform, endpoint.name, endpoint.summary, endpoint.source].some((value) =>
                value.toLocaleLowerCase().includes(query)
              )
            )
            .map((endpoint) => compactEndpoint(platform, endpoint))
        )
      }
    }
  })
  .command('show', {
    description: 'Return one endpoint’s JSON Schema, required fields, seeds, source, and recording metadata.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ platform: z.string().describe('Platform key'), endpoint: z.string().describe('Endpoint registry key') }),
    output: z.object({ platform: z.string(), hasCookie: z.boolean(), endpoint: endpointOutput }),
    async run({ args, ...context }) {
      const platforms = await clientOf(context).get<PlatformInfo[]>('/api/endpoints')
      const found = endpointOf(platforms, args.platform, args.endpoint)
      return {
        platform: found.platform.platform,
        hasCookie: found.platform.hasCookie,
        endpoint: {
          ...found.endpoint,
          seeds: Object.fromEntries(Object.entries(found.endpoint.seeds).map(([name, values]) => [name, [...values]]))
        }
      }
    }
  })

const record = Cli.create('record', { description: 'Record one or more endpoint responses.' })
  .command('one', {
    description:
      'Record one API response. Explicit parameters override a saved preset, which overrides the first configured seed values supported by the endpoint schema.',
    destructive: true,
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ platform: z.string().describe('Platform key'), endpoint: z.string().describe('Endpoint registry key') }),
    options: z.object({
      params: paramsOptionSchema.optional(),
      paramsFile: z.string().optional().describe('Read parameter JSON from a file, or - for stdin'),
      requestHash: z.string().optional().describe('Load parameter values from this requests collection paramsHash'),
      omit: z.array(z.string()).optional().describe('Do not send these optional fields, including their seed or preset values'),
      direction: z.enum(['success', 'error']).optional().describe('Declare the response direction after recording'),
      shapeIndex: z.number().int().min(0).optional().describe('Explicit type shape index, 0 or greater'),
      shapeChoice: z.enum(['merge', 'separate']).optional().describe('Merge into an existing shape or allocate the next separate shape'),
      save: z.boolean().optional().describe('Save this pending sample locally'),
      share: z.string().min(1).optional().describe('Save this sample and share its request parameters with this label'),
      generate: z.boolean().optional().describe('Save this command’s pending sample and generate endpoint types')
    }),
    output: z.object({
      outcome: recordOutcomeOutput,
      stored: storeResultOutput.optional(),
      generated: generateResultOutput.optional()
    }),
    async run({ args, options, ...context }) {
      if (options.save === true && options.share !== undefined) {
        throw new Errors.IncurError({ code: 'CONFLICTING_STORE_MODES', message: '只选 --save 或 --share 其中一个' })
      }
      if (options.shapeIndex !== undefined && options.shapeChoice !== undefined) {
        throw new Errors.IncurError({ code: 'CONFLICTING_SHAPE_OPTIONS', message: '--shape-index 与 --shape-choice 只能选一个' })
      }
      const client = clientOf(context)
      const platforms = await client.get<PlatformInfo[]>('/api/endpoints')
      const { endpoint } = endpointOf(platforms, args.platform, args.endpoint)
      if (options.generate === true && endpoint.computed) {
        throw new Errors.IncurError({ code: 'COMPUTED_ENDPOINT', message: '本地计算端点没有响应样本可生成类型' })
      }
      const params = await paramsForRecord(client, args.platform, endpoint, options)
      let outcome = await client.post<RecordOutcome>('/api/record', {
        platform: args.platform,
        endpoint: args.endpoint,
        params
      })

      const update = {
        ...(options.direction === undefined ? {} : { direction: options.direction }),
        ...(options.shapeIndex === undefined ? {} : { shapeIndex: options.shapeIndex }),
        ...(options.shapeChoice === undefined ? {} : { shapeChoice: options.shapeChoice })
      }
      if (Object.keys(update).length > 0) {
        if (outcome.pendingId === undefined) {
          throw new Errors.IncurError({ code: 'NO_PENDING_SAMPLE', message: '这次录制没有待审核样本可修改' })
        }
        outcome = await updatePending(client, outcome.pendingId, update)
      }

      let stored: StoreResult | undefined
      const shouldStore = options.save === true || options.share !== undefined || options.generate === true
      if (shouldStore) {
        if (outcome.pendingId === undefined) {
          throw new Errors.IncurError({ code: 'NO_PENDING_SAMPLE', message: '这次录制没有待审核样本可保存' })
        }
        stored = await storePending(client, outcome.pendingId, options.share)
      }

      const generated = options.generate === true ? await generationForSavedSamples(client, args.platform, args.endpoint) : undefined
      return {
        outcome: cliOutcome(outcome),
        ...(stored === undefined ? {} : { stored: cliStore(stored) }),
        ...(generated === undefined ? {} : { generated: cliGenerate(generated) })
      }
    }
  })
  .command('batch', {
    description: 'Run the endpoint’s configured seed matrix and return each response as a pending sample.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ platform: z.string().describe('Platform key'), endpoint: z.string().describe('Endpoint registry key') }),
    options: z.object({
      direction: z
        .enum(['success', 'error'])
        .optional()
        .describe('Declare this direction for every outcome that produced a pending sample'),
      shapeIndex: z.number().int().min(0).optional().describe('Assign this shape index to every pending sample'),
      shapeChoice: z.enum(['merge', 'separate']).optional().describe('Choose shape handling for every pending sample'),
      save: z.boolean().optional().describe('Save pending samples locally'),
      share: z.string().min(1).optional().describe('Save samples and share their request parameters with this label'),
      generate: z.boolean().optional().describe('Save this batch’s pending samples and generate endpoint types')
    }),
    output: z.object({
      batch: z.object({ unseeded: z.array(z.string()), notes: z.array(z.string()), outcomes: z.array(recordOutcomeOutput) }),
      stored: z.array(storeResultOutput),
      storeFailures: z.array(z.object({ pendingId: z.string(), message: z.string() })),
      adjustmentFailures: z.array(z.object({ pendingId: z.string(), message: z.string() })),
      generated: generateResultOutput.optional()
    }),
    async run({ args, options, ...context }) {
      if (options.save === true && options.share !== undefined) {
        throw new Errors.IncurError({ code: 'CONFLICTING_STORE_MODES', message: '只选 --save 或 --share 其中一个' })
      }
      if (options.shapeIndex !== undefined && options.shapeChoice !== undefined) {
        throw new Errors.IncurError({ code: 'CONFLICTING_SHAPE_OPTIONS', message: '--shape-index 与 --shape-choice 只能选一个' })
      }
      const client = clientOf(context)
      const platforms = await client.get<PlatformInfo[]>('/api/endpoints')
      const { endpoint } = endpointOf(platforms, args.platform, args.endpoint)
      if (endpoint.computed) throw new Errors.IncurError({ code: 'COMPUTED_ENDPOINT', message: '本地计算端点没有可批量录制的 HTTP 响应' })

      const batch = await client.post<BatchResult>('/api/record-batch', { platform: args.platform, endpoint: args.endpoint })
      const adjustmentFailures: { pendingId: string; message: string }[] = []
      const outcomes: RecordOutcome[] = []
      for (const outcome of batch.outcomes) {
        const hasUpdate = options.direction !== undefined || options.shapeIndex !== undefined || options.shapeChoice !== undefined
        if (!hasUpdate || outcome.pendingId === undefined) {
          outcomes.push(outcome)
          continue
        }
        try {
          outcomes.push(
            await updatePending(client, outcome.pendingId, {
              ...(options.direction === undefined ? {} : { direction: options.direction }),
              ...(options.shapeIndex === undefined ? {} : { shapeIndex: options.shapeIndex }),
              ...(options.shapeChoice === undefined ? {} : { shapeChoice: options.shapeChoice })
            })
          )
        } catch (error) {
          adjustmentFailures.push({ pendingId: outcome.pendingId, message: error instanceof Error ? error.message : String(error) })
          outcomes.push(outcome)
        }
      }

      const shouldStore = options.save === true || options.share !== undefined || options.generate === true
      const stored: StoreResult[] = []
      const storeFailures: { pendingId: string; message: string }[] = []
      if (shouldStore) {
        const failedAdjustments = new Set(adjustmentFailures.map((failure) => failure.pendingId))
        for (const outcome of outcomes) {
          if (outcome.pendingId === undefined || failedAdjustments.has(outcome.pendingId)) continue
          try {
            stored.push(await storePending(client, outcome.pendingId, options.share))
          } catch (error) {
            storeFailures.push({ pendingId: outcome.pendingId, message: error instanceof Error ? error.message : String(error) })
          }
        }
      }

      const generated = options.generate === true ? await generationForSavedSamples(client, args.platform, args.endpoint) : undefined
      return {
        batch: { unseeded: [...batch.unseeded], notes: [...batch.notes], outcomes: outcomes.map(cliOutcome) },
        stored: stored.map(cliStore),
        storeFailures,
        adjustmentFailures,
        ...(generated === undefined ? {} : { generated: cliGenerate(generated) })
      }
    }
  })

const pending = Cli.create('pending', { description: 'Inspect and process the in-memory review queue.' })
  .command('list', {
    description: 'List the server’s in-memory review queue using compact summaries.',
    mcp: { annotations: { readOnlyHint: true } },
    options: z.object({ platform: z.string().optional(), endpoint: z.string().optional() }),
    output: z.object({ pending: z.array(pendingSummaryOutput) }),
    async run({ options, ...context }) {
      const result = await clientOf(context).get<PendingSummaryResult>('/api/pending?summary=true')
      return {
        pending: result.pending
          .filter((item) => options.platform === undefined || item.platform === options.platform)
          .filter((item) => options.endpoint === undefined || item.endpoint === options.endpoint)
          .map(pendingSummary)
      }
    }
  })
  .command('show', {
    description: 'Return a pending sample’s full response, sample, declaration, diff, and capture metadata.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ pendingId: z.string().describe('Pending sample ID returned by record one or record batch') }),
    output: pendingSampleOutput,
    async run({ args, ...context }) {
      const result = await clientOf(context).get<PendingResult>(`/api/pending?pendingId=${encodeURIComponent(args.pendingId)}`)
      const item = result.pending[0]
      if (item === undefined) throw new Errors.IncurError({ code: 'PENDING_NOT_FOUND', message: `没有待审核样本 ${args.pendingId}` })
      return pendingInfo(item)
    }
  })
  .command('update', {
    description: 'Change response direction or select a merged/separate type shape without sending the request again.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ pendingId: z.string().describe('Pending sample ID') }),
    options: z.object({
      direction: z.enum(['success', 'error']).optional(),
      shapeIndex: z.number().int().min(0).optional(),
      shapeChoice: z.enum(['merge', 'separate']).optional()
    }),
    output: recordOutcomeOutput,
    async run({ args, options, ...context }) {
      return cliOutcome(
        await updatePending(clientOf(context), args.pendingId, {
          ...(options.direction === undefined ? {} : { direction: options.direction }),
          ...(options.shapeIndex === undefined ? {} : { shapeIndex: options.shapeIndex }),
          ...(options.shapeChoice === undefined ? {} : { shapeChoice: options.shapeChoice })
        })
      )
    }
  })
  .command('store', {
    description: 'Save a pending sample locally, optionally sharing its parameters in the git-tracked request collection.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ pendingId: z.string().describe('Pending sample ID') }),
    options: z.object({ share: z.string().min(1).optional().describe('Request label to also store with the sample') }),
    output: storeResultOutput,
    async run({ args, options, ...context }) {
      return cliStore(await storePending(clientOf(context), args.pendingId, options.share))
    }
  })
  .command('discard', {
    description: 'Discard a pending sample from the server’s in-memory review queue.',
    destructive: true,
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
    args: z.object({ pendingId: z.string().describe('Pending sample ID') }),
    output: z.object({ discarded: z.boolean(), existed: z.boolean() }),
    async run({ args, ...context }) {
      return clientOf(context).post<{ discarded: boolean; existed: boolean }>('/api/discard', { pendingId: args.pendingId })
    }
  })

const cookies = Cli.create('cookies', { description: 'Inspect and update server-side platform cookies.' })
  .command('status', {
    description: 'Show configured cookie presence, length, source, and .env ignore status without returning values.',
    mcp: { annotations: { readOnlyHint: true } },
    output: cookiesResultOutput,
    async run(context) {
      return clientOf(context).get<CookiesResult>('/api/cookies')
    }
  })
  .command('set', {
    description: 'Set one platform cookie in the server environment and .env file.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
    args: z.object({ platform: z.string().describe('Platform key') }),
    options: z.object({
      value: z.string().optional().describe('Cookie value, or - to read it from stdin'),
      valueFile: z.string().optional().describe('Read cookie value from a file')
    }),
    output: z.object({ written: z.number(), removed: z.number(), status: cookiesResultOutput }),
    async run({ args, options, ...context }) {
      const value = await readTextValue(options.value, options.valueFile, 'value')
      return clientOf(context).post<{ written: number; removed: number; status: CookiesResult }>('/api/cookies', {
        [args.platform]: value.trim()
      })
    }
  })
  .command('clear', {
    description: 'Remove one platform cookie from the server environment and .env file.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
    args: z.object({ platform: z.string().describe('Platform key') }),
    output: z.object({ written: z.number(), removed: z.number(), status: cookiesResultOutput }),
    async run({ args, ...context }) {
      return clientOf(context).post<{ written: number; removed: number; status: CookiesResult }>('/api/cookies', { [args.platform]: '' })
    }
  })

const requests = Cli.create('requests', { description: 'Read and maintain replayable request collections.' })
  .command('list', {
    description: 'List a request collection, including stored parameter presets and read issues.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string() }),
    output: requestsResultOutput,
    async run({ args, ...context }) {
      const result = await clientOf(context).post<RequestsResult>('/api/requests', { ...args, op: 'list' })
      return cliRequests(result)
    }
  })
  .command('get', {
    description: 'Read one saved request preset by paramsHash. Use the hash with record one --request-hash to replay it.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string(), paramsHash: z.string() }),
    output: z.object({ entry: requestEntryOutput }),
    async run({ args, ...context }) {
      const result = await clientOf(context).post<RequestsResult>('/api/requests', {
        platform: args.platform,
        endpoint: args.endpoint,
        op: 'list'
      })
      const entry = result.collection.requests.find((item) => item.paramsHash === args.paramsHash)
      if (entry === undefined) {
        throw new Errors.IncurError({
          code: 'REQUEST_PRESET_NOT_FOUND',
          message: `请求集合中没有 paramsHash ${JSON.stringify(args.paramsHash)}`
        })
      }
      return { entry: cliRequestEntry(entry) }
    }
  })
  .command('groups', {
    description: 'Group request entries by equal shapeKey, matching the shared-shape groups shown in the web UI.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string() }),
    output: z.object({
      path: z.string(),
      sharedShapeGroups: z.array(
        z.object({
          name: z.string(),
          shapeKey: z.string(),
          members: z.array(requestEntryOutput.extend({ displayName: z.string() }))
        })
      ),
      uniqueFingerprint: z.array(requestEntryOutput.extend({ displayName: z.string() })),
      unclassified: z.array(requestEntryOutput.extend({ displayName: z.string() })),
      issues: z.array(z.string())
    }),
    async run({ args, ...context }) {
      const result = await clientOf(context).post<RequestsResult>('/api/requests', { ...args, op: 'list' })
      const groups = sameShapeGroups(result.collection.requests)
      const groupedEntry = (entry: RequestEntry & { displayName: string }) => ({
        ...cliRequestEntry(entry),
        displayName: entry.displayName
      })
      return {
        path: result.path,
        sharedShapeGroups: groups.sharedShapeGroups.map((group) => ({
          name: group.name,
          shapeKey: group.shapeKey,
          members: group.members.map(groupedEntry)
        })),
        uniqueFingerprint: groups.uniqueFingerprint.map(groupedEntry),
        unclassified: groups.unclassified.map(groupedEntry),
        issues: [...result.issues]
      }
    }
  })
  .command('upsert', {
    description: 'Add or replace a request collection entry by its server-computed parameter hash.',
    destructive: true,
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string() }),
    options: z.object({
      params: paramsOptionSchema.optional(),
      paramsFile: z.string().optional().describe('Read the complete parameter object from a JSON file, or - for stdin'),
      label: z.string().min(1).describe('Human-maintained explanation for this request'),
      verdict: z.enum(['ok', 'reject:risk-control', 'reject:login', 'reject:empty']).describe('Observed request result'),
      sampleHash: z.string().optional().describe('Existing sample hash for an accepted response'),
      recordedAt: z.string().optional().describe('ISO 8601 UTC timestamp to second precision'),
      note: z.string().optional().describe('Additional explanation for this attempt')
    }),
    output: requestsResultOutput,
    async run({ args, options, ...context }) {
      if (options.params === undefined && options.paramsFile === undefined) {
        throw new Errors.IncurError({ code: 'MISSING_PARAMS', message: '需要显式提供 --params 或 --params-file，无参数端点也要传 {}' })
      }
      const params = await objectFromInput(options.params, options.paramsFile)
      const body = {
        ...args,
        op: 'upsert',
        params,
        label: options.label,
        verdict: options.verdict as RequestVerdict,
        ...(options.sampleHash === undefined ? {} : { sampleHash: options.sampleHash }),
        ...(options.recordedAt === undefined ? {} : { recordedAt: options.recordedAt }),
        ...(options.note === undefined ? {} : { note: options.note })
      }
      const result = await clientOf(context).post<RequestsResult>('/api/requests', body)
      return cliRequests(result)
    }
  })
  .command('remove', {
    description: 'Remove a request collection entry by paramsHash.',
    destructive: true,
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string(), paramsHash: z.string() }),
    output: requestsResultOutput,
    async run({ args, ...context }) {
      const result = await clientOf(context).post<RequestsResult>('/api/requests', { ...args, op: 'remove' })
      return cliRequests(result)
    }
  })

const types = Cli.create('types', { description: 'Generate and inspect endpoint type artifacts.' })
  .command('generate', {
    description: 'Generate types from saved corpus samples. Only pending IDs explicitly provided here are saved first.',
    mcp: { annotations: { readOnlyHint: false, destructiveHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string() }),
    options: z.object({
      pendingId: z.array(z.string()).optional().describe('Pending IDs to save before generation, repeat --pending-id for multiple IDs')
    }),
    output: z.object({
      generation: generateResultOutput,
      stored: z.array(storeResultOutput),
      storeFailures: z.array(z.object({ pendingId: z.string(), message: z.string() }))
    }),
    async run({ args, options, ...context }) {
      const client = clientOf(context)
      const pendingIds = [...new Set(options.pendingId ?? [])]
      const found: PendingSummaryInfo[] = []
      for (const pendingId of pendingIds) {
        const result = await client.get<PendingSummaryResult>(`/api/pending?summary=true&pendingId=${encodeURIComponent(pendingId)}`)
        const item = result.pending[0]
        if (item === undefined) throw new Errors.IncurError({ code: 'PENDING_NOT_FOUND', message: `没有待审核样本 ${pendingId}` })
        if (item.platform !== args.platform || item.endpoint !== args.endpoint) {
          throw new Errors.IncurError({
            code: 'PENDING_ENDPOINT_MISMATCH',
            message: `${pendingId} 属于 ${item.platform}.${item.endpoint}，与目标 ${args.platform}.${args.endpoint} 不符`
          })
        }
        found.push(item)
      }

      const stored: StoreResult[] = []
      const storeFailures: { pendingId: string; message: string }[] = []
      for (const item of found) {
        try {
          stored.push(await storePending(client, item.pendingId))
        } catch (error) {
          storeFailures.push({ pendingId: item.pendingId, message: error instanceof Error ? error.message : String(error) })
        }
      }
      const generation = await generationForSavedSamples(client, args.platform, args.endpoint)
      return { generation: cliGenerate(generation), stored: stored.map(cliStore), storeFailures }
    }
  })
  .command('show', {
    description: 'Read the endpoint’s currently generated type files and source code.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ platform: z.string(), endpoint: z.string() }),
    output: generatedResultOutput,
    async run({ args, ...context }) {
      const query = new URLSearchParams({ platform: args.platform, endpoint: args.endpoint })
      const result = await clientOf(context).get<GeneratedResult>(`/api/generated?${query.toString()}`)
      return cliGenerated(result)
    }
  })

const samples = Cli.create('samples', { description: 'Inspect response structure and compare stored samples.' })
  .command('inspect', {
    description: 'Return the response structure tree shown in the web UI. Read a pending sample or provide a JSON payload.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({ pendingId: z.string().optional().describe('Pending sample ID') }),
    options: z.object({
      payload: z.union([z.string(), jsonValueSchema]).optional().describe('JSON text, a JSON value via MCP, or - for stdin'),
      payloadFile: z.string().optional().describe('Read a JSON value from a file, or - for stdin'),
      raw: z.boolean().optional().describe('Inspect rawPayload instead of the scrubbed sample when using a pending ID')
    }),
    output: z.object({
      pendingId: z.string().optional(),
      platform: z.string().optional(),
      endpoint: z.string().optional(),
      payload: jsonValueSchema,
      tree: typeTreeNodeOutput
    }),
    async run({ args, options, ...context }) {
      const inputs = [args.pendingId, options.payload, options.payloadFile].filter((input) => input !== undefined)
      if (inputs.length !== 1) {
        throw new Errors.IncurError({
          code: 'INVALID_INSPECT_INPUT',
          message: '需要且只能提供 pendingId、--payload 或 --payload-file 之一'
        })
      }
      if (args.pendingId !== undefined) {
        const result = await clientOf(context).get<PendingResult>(`/api/pending?pendingId=${encodeURIComponent(args.pendingId)}`)
        const item = result.pending[0]
        if (item === undefined) throw new Errors.IncurError({ code: 'PENDING_NOT_FOUND', message: `没有待审核样本 ${args.pendingId}` })
        const payload = options.raw === true ? item.outcome.rawPayload : item.outcome.payload
        if (payload === undefined) throw new Errors.IncurError({ code: 'PAYLOAD_NOT_FOUND', message: '这份待审核样本没有所选的响应正文' })
        return { pendingId: item.pendingId, platform: item.platform, endpoint: item.endpoint, payload, tree: treeOf(payload, '$', '响应') }
      }
      const input = options.payloadFile === undefined ? options.payload : await readTextValue(undefined, options.payloadFile, 'payload')
      let payload: JsonValue
      try {
        payload = jsonValueSchema.parse(typeof input === 'string' ? JSON.parse(input === '-' ? await readStdin() : input) : input)
      } catch (error) {
        throw new Errors.IncurError({
          code: 'INVALID_JSON',
          message: `响应正文不是合法 JSON：${error instanceof Error ? error.message : String(error)}`
        })
      }
      return { payload, tree: treeOf(payload, '$', '响应') }
    }
  })
  .command('compare', {
    description: 'Compare two stored samples field by field and return both standalone TypeScript declarations.',
    mcp: { annotations: { readOnlyHint: true } },
    args: z.object({
      platform: z.string(),
      endpoint: z.string(),
      left: z.string().describe('Left sampleHash'),
      right: z.string().describe('Right sampleHash')
    }),
    output: compareResultOutput,
    async run({ args, ...context }) {
      const result = await clientOf(context).post<CompareResult>('/api/compare', args)
      return cliCompare(result)
    }
  })

cli.command(endpoints).command(record).command(pending).command(cookies).command(requests).command(types).command(samples)

export default cli

if (process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const argv = process.argv.slice(2)
  await cli.serve(argv[0] === '--' ? argv.slice(1) : argv)
}
