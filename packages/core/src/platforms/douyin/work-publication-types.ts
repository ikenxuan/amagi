/** 抖音作品 create_time 的原始 Unix 时间戳（秒），不是毫秒或格式化日期。 */
export type DouyinWorkCreateTime = number

/** 作品 IP 属地原始文本，不是作者／评论 IP；不包含地区名称转换。 */
export type DouyinWorkIpAttribution = string

/** 作品 city 原始代码字符串，可能是国内行政代码或 GeoNames ID。 */
export type DouyinWorkCityCode = string

/** 作品 region 原始国家／地区代码，不是客户端请求地域或中文名称枚举。 */
export type DouyinWorkRegionCode = string

/** 作品原始归属地／发布地字段；缺字段就保持缺字段，转换交消费插件。 */
export interface DouyinWorkLocationFields {
  readonly ip_attribution?: DouyinWorkIpAttribution
  readonly city?: DouyinWorkCityCode
  readonly region?: DouyinWorkRegionCode
}

/** 通用作品原始发布字段视图；具体响应中已有必填 create_time 仍是必填。 */
export interface DouyinWorkPublicationFields extends DouyinWorkLocationFields {
  readonly create_time?: DouyinWorkCreateTime
}
