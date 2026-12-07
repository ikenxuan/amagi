import { Buffer } from 'node:buffer'

import { parseJsonBigintSafe } from '../../transport/safeJson'
import { awemeJudge } from './app/judge'

/** A resolved work ID only; this helper never loads detail or media. */
export interface DouyinShareInputResult {
  id: string
  source: 'id' | 'url' | 'official_command' | 'yyds'
  share_scene?: string
}

/** Exactly the params accepted by the existing anonymous app.shareCarrierParse endpoint. */
export interface DouyinShareCarrierParams {
  code_info: string
  carrier_type: 3 | 4 | 5 | 6
  source_from: string
}

export interface DouyinShareInputOptions {
  /** Return one hop's Location or null; never auto-follow redirects, and throw on transport/403/429 errors. */
  resolveRedirect?: (url: string) => Promise<string | null>
  /** Maximum single-hop callback calls, default 6; a non-negative safe integer, with 0 disabling redirects. */
  maxRedirects?: number
  /** Cached official command_patterns; an explicit empty array disables settings lookup. */
  commandPatterns?: readonly string[]
  /** Existing app.shareSettings callback, returning its SDK envelope or raw response. */
  shareSettings?: () => Promise<unknown>
  /** Existing app.shareCarrierParse callback, returning its SDK envelope or raw response; unmatched carriers continue. */
  shareCarrierParse?: (params: DouyinShareCarrierParams) => Promise<unknown>
}

type JsonObject = Record<string, unknown>
const objectOf = (value: unknown): JsonObject | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : null
const appData = (value: unknown): JsonObject | null => {
  const result = objectOf(value)
  const raw = result && 'success' in result ? (result.success === true ? objectOf(result.data) : null) : result
  // Callbacks may return raw JSON rather than an SDK verdict; do not let status 0
  // hide body-level captcha, risk or content filtering. Callbacks have no HTTP metadata;
  // status 200 is neutral input for the local body judge, not an observed network status.
  return raw?.status_code === 0 && awemeJudge(raw, { status: 200 }).ok ? raw : null
}

/** Only the carrier endpoint's explicit business no-match may advance a failed SDK callback. */
const unmatchedCarrier = (value: unknown): boolean => {
  const result = objectOf(value)
  const error = objectOf(result?.error)
  const status = objectOf(error?.http)?.status
  return (
    result?.success === false &&
    objectOf(result.meta)?.endpoint === 'douyin.appShareCarrierParse' &&
    error?.kind === 'not_found' &&
    error.code === 'NOT_FOUND' &&
    objectOf(error.platform)?.code === 0 &&
    typeof status === 'number' &&
    status >= 200 &&
    status < 300
  )
}

const workHosts = new Set(['douyin.com', 'www.douyin.com', 'iesdouyin.com', 'www.iesdouyin.com'])
const decimalId = (value: unknown): string | null => (typeof value === 'string' && /^\d+$/.test(value) ? value : null)
const urlOf = (text: string, base?: string): URL | null => {
  try {
    return new URL(text, base)
  } catch {
    return null
  }
}
const officialHttps = (url: URL): boolean =>
  url.protocol === 'https:' &&
  !url.username &&
  !url.password &&
  !url.port &&
  (workHosts.has(url.hostname) || url.hostname === 'v.douyin.com')

/** Decimal ID, official HTTPS work page, or aweme schema with item_id/aweme_id. */
export const extractDouyinWorkId = (input: string): string | null => {
  const text = input.trim()
  const id = decimalId(text)
  if (id) return id
  const url = urlOf(text)
  if (!url || url.username || url.password || url.port) return null
  if (url.protocol === 'aweme:') return decimalId(url.searchParams.get('item_id')) ?? decimalId(url.searchParams.get('aweme_id'))
  if (!officialHttps(url) || !workHosts.has(url.hostname)) return null
  const pathId = url.pathname.match(/^\/(?:share\/)?(?:video|note|article|slides)\/(\d+)\/?$/)?.[1]
  if (pathId) return pathId
  return /^\/(?:discover\/?)?$/.test(url.pathname) ? decimalId(url.searchParams.get('modal_id')) : null
}

/** No arbitrary official paths: only a single ASCII short-code segment may reach transport. */
const officialShortLink = (url: URL): boolean =>
  officialHttps(url) && url.hostname === 'v.douyin.com' && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)

