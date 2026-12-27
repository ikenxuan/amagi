import { webMobileCommentRequest } from 'amagi/platforms/douyin/web/commentMode'
import { webMobileWorkDetailRequest } from 'amagi/platforms/douyin/web/workDetailMode'
import { describe, expect, it } from 'vitest'

describe('完整移动Web组合不依赖open来源', () => {
  it.each([
    () => webMobileWorkDetailRequest('7716191762217209103'),
    () => webMobileCommentRequest('https://www.douyin.com/aweme/v1/web/comment/list/?aid=6383')
  ])('官网根Referer且省略Origin', (build) => {
    const headers = build().headers
    expect(headers).not.toHaveProperty('Origin')
    expect(headers).toHaveProperty('Referer', 'https://www.douyin.com/')
    expect(JSON.stringify(headers)).not.toContain('open.douyin.com')
  })
})
