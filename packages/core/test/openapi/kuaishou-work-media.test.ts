import type { ResponseSchema } from 'amagi/contracts/response-schema'
import { RESPONSE_SCHEMAS as schemas } from 'amagi/server/response-schemas.generated'
import { describe, expect, it } from 'vitest'

const resolve = (schema: ResponseSchema): ResponseSchema =>
  schema.$ref ? resolve(schemas.definitions[String(schema.$ref).replace('#/components/schemas/', '')]) : schema
const property = (schema: ResponseSchema, key: string): ResponseSchema =>
  resolve((resolve(schema).properties as Record<string, ResponseSchema>)[key])

describe('快手 Web 作品 OpenAPI 响应', () => {
  it('作者快手号可缺省，userEid 仍必填', () => {
    const photo = property(schemas.byEndpoint.kuaishou_videoWork, 'photo')
    expect(property(photo, 'kwaiId').type).toBe('string')
    expect(photo.required).not.toContain('kwaiId')
    expect(photo.required).toContain('userEid')
  })

  it('两处可选 atlas 的数组及 CDN 元素不是任意 JSON', () => {
    const work = resolve(schemas.byEndpoint.kuaishou_videoWork)
    const ext = property(property(work, 'photo'), 'ext_params')
    for (const owner of [work, ext]) {
      expect(owner.required).not.toContain('atlas')
      const atlas = property(owner, 'atlas')
      expect(atlas.type).toBe('object')
      for (const key of ['cdn', 'list']) {
        const array = property(atlas, key)
        expect(array.type).toBe('array')
        expect(resolve(array.items as ResponseSchema).type).toBe('string')
      }
      const cdnList = property(atlas, 'cdnList')
      expect(cdnList.type).toBe('array')
      expect(property(cdnList.items as ResponseSchema, 'cdn').type).toBe('string')
      expect(property(atlas, 'music').type).toBe('string')
    }
  })
})
