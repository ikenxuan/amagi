import type { ResponseSchema } from 'amagi/contracts/response-schema'
import { buildOpenApiSpec } from 'amagi/server/openapi'
import { RESPONSE_SCHEMAS as schemas } from 'amagi/server/response-schemas.generated'
import { describe, expect, it } from 'vitest'
const resolve = (node: ResponseSchema): ResponseSchema =>
  node.$ref ? resolve(schemas.definitions[String(node.$ref).replace('#/components/schemas/', '')]) : node
const branches = (node: ResponseSchema): ResponseSchema[] => {
  const resolved = resolve(node)
  const union = (resolved.anyOf ?? resolved.oneOf) as ResponseSchema[] | undefined
  return union ? union.flatMap(branches) : [resolved]
}
const prop = (node: ResponseSchema, key: string): ResponseSchema => {
  const value = branches(node)
    .map((branch) => (branch.properties as Record<string, ResponseSchema> | undefined)?.[key])
    .find((property) => property !== undefined)
  if (!value) throw new Error(`缺少响应字段 ${key}`)
  return resolve(value)
}

describe('新增作品接口与 web-mobile 模式进入生成规范', () => {
  it('slidesinfo的核心多图和可选video具体结构被生成，而非data空壳', () => {
    const data = schemas.byEndpoint.douyin_slidesInfo
    const work = resolve(prop(data, 'aweme_details').items as ResponseSchema)
    expect(prop(work, 'aweme_id').type).toBe('string')
    const image = resolve(prop(work, 'images').items as ResponseSchema)
    expect(prop(image, 'uri').type).toBe('string')
    expect(image.required).not.toContain('video')
    expect(prop(prop(image, 'video'), 'duration').type).toBe('number')
  })
  it('WebCookieWork保留Web与旧App所有原始叶子响应，不合并必填字段', () => {
    const union = schemas.byEndpoint.douyin_appWebCookieWork
    expect(union.anyOf).toHaveLength(4)
    const refs = (union.anyOf as ResponseSchema[]).map((branch) => JSON.stringify(branch))
    for (const name of ['ParseWork_V0', 'ParseWork_V1', 'ParseWork_Error_V0', 'AppParseWork_V0']) {
      expect(refs.some((ref) => String(ref).includes(`.${name}.`))).toBe(true)
    }
    for (const response of branches(union)) {
      const detail = prop(response, 'aweme_detail')
      if (detail.type === 'null') continue
      expect(prop(detail, 'aweme_id').type).toBe('string')
      expect(prop(detail, 'is_story').type).toBe('number')
      expect(prop(detail, 'is_25_story').type).toBe('number')
    }
  })
  it('五个详情route移动选项可省略，两个新route不公开Cookie参数', () => {
    const spec = buildOpenApiSpec() as unknown as {
      paths: Record<string, { get: { parameters: Array<{ name: string; required: boolean; schema: { enum?: string[] } }> } }>
    }
    for (const route of ['fetch_one_work', 'fetch_video_work', 'fetch_image_album_work', 'fetch_slides_work', 'fetch_text_work']) {
      const mode = spec.paths['/api/douyin/' + route].get.parameters.find((p) => p.name === 'request_mode')
      expect(mode?.schema.enum).toEqual(['web', 'web-mobile'])
      expect(mode?.required).toBe(false)
    }
    const slides = spec.paths['/api/douyin/fetch_slides_info'].get.parameters
    expect(slides.map((p) => p.name)).toEqual(['aweme_id'])
    const webApp = spec.paths['/api/douyin/app_fetch_web_cookie_work'].get.parameters
    expect(webApp.map((p) => p.name)).toEqual(['aweme_id', 'detail_source', 'detail_profile'])
    const source = webApp.find((p) => p.name === 'detail_source')
    expect(source?.schema.enum).toEqual(['web', 'app'])
    expect(source?.required).toBe(false)
    const profile = webApp.find((p) => p.name === 'detail_profile')
    expect(profile?.schema.enum).toEqual(['default', 'story38'])
    expect(profile?.required).toBe(false)
    expect(webApp.some((p) => /cookie/i.test(p.name))).toBe(false)
  })
})
