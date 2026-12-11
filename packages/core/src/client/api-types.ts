import type { LoginNamespace } from '../contracts/session'
import type { bilibiliRegistry } from '../platforms/bilibili/endpoints'
import type { douyinAppRegistry, douyinWebRegistry } from '../platforms/douyin/registry'
import type { kuaishouRegistry } from '../platforms/kuaishou/endpoints'
import type { xiaohongshuRegistry } from '../platforms/xiaohongshu/endpoints'
import type { SuccessAuthApi, SuccessDataApi } from './api'
import type { createClient } from './createClient'
import type { AmagiRequest } from './request'

/** 包根工厂返回的客户端；类型直接从 createClient 的实现推导。 */
export type AmagiClient = ReturnType<typeof createClient>

/** 登录会话与登录态查询，绑定当前 Web Cookie。 */
export type DouyinWebAuth = AmagiClient['douyin']['web']['auth']
export type BilibiliAuth = AmagiClient['bilibili']['auth']
export type KuaishouAuth = AmagiClient['kuaishou']['auth']
export type XiaohongshuAuth = AmagiClient['xiaohongshu']['auth']

/** 抖音 Web 数据接口。 */
export type DouyinWebApi = AmagiClient['douyin']['web']
/** 抖音 App 数据接口。amagi 管理游客设备和 Cookie，服务只执行原生密码操作。 */
export type DouyinAppApi = AmagiClient['douyin']['app']
export type BilibiliApi = AmagiClient['bilibili']
export type KuaishouApi = AmagiClient['kuaishou']
export type XiaohongshuApi = AmagiClient['xiaohongshu']

type SuccessDouyinWebAuth = SuccessAuthApi<'douyin', typeof douyinWebRegistry> & LoginNamespace & { status: DouyinWebAuth['status'] }
type SuccessBilibiliAuth = SuccessAuthApi<'bilibili', typeof bilibiliRegistry> & LoginNamespace & { refresh: BilibiliAuth['refresh'] }
type SuccessKuaishouAuth = SuccessAuthApi<'kuaishou', typeof kuaishouRegistry> & LoginNamespace

type SuccessDouyinWebApi = SuccessDataApi<'douyin', typeof douyinWebRegistry> & {
  request: AmagiRequest
  auth: SuccessDouyinWebAuth
}
type SuccessDouyinAppApi = SuccessDataApi<'douyin', typeof douyinAppRegistry> & {
  request: AmagiRequest
  guest: DouyinAppApi['guest']
}
type SuccessBilibiliApi = SuccessDataApi<'bilibili', typeof bilibiliRegistry> & {
  request: AmagiRequest
  auth: SuccessBilibiliAuth
}
type SuccessKuaishouApi = SuccessDataApi<'kuaishou', typeof kuaishouRegistry> & {
  request: AmagiRequest
  auth: SuccessKuaishouAuth
}
type SuccessXiaohongshuApi = SuccessDataApi<'xiaohongshu', typeof xiaohongshuRegistry> & {
  request: AmagiRequest
  auth: XiaohongshuAuth
}

/**
 * 给「失败必抛」封装使用的 v7 门面类型，不改变默认工厂的运行时行为。
 *
 * 仅端点返回值投影为 AmagiSuccess；保留泛型默认响应、可省略参数和单次请求配置。
 * request、guest、扫码会话与非信封 auth 结果仍保持原类型，封装方必须兑现失败抛出语义。
 */
export type SuccessAmagiClient = Pick<AmagiClient, 'startServer' | 'events' | 'on' | 'once'> & {
  douyin: { web: SuccessDouyinWebApi; app: SuccessDouyinAppApi }
  bilibili: SuccessBilibiliApi
  kuaishou: SuccessKuaishouApi
  xiaohongshu: SuccessXiaohongshuApi
}
