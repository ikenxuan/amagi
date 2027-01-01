import zod from 'zod'

import { kuaishouApiUrls } from '../api'
import { hxfalcon } from '../sign/steps'
import { defineKuaishouEndpoint, type } from './define'

/** 官网 PC 主页展示的 userProfile 字段，不代表完整响应。 */
export interface KuaishouAuthorProfileFields {
  /** 快手号，不是作品的 photo.userEid。 */
  userDefineId?: string | null
  ownerCount?: {
    /** 作者累计获赞，不是单个作品的点赞数。 */
    like?: number | string | null
    /** 粉丝数 */
    fan?: number | string | null
    /** 关注数 */
    follow?: number | string | null
  } | null
}

export const authorProfile = defineKuaishouEndpoint({
  name: 'kuaishou.authorProfile',
  route: '/fetch_author_profile',
  doc: {
    summary: '快手 PC 作者主页',
    description:
      '按作者公开 ID 单次查询主页，不调用直播站聚合。官网展示的累计获赞取自 userProfile.ownerCount.like，快手号取自 userProfile.userDefineId。匿名访问可能被拒绝。'
  },
  params: zod.object({
    principalId: zod.string().trim().min(1, { error: 'principalId 不能为空' }).describe('作者公开 ID，取作品的 photo.userEid')
  }),
  preserveIdentity: true,
  sign: [hxfalcon()],
  build: (params) => {
    const { method, url, body } = kuaishouApiUrls.authorProfile(params)
    return { method, url, body }
  },
  // 未录到成功样本，保留上游原始信封。
  response: type<any>()
})
