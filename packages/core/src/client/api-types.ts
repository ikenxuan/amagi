import type { RequestConfig } from '../contracts/request'
import type { LoginNamespace } from '../contracts/session'
import type { bilibiliRegistry } from '../platforms/bilibili/endpoints'
import type { douyinAppRegistry, douyinWebRegistry } from '../platforms/douyin/registry'
import type { DouyinGuestWebApi } from '../platforms/douyin/web-guest'
import type { checkDouyinLoginState } from '../platforms/douyin/web/loginState'
import type { kuaishouRegistry } from '../platforms/kuaishou/endpoints'
import type { xiaohongshuRegistry } from '../platforms/xiaohongshu/endpoints'
import type { AuthApi, DataApi, SuccessAuthApi, SuccessDataApi } from './api'
import type { createLegacyClient } from './legacy-client'
import type { AmagiRequest } from './request'

type Runtime = ReturnType<typeof createLegacyClient>

/** 登录会话与登录态查询，绑定当前 Web Cookie。 */
export type DouyinWebAuth = AuthApi<'douyin', typeof douyinWebRegistry> &
  LoginNamespace & {
    status(requestConfig?: RequestConfig): ReturnType<typeof checkDouyinLoginState>
  }
export type BilibiliAuth = AuthApi<'bilibili', typeof bilibiliRegistry> &
  LoginNamespace & {
    refresh: Runtime['bilibili']['refreshCredential']
  }
export type KuaishouAuth = AuthApi<'kuaishou', typeof kuaishouRegistry> & LoginNamespace
export type XiaohongshuAuth = LoginNamespace

/** 抖音 Web 数据接口。 */
export type DouyinWebApi = DataApi<'douyin', typeof douyinWebRegistry> & {
  guest: DouyinGuestWebApi
  request: AmagiRequest
  auth: DouyinWebAuth
}
/** 抖音 App 数据接口。amagi 管理游客设备和 Cookie，服务只执行原生密码操作。 */
export type DouyinAppApi = DataApi<'douyin', typeof douyinAppRegistry> & {
  request: AmagiRequest
  guest: Runtime['douyin']['appGuest']
}
export type BilibiliApi = DataApi<'bilibili', typeof bilibiliRegistry> & {
  request: AmagiRequest
  auth: BilibiliAuth
}
export type KuaishouApi = DataApi<'kuaishou', typeof kuaishouRegistry> & {
  request: AmagiRequest
  auth: KuaishouAuth
}
export type XiaohongshuApi = DataApi<'xiaohongshu', typeof xiaohongshuRegistry> & {
  request: AmagiRequest
  auth: XiaohongshuAuth
}

/** 包根工厂的稳定类型边界；各平台业务方法仍从端点注册表自动映射。 */
export interface AmagiClient extends Pick<Runtime, 'startServer' | 'events' | 'on' | 'once'> {
  douyin: { web: DouyinWebApi; app: DouyinAppApi }
  bilibili: BilibiliApi
  kuaishou: KuaishouApi
  xiaohongshu: XiaohongshuApi
}

interface SuccessDouyinWebAuth extends SuccessAuthApi<'douyin', typeof douyinWebRegistry>, LoginNamespace {
  status: DouyinWebAuth['status']
}
interface SuccessBilibiliAuth extends SuccessAuthApi<'bilibili', typeof bilibiliRegistry>, LoginNamespace {
  refresh: BilibiliAuth['refresh']
}
interface SuccessKuaishouAuth extends SuccessAuthApi<'kuaishou', typeof kuaishouRegistry>, LoginNamespace {}

interface SuccessDouyinWebApi extends SuccessDataApi<'douyin', typeof douyinWebRegistry> {
  guest: DouyinGuestWebApi
  request: AmagiRequest
  auth: SuccessDouyinWebAuth
}
interface SuccessDouyinAppApi extends SuccessDataApi<'douyin', typeof douyinAppRegistry> {
  request: AmagiRequest
  guest: DouyinAppApi['guest']
}
interface SuccessBilibiliApi extends SuccessDataApi<'bilibili', typeof bilibiliRegistry> {
  request: AmagiRequest
  auth: SuccessBilibiliAuth
}
interface SuccessKuaishouApi extends SuccessDataApi<'kuaishou', typeof kuaishouRegistry> {
  request: AmagiRequest
  auth: SuccessKuaishouAuth
}
interface SuccessXiaohongshuApi extends SuccessDataApi<'xiaohongshu', typeof xiaohongshuRegistry> {
  request: AmagiRequest
  auth: XiaohongshuAuth
}

/**
 * 给「失败必抛」封装使用的 v7 门面类型，不改变默认工厂的运行时行为。
 *
 * 仅端点返回值投影为 AmagiSuccess；保留泛型默认响应、可省略参数和单次请求配置。
 * request、guest、扫码会话与非信封 auth 结果仍保持原类型，封装方必须兑现失败抛出语义。
 */
export interface SuccessAmagiClient extends Pick<AmagiClient, 'startServer' | 'events' | 'on' | 'once'> {
  douyin: { web: SuccessDouyinWebApi; app: SuccessDouyinAppApi }
  bilibili: SuccessBilibiliApi
  kuaishou: SuccessKuaishouApi
  xiaohongshu: SuccessXiaohongshuApi
}
