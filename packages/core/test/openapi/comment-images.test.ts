import { beforeAll, describe, expect, it } from 'vitest'

import { buildResponseSchemas } from '../../scripts/gen-response-schemas.mjs'
import type { ResponseSchema, ResponseSchemas } from '../../src/contracts/response-schema'

let schemas: ResponseSchemas
beforeAll(() => {
  schemas = buildResponseSchemas()
}, 120_000)

const resolve = (schema: ResponseSchema): ResponseSchema => {
  if (!schema.$ref) return schema
  return resolve(schemas.definitions[String(schema.$ref).replace('#/components/schemas/', '')])
}

/** 成功响应现在是不同 `_Vn` 形状的联合；这些 helper 在每个成员里找对应字段。 */
const branches = (schema: ResponseSchema): ResponseSchema[] => {
  const node = resolve(schema)
  const union = (node.anyOf ?? node.oneOf) as ResponseSchema[] | undefined
  return union === undefined ? [node] : union.flatMap(branches)
}

const unionOf = (members: ResponseSchema[]): ResponseSchema => {
  if (members.length === 0) throw new Error('响应 schema 中没有匹配的成员')
  return members.length === 1 ? members[0]! : { anyOf: members }
}

const prop = (schema: ResponseSchema, key: string): ResponseSchema => {
  const found = branches(schema).flatMap((node) => {
    const properties = node.properties as Record<string, ResponseSchema> | undefined
    const value = properties?.[key]
    return value === undefined ? [] : branches(value)
  })
  return unionOf(found)
}

const itemsOf = (schema: ResponseSchema): ResponseSchema =>
  unionOf(
    branches(schema)
      .filter((node) => node.type === 'array' && node.items !== undefined)
      .flatMap((node) => branches(node.items as ResponseSchema))
  )

const hasType = (schema: ResponseSchema, type: string): boolean => branches(schema).some((node) => node.type === type)

const requiredInEveryBranch = (schema: ResponseSchema, key: string): boolean => {
  const nodes = branches(schema)
  return nodes.length > 0 && nodes.every((node) => ((node.required as string[] | undefined) ?? []).includes(key))
}

describe('二级评论多图进入对外响应 schema', () => {
  it.each(['douyin_appCommentReplies', 'douyin_commentReplies'])('%s 图片为可空数组且缩略图可缺省', (key) => {
    const comment = itemsOf(prop(schemas.byEndpoint[key]!, 'comments'))
    const list = prop(comment, 'image_list')
    expect(hasType(list, 'null')).toBe(true)
    const image = itemsOf(list)
    expect(branches(image).every((member) => ((member.required as string[] | undefined) ?? []).includes('origin_url'))).toBe(true)
    expect(branches(image).every((member) => ((member.required as string[] | undefined) ?? []).includes('crop_url'))).toBe(true)
    expect(branches(image).every((member) => ((member.required as string[] | undefined) ?? []).includes('medium_url'))).toBe(true)
    expect(requiredInEveryBranch(image, 'download_url')).toBe(false)
    expect(requiredInEveryBranch(image, 'thumb_url')).toBe(false)
    expect(hasType(prop(prop(image, 'origin_url'), 'uri'), 'string')).toBe(true)
    expect(hasType(prop(prop(image, 'origin_url'), 'url_list'), 'array')).toBe(true)
  })

  it('一级 Web 评论内嵌回复在联合类型中包含图片数组分支', () => {
    const comment = itemsOf(prop(schemas.byEndpoint.douyin_comments!, 'comments'))
    const reply = itemsOf(prop(comment, 'reply_comment'))
    expect(hasType(prop(reply, 'image_list'), 'array')).toBe(true)
  })
})

describe('Web 两模式字段进入 schema，并保留独立响应形状', () => {
  const parent = () => itemsOf(prop(schemas.byEndpoint.douyin_comments!, 'comments'))
  const reply = () => itemsOf(prop(schemas.byEndpoint.douyin_commentReplies!, 'comments'))

  it('评论 token 与响应元数据有具体类型，且不强迫所有形状都返回', () => {
    expect(hasType(prop(parent(), 'comment_token'), 'string')).toBe(true)
    expect(hasType(prop(reply(), 'comment_token'), 'string')).toBe(true)
    expect(requiredInEveryBranch(parent(), 'comment_token')).toBe(false)
    expect(requiredInEveryBranch(reply(), 'comment_token')).toBe(false)
    expect(hasType(prop(schemas.byEndpoint.douyin_comments!, 'need_fix_total'), 'boolean')).toBe(true)
    expect(hasType(prop(schemas.byEndpoint.douyin_comments!, 'comment_common_data'), 'string')).toBe(true)
  })

  it.each(['douyin_comments', 'douyin_commentReplies'])('%s 不在 V0 补 token，V1 保持必填', (key) => {
    const comments = branches(schemas.byEndpoint[key]!).map((response) => itemsOf(prop(response, 'comments')))
    expect(comments).toHaveLength(2)
    const legacy = comments.filter((comment) => (comment.properties as Record<string, ResponseSchema>).comment_token === undefined)
    const mobile = comments.filter((comment) => (comment.properties as Record<string, ResponseSchema>).comment_token !== undefined)
    expect(legacy).toHaveLength(1)
    expect(mobile).toHaveLength(1)
    expect(requiredInEveryBranch(mobile[0]!, 'comment_token')).toBe(true)
    expect(requiredInEveryBranch(prop(legacy[0]!, 'user'), 'aweme_control')).toBe(true)
    expect((prop(mobile[0]!, 'user').properties as Record<string, ResponseSchema>).aweme_control).toBeUndefined()
  })

  it('一级封面包含具体资源数组，置顶与缩略字段可以缺省', () => {
    const user = prop(parent(), 'user')
    const cover = prop(user, 'cover_url')
    expect(hasType(cover, 'array')).toBe(true)
    expect(hasType(prop(itemsOf(cover), 'uri'), 'string')).toBe(true)
    expect(hasType(prop(user, 'verification_type'), 'number')).toBe(true)
    expect(requiredInEveryBranch(user, 'verification_type')).toBe(false)
    expect(requiredInEveryBranch(parent(), 'stick_position')).toBe(false)
    const image = itemsOf(prop(parent(), 'image_list'))
    expect(
      branches(image).some((member) => (member.properties as Record<string, ResponseSchema> | undefined)?.thumb_url !== undefined)
    ).toBe(true)
    expect(requiredInEveryBranch(image, 'thumb_url')).toBe(false)
  })

  it('用户权限字段按形状保留，存在时内部 boolean 仍有具体 schema', () => {
    for (const comment of [parent(), reply()]) {
      const user = prop(comment, 'user')
      expect(requiredInEveryBranch(user, 'aweme_control')).toBe(false)
      expect(requiredInEveryBranch(user, 'custom_verify')).toBe(false)
      expect(hasType(prop(prop(user, 'aweme_control'), 'can_comment'), 'boolean')).toBe(true)
    }
    expect(requiredInEveryBranch(prop(reply(), 'user'), 'follow_status')).toBe(false)
    expect(requiredInEveryBranch(prop(parent(), 'user'), 'follow_status')).toBe(true)
    expect(branches(reply()).every((node) => (node.properties as Record<string, ResponseSchema>).reply_to_username === undefined)).toBe(
      true
    )
  })
})
