import type { ResponseSchema } from 'amagi/contracts/response-schema'
import { buildOpenApiSpec } from 'amagi/server/openapi'
import { RESPONSE_SCHEMAS as schemas } from 'amagi/server/response-schemas.generated'
import { describe, expect, it } from 'vitest'
const resolve = (node: ResponseSchema): ResponseSchema =>
  node.$ref ? resolve(schemas.definitions[String(node.$ref).replace('#/components/schemas/', '')]) : node
const prop = (node: ResponseSchema, key: string): ResponseSchema =>
  resolve((resolve(node).properties as Record<string, ResponseSchema>)[key])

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
  it('WebCookieWork沿用真实App公开详情类型', () => {
    const detail = prop(schemas.byEndpoint.douyin_appWebCookieWork, 'aweme_detail')
    expect(prop(detail, 'aweme_id').type).toBe('string')
    expect(prop(detail, 'is_story').type).toBe('number')
    expect(prop(detail, 'is_25_story').type).toBe('number')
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
    for (const route of ['fetch_slides_info', 'app_fetch_web_cookie_work']) {
      const params = spec.paths['/api/douyin/' + route].get.parameters
      expect(params.map((p) => p.name)).toEqual(['aweme_id'])
    }
  })
})
