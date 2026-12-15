import { describe, expect, it } from 'vitest'

import { createCorpusSample, planCorpusTypes } from '../src/index'

describe('Web 评论按录制形状生成独立类型', () => {
  it.each(['comments', 'commentReplies'])('%s 不跨形状补字段或放宽必填属性', (endpoint) => {
    const samples = [0, 1].map((shapeIndex) => {
      const result = createCorpusSample({
        platform: 'douyin',
        endpoint,
        params: { aweme_id: 'work', ...(shapeIndex === 1 ? { request_mode: 'web-mobile' } : {}) },
        shapeIndex,
        raw: {
          status_code: 0,
          ...(shapeIndex === 1 ? { comment_common_data: 'metadata', need_fix_total: true } : {}),
          comments: [
            {
              cid: 'comment',
              ...(shapeIndex === 1 ? { comment_token: 'token' } : { stick_position: 0 }),
              user:
                shapeIndex === 1
                  ? { cover_url: [{ uri: 'cover' }], verification_type: 0, follow_area: null }
                  : { cover_url: null, geofencing: null, aweme_control: { can_comment: true }, follow_status: 0 }
            }
          ]
        },
        http: { status: 200 },
        amagiVersion: '7.0.0',
        recordedAt: new Date('2026-12-06T00:00:00Z')
      })
      if (!('sample' in result)) throw new Error('Expected sample')
      return result.sample
    })
    const before = JSON.stringify(samples)
    const input = {
      endpoints: [{ platform: 'douyin', endpoint, samples, sidecar: { paths: {}, discriminantPath: false as const } }],
      now: new Date('2026-12-07T00:00:00Z')
    }
    const name = endpoint === 'comments' ? 'Comments' : 'CommentReplies'
    const plan = planCorpusTypes(input)
    const v0 = plan.files.get(`douyin/${name}/${name}_V0.ts`)!
    const v1 = plan.files.get(`douyin/${name}/${name}_V1.ts`)!
    for (const field of ['comment_token', 'comment_common_data', 'need_fix_total', 'follow_area', 'verification_type']) {
      expect(v0).not.toMatch(new RegExp(`^  ${field}\\??:`, 'm'))
      expect(v1).toMatch(new RegExp(`^  ${field}:`, 'm'))
    }
    expect(v0).toContain('stick_position: number')
    expect(v0).toContain('aweme_control: AwemeControl')
    expect(v0).toContain('follow_status: number')
    expect(v0).toContain('cover_url: null')
    expect(v0).toContain('geofencing: null')
    expect(v1).not.toMatch(/^  (?:stick_position|aweme_control|follow_status)\??:/m)
    expect(plan.files.get(`douyin/${name}/index.ts`)).toContain(`export type ${name}Success = ${name}_V0 | ${name}_V1`)
    expect(planCorpusTypes(input).files).toEqual(plan.files)
    expect(JSON.stringify(samples)).toBe(before)
  })
})