/** Consume whole URL tokens so an official URL nested in another host's URL is never extracted. */
const shareUrls = (text: string): URL[] => {
  const urls: URL[] = []
  for (const match of text.matchAll(/https?:\/\/[^\s，。；！!【】「」『』“”‘’（）<>"']+/gi)) {
    const before = match.index === 0 ? '' : text[match.index - 1]
    if (before && !/[\s，。；！!【】「」『』“”‘’（）()<>"'：:]/u.test(before)) continue
    const url = urlOf(match[0].replace(/[.,;!?\])}]+$/, ''))
    if (url) urls.push(url)
  }
  return urls
}

const resolveShortLink = async (url: URL, options: DouyinShareInputOptions): Promise<DouyinShareInputResult | null> => {
  const redirect = options.resolveRedirect
  const maxRedirects = options.maxRedirects ?? 6
  if (!redirect || !Number.isSafeInteger(maxRedirects) || maxRedirects <= 0) return null
  const visited = new Set<string>()
  let current = url
  for (let hop = 0; hop < maxRedirects; hop++) {
    if (!officialShortLink(current)) return null
    current.hash = ''
    const href = current.href
    if (visited.has(href)) return null
    visited.add(href)
    const location = await redirect(href)
    if (typeof location !== 'string' || !location.trim()) return null
    const next = urlOf(location.trim(), href)
    if (!next || !officialHttps(next)) return null
    const id = extractDouyinWorkId(next.href)
    if (id) return { id, source: 'url' }
    if (!officialShortLink(next)) return null
    current = next
  }
  return null
}

const yydsPrefix = /YYDS视频口令[:：]/i

/** Recovered contract only: YYDS视频口令: Base64 JSON containing top-level awemeId. */
export const parseDouyinYydsCommand = (text: string): string | null => {
  const token = text.match(/YYDS视频口令[:：]\s*([^\s，。；！!【】<>"'）)]+)/i)?.[1]
  if (!token || !/^[A-Za-z0-9_+/-]+={0,2}$/.test(token)) return null
  const normalized = token.replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Buffer.from(normalized, 'base64')
  if (bytes.toString('base64').replace(/=+$/, '') !== normalized.replace(/=+$/, '')) return null
  if (normalized.includes('=') && normalized.length % 4 !== 0) return null
  try {
    const data = objectOf(parseJsonBigintSafe(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    const id = data?.awemeId
    return decimalId(id) ?? (typeof id === 'number' && Number.isSafeInteger(id) && id >= 0 ? String(id) : null)
  } catch {
    return null
  }
}

const compileCommandPattern = (raw: string): RegExp | null => {
  let pattern = raw.trim()
  const flags = new Set(['g'])
  const inline = pattern.match(/^\(\?([imsuUx]+)\)/)
  if (inline) {
    for (const flag of inline[1]) if ('ims'.includes(flag)) flags.add(flag)
    pattern = pattern.slice(inline[0].length)
  }
  pattern = pattern.replace(/\\x\{([0-9a-fA-F]+)\}/g, '\\u{$1}').replace(/\\U([0-9a-fA-F]{8})/g, '\\u{$1}')
  try {
    return new RegExp(pattern, [...flags].join('') + 'u')
  } catch {
    return null
  }
}

/** Uses only supplied official rules and returns match[0], never a capture group. */
export const matchDouyinShareCommands = (text: string, commandPatterns: readonly string[]): string[] => {
  const matches = new Set<string>()
  for (const pattern of commandPatterns) {
    const regex = compileCommandPattern(pattern)
    if (!regex) continue
    for (const match of text.matchAll(regex)) if (match[0]) matches.add(match[0])
  }
  return [...matches]
}

/** Confirmed fields from article_info.article_content; absence is not an explicit false or empty string. */
export interface DouyinArticleContentResult {
  markdown: string | null
  long_article_abstract: string | null
  has_more: boolean | null
}

/** Pure JSON extraction only; no response mutation, fallback fields, rendering, media or further requests. */
export const parseDouyinArticleContent = (articleContent: unknown): DouyinArticleContentResult | null => {
  if (typeof articleContent !== 'string') return null
  try {
    const data = objectOf(JSON.parse(articleContent))
    if (!data) return null
    if (data.markdown != null && typeof data.markdown !== 'string') return null
    if (data.long_article_abstract != null && typeof data.long_article_abstract !== 'string') return null
    if (data.has_more != null && typeof data.has_more !== 'boolean') return null
    return {
      markdown: typeof data.markdown === 'string' ? data.markdown : null,
      long_article_abstract: typeof data.long_article_abstract === 'string' ? data.long_article_abstract : null,
      has_more: typeof data.has_more === 'boolean' ? data.has_more : null
    }
  } catch {
    return null
  }
}

/** No implicit I/O: only caller-owned App callbacks or the manual single-hop transport may send requests. */
export const resolveDouyinShareInput = async (
  input: string,
  options: DouyinShareInputOptions = {}
): Promise<DouyinShareInputResult | null> => {
  const text = input.trim()
  const id = extractDouyinWorkId(text)
  if (id) return { id, source: decimalId(text) ? 'id' : 'url' }
  if (yydsPrefix.test(text)) {
    const yydsId = parseDouyinYydsCommand(text)
    return yydsId ? { id: yydsId, source: 'yyds' } : null
  }
  const urls = shareUrls(text)
  for (const url of urls) {
    if (!officialHttps(url)) continue
    const urlId = extractDouyinWorkId(url.href)
    if (urlId) return { id: urlId, source: 'url' }
  }
  const shortLink = urls.find(officialShortLink)
  if (shortLink) return resolveShortLink(shortLink, options)
  if (!text || !options.shareCarrierParse) return null
  let patterns = options.commandPatterns
  if (patterns === undefined && options.shareSettings) {
    const settings = appData(await options.shareSettings())
    if (!settings) return null
    patterns = Array.isArray(settings.command_patterns)
      ? settings.command_patterns.filter((value): value is string => typeof value === 'string')
      : []
  }
  for (const code_info of matchDouyinShareCommands(text, patterns ?? [])) {
    for (const carrier_type of [3, 4, 5, 6] as const) {
      const result = await options.shareCarrierParse({ code_info, carrier_type, source_from: '' })
      if (unmatchedCarrier(result)) continue
      const raw = appData(result)
      if (!raw) return null
      const data = objectOf(raw.data)
      if (raw.data != null && !data) return null
      const schema = data?.schema
      if (schema === undefined || schema === null || schema === '') continue
      if (typeof schema !== 'string') return null
      const resolvedId = extractDouyinWorkId(schema)
      if (!resolvedId) return null
      return {
        id: resolvedId,
        source: 'official_command',
        ...(typeof data?.share_scene === 'string' ? { share_scene: data.share_scene } : {})
      }
    }
  }
  return null
}
