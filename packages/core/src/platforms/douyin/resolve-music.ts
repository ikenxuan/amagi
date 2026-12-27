import type { RequestConfig } from '../../contracts/request'
import type { AmagiResult } from '../../contracts/result'
import type { DouyinMusicInfoResponse, DouyinMusicAwemeListResponse } from '../../types/generated'
import type { MusicRequestMode } from './web/musicMode'

export type DouyinMusicSource = 'music-detail' | 'music-aweme-list'
export type DouyinResolvedMusic =
  | NonNullable<DouyinMusicInfoResponse['music_info']>
  | DouyinMusicAwemeListResponse['aweme_list'][number]['music']
export type DouyinMusicRawResponse = DouyinMusicInfoResponse | DouyinMusicAwemeListResponse
export type DouyinMusicResolutionReason =
  | 'request-failed'
  | 'no-music'
  | 'id-mismatch'
  | 'no-play-url'
  | 'fallback-disabled'
  | 'invalid-input'
export interface DouyinMusicResolutionStep {
  source: DouyinMusicSource
  success: boolean
}
export interface DouyinMusicResolution {
  /** Original endpoint envelope; ownership and fields are never merged. */
  result: AmagiResult<DouyinMusicRawResponse>
  music: DouyinResolvedMusic | null
  detailMusic: NonNullable<DouyinMusicInfoResponse['music_info']> | null
  source: DouyinMusicSource | null
  urls: string[]
  reason: DouyinMusicResolutionReason | null
  steps: DouyinMusicResolutionStep[]
}
export interface DouyinMusicResolverOptions {
  request_mode?: MusicRequestMode
  /** Only successful matched but linkless detail may read one list page. */
  listFallback?: boolean
  number?: number
  requestConfig?: RequestConfig
}
/** Works with the ordinary Web facade or the explicit anonymous Web namespace. */
export type DouyinMusicResolverClient<Mode extends MusicRequestMode = MusicRequestMode> = {
  music: (
    params: { music_id: string; request_mode: Mode | 'web'; preserve_identity: true },
    config?: RequestConfig
  ) => Promise<AmagiResult<DouyinMusicInfoResponse>>
  musicWorks: (
    params: { music_id: string; number: number; cursor: number; preserve_identity: true },
    config?: RequestConfig
  ) => Promise<AmagiResult<DouyinMusicAwemeListResponse>>
}
const objectOf = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
const musicIdOf = (music: Record<string, unknown>): string | null => {
  const ids = ['id_str', 'mid', 'id'].flatMap((key) => {
    const value = music[key]
    return typeof value === 'string' && value
      ? [value]
      : typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        ? [String(value)]
        : []
  })
  return ids.length && ids.every((value) => value === ids[0]) ? ids[0]! : null
}
const urlsOf = (music: Record<string, unknown>): string[] => {
  const values = objectOf(music.play_url)?.url_list
  if (!Array.isArray(values)) return []
  return [
    ...new Set(
      values.flatMap((value) => {
        if (typeof value !== 'string') return []
        try {
          const url = new URL(value)
          return url.protocol === 'https:' && !url.username && !url.password ? [value] : []
        } catch {
          return []
        }
      })
    )
  ]
}

/** JSON-only BGM resolution, at most one detail plus one successful-matched list page; never downloads audio. */
export const resolveDouyinMusic = async <Mode extends MusicRequestMode = 'web'>(
  client: DouyinMusicResolverClient<NoInfer<Mode>>,
  musicId: string,
  options: DouyinMusicResolverOptions & { request_mode?: Mode } = {}
): Promise<DouyinMusicResolution> => {
  if (
    typeof musicId !== 'string' ||
    !/^\d+$/.test(musicId) ||
    (options.number !== undefined && (!Number.isInteger(options.number) || options.number < 1 || options.number > 100)) ||
    (options.request_mode !== undefined && options.request_mode !== 'web' && options.request_mode !== 'web-mobile')
  ) {
    const message = '音乐ID必须为数字字符串，条数必须为1到100的整数，请求模式必须合法'
    const result: AmagiResult<DouyinMusicRawResponse> = {
      success: false,
      message,
      error: { kind: 'validation', code: 'PARAM_INVALID', message, retryable: false },
      meta: {
        requestId: 'local-validation',
        clientId: 'local',
        platform: 'douyin',
        endpoint: 'douyin.resolveMusic',
        durationMs: 0,
        attempts: 0
      }
    }
    return { result, music: null, detailMusic: null, source: null, urls: [], reason: 'invalid-input', steps: [] }
  }
  let result: AmagiResult<DouyinMusicRawResponse> = await client.music(
    { music_id: musicId, request_mode: options.request_mode ?? 'web', preserve_identity: true },
    options.requestConfig
  )
  const steps: DouyinMusicResolutionStep[] = [{ source: 'music-detail', success: result.success }]
  const rawMusic = result.success ? objectOf(objectOf(result.data)?.music_info) : null
  const detailMusic = rawMusic && musicIdOf(rawMusic) === musicId ? (rawMusic as NonNullable<DouyinMusicInfoResponse['music_info']>) : null
  let music: DouyinResolvedMusic | null = detailMusic
  let urls = detailMusic ? urlsOf(detailMusic) : []
  let source: DouyinMusicSource | null = urls.length ? 'music-detail' : null
  let reason: DouyinMusicResolutionReason | null = !result.success
    ? 'request-failed'
    : !rawMusic
      ? 'no-music'
      : !detailMusic
        ? 'id-mismatch'
        : urls.length
          ? null
          : 'no-play-url'
  if (result.success && detailMusic && !urls.length) {
    if (options.listFallback === false) reason = 'fallback-disabled'
    else {
      result = await client.musicWorks(
        { music_id: musicId, number: options.number ?? 10, cursor: 0, preserve_identity: true },
        options.requestConfig
      )
      steps.push({ source: 'music-aweme-list', success: result.success })
      if (!result.success) reason = 'request-failed'
      else {
        const works = objectOf(result.data)?.aweme_list
        if (Array.isArray(works))
          for (const work of works) {
            const candidate = objectOf(objectOf(work)?.music)
            if (!candidate || musicIdOf(candidate) !== musicId) continue
            const found = urlsOf(candidate)
            if (!found.length) continue
            music = candidate as DouyinResolvedMusic
            urls = found
            source = 'music-aweme-list'
            reason = null
            break
          }
      }
    }
  }
  return { result, music, detailMusic, source, urls, reason, steps }
}
