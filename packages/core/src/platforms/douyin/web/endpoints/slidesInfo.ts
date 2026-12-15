import zod from 'zod'

import { EndpointError } from '../../../../contracts/error'
import type { RequestSpec } from '../../../../contracts/request'
import { douyinJudge } from '../../shared/judge'
import { createDouyinApiUrls } from '../api'
import { defineDouyinEndpoint, type } from '../define'
import { WEB_MOBILE_WORK_UA } from '../workDetailMode'

/** 已实测 slidesinfo JSON 的核心字段；未列出的扩展仍原样返回，不冒充全部响应模型。 */
export interface DouyinSlidesInfoResource {
  uri: string
  url_list: string[]
  width?: number
  height?: number
  [property: string]: unknown
}
export interface DouyinSlidesInfoImage {
  uri: string
  url_list: string[]
  download_url_list: string[]
  width: number
  height: number
  clip_type: number
  /** 静图可缺少 video；保留原生视频字段，不把图片转成视频。 */
  video?: {
    duration: number
    width: number
    height: number
    play_addr: DouyinSlidesInfoResource
    play_addr_h264?: DouyinSlidesInfoResource
    cover?: DouyinSlidesInfoResource
    [property: string]: unknown
  }
  [property: string]: unknown
}
export interface DouyinSlidesInfoWork {
  aweme_id: string
  images: DouyinSlidesInfoImage[]
  ip_attribution?: string
  region?: string
  city?: string
  [property: string]: unknown
}
export interface DouyinSlidesInfoData {
  status_code: number
  aweme_details: DouyinSlidesInfoWork[]
  emoji_list: unknown[] | null
  filter_list: unknown[] | null
  verification_filter_list: unknown[] | null
  extra: Record<string, unknown>
  log_pb: Record<string, unknown>
  [property: string]: unknown
}

/** 完整固定请求已匿名实测；不继承调用方或 Axios 的 Cookie/签名/桌面参数。 */
export const slidesInfoRequest = (awemeId: string): RequestSpec => ({
  method: 'GET',
  url: createDouyinApiUrls(WEB_MOBILE_WORK_UA).getSlidesInfo({ aweme_id: awemeId }),
  headers: {
    'User-Agent': WEB_MOBILE_WORK_UA,
    Origin: 'https://open.douyin.com',
    Referer: 'https://open.douyin.com/'
  },
  complete: true,
  responseType: 'json'
})

export const slidesInfo = defineDouyinEndpoint({
  name: 'douyin.slidesInfo',
  route: '/fetch_slides_info',
  doc: {
    summary: 'H5 动图/图集详情（slidesinfo）',
    description:
      '独立 www.iesdouyin.com slidesinfo 接口，返回 aweme_details 数组。按已验证完整匿名组合请求，不调用 Web/App 签名；与 Web slidesWork 详情不同。部分图片有 video，静图可无；不承诺所有作品或贴字字段可用。当前仅支持单作品 ID，不假设批量合同。'
  },
  params: zod.object({
    aweme_id: zod.string().regex(/^\d+$/, { error: '作品ID必须为数字字符串' }).describe('作品 ID（字符串，避免整数精度损失）')
  }),
  build: (p) => slidesInfoRequest(p.aweme_id),
  preserveIdentity: true,
  sign: false,
  judge: douyinJudge,
  normalize: (decoded, params): DouyinSlidesInfoData => {
    const data = decoded as DouyinSlidesInfoData
    if (!Array.isArray(data?.aweme_details) || !data.aweme_details.some((work) => work && work.aweme_id === params.aweme_id)) {
      throw new EndpointError({ kind: 'not_found', code: 'NOT_FOUND', message: 'slidesinfo 未返回匹配的作品详情' })
    }
    return data
  },
  response: type<DouyinSlidesInfoData>()
})
