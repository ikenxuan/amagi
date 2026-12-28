import zod from 'zod'

import { stepsToSigner, type SignFn } from '../../../contracts/endpoint'
import { EndpointError } from '../../../contracts/error'
import type { RequestSpec } from '../../../contracts/request'
import { douyinBogus } from './sign/steps'
import { LEGACY_MOBILE_APP_QUERY, WEB_MOBILE_WORK_UA } from './workDetailMode'

/** Same Web endpoint, complete mobile-browser shape; never a native App login. */
export type MusicRequestMode = 'web' | 'web-mobile'
export const MUSIC_MOBILE_UA = WEB_MOBILE_WORK_UA
export const MUSIC_APP_QUERY = LEGACY_MOBILE_APP_QUERY
const HOME = 'https://www.douyin.com/'

export const mobileMusicInfoRequest = (musicId: string, cookie: string): RequestSpec => ({
  method: 'GET',
  url: `https://www.douyin.com/aweme/v1/web/music/detail/?${new URLSearchParams({ music_id: musicId, scene: '1', ...MUSIC_APP_QUERY })}`,
  headers: { 'User-Agent': MUSIC_MOBILE_UA, Cookie: cookie, Referer: HOME },
  complete: true,
  noRetry: true,
  responseType: 'json'
})
const signMusic = stepsToSigner(douyinBogus(116))
export const musicInfoSign: SignFn = (spec, ctx) => {
  const url = new URL(spec.url)
  const mobile =
    spec.complete === true &&
    url.origin === 'https://www.douyin.com' &&
    url.pathname === '/aweme/v1/web/music/detail/' &&
    url.searchParams.get('aid') === '1128' &&
    url.searchParams.get('device_platform') === 'android'
  return signMusic(spec, mobile ? { ...ctx, userAgent: MUSIC_MOBILE_UA } : ctx)
}
export const preserveMusicWebRequest = (url: string, ctx: { cookie: string; userAgent: string }): RequestSpec => ({
  method: 'GET',
  url,
  headers: { 'User-Agent': ctx.userAgent, Cookie: ctx.cookie, Referer: HOME },
  complete: true,
  noRetry: true,
  responseType: 'json'
})
export const preserveIdentityParam = zod
  .stringbool({ truthy: ['true'], falsy: ['false'] })
  .or(zod.boolean())
  .optional()
  .describe('保持当前 Web Cookie/UA，只请求一次，不补游客、不自动解挑战或重试')

export const preserveMusicIdentity = (params: { request_mode?: MusicRequestMode; preserve_identity?: boolean }): boolean =>
  params.request_mode === 'web-mobile' || params.preserve_identity === true

export const normalizeMusicInfo = <T>(
  decoded: unknown,
  params: { music_id: string; request_mode?: MusicRequestMode; preserve_identity?: boolean }
): T => {
  if (!preserveMusicIdentity(params)) return decoded as T
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded))
    throw new EndpointError({ kind: 'parse', code: 'EMPTY_RESPONSE', message: '音乐详情响应为空或不是对象' })
  const data = decoded as Record<string, unknown>
  if (data.status_code !== 0)
    throw new EndpointError({ kind: 'unknown', code: 'PLATFORM_ERROR', message: '音乐详情未返回明确的 status_code: 0' })
  const value = data.music_info
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new EndpointError({ kind: 'parse', code: 'EMPTY_RESPONSE', message: '音乐详情缺少 music_info 对象' })
  const music = value as Record<string, unknown>
  const ids = [music.id_str, music.mid, music.id].flatMap((id): string[] => {
    if (typeof id === 'string' && id.length > 0) return [id]
    if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return [String(id)]
    return []
  })
  if (!ids.length) throw new EndpointError({ kind: 'parse', code: 'EMPTY_RESPONSE', message: '音乐详情缺少可精确比较的音乐 ID' })
  if (ids.some((id) => id !== params.music_id))
    throw new EndpointError({ kind: 'not_found', code: 'NOT_FOUND', message: '音乐详情 ID 与请求不匹配' })
  return decoded as T
}
export const normalizeMusicWorks = <T>(decoded: unknown, params: { preserve_identity?: boolean }): T => {
  if (params.preserve_identity !== true) return decoded as T
  const page = decoded && typeof decoded === 'object' && !Array.isArray(decoded) ? (decoded as Record<string, unknown>) : null
  if (!page || page.status_code !== 0)
    throw new EndpointError({ kind: 'unknown', code: 'PLATFORM_ERROR', message: '音乐列表未返回明确的 status_code: 0' })
  if (!Array.isArray(page.aweme_list))
    throw new EndpointError({ kind: 'parse', code: 'EMPTY_RESPONSE', message: '音乐列表缺少 aweme_list 数组' })
  return decoded as T
}
