import { defineEndpoint, type } from 'amagi/contracts/endpoint'
import { AmagiHeaders } from 'amagi/contracts/request'
import { execute } from 'amagi/runtime/execute'
import { describe, expect, it } from 'vitest'
import zod from 'zod'

const def = defineEndpoint({
  name: 'douyin.identityTest',
  route: '/__identity',
  params: zod.object({ preserve: zod.boolean().optional() }),
  preserveIdentity: (p) => p.preserve === true,
  build: () => ({ method: 'GET', url: 'https://example.invalid/json', complete: true }),
  sign: false,
  retryOn: ['RISK_CONTROL'],
  response: type<unknown>()
})

describe('显式身份保持策略：默认不变，仅opt-in关自动铸造重放', () => {
  it.each([true, false])('正常响应 preserve=%s 时仅控制平台审计', async (preserve) => {
    let minted = 0
    const sent: string[] = []
    const result = await execute(
      def,
      { preserve },
      {
        ctx: {
          clientId: 'test',
          platform: 'douyin',
          cookie: 'sessionid=original',
          userAgent: 'fixture',
          requestConfig: {},
          send: async (spec) => {
            sent.push(new AmagiHeaders(spec.headers).get('Cookie') ?? '')
            return { status: 200, statusText: 'OK', headers: new AmagiHeaders(), body: { status_code: 0 }, durationMs: 0, url: spec.url }
          }
        },
        ensureCookie: async () => {
          minted++
          return 'sessionid=upgraded'
        },
        judge: () => ({ ok: true })
      }
    )
    expect(result.success).toBe(true)
    expect(minted).toBe(preserve ? 0 : 1)
    // complete请求本身不附加ctx Cookie；显式builder决定身份。
    expect(sent).toEqual([''])
  })
  it('保持身份时风险即停：不审计、不解挑战、不退避重试', async () => {
    let minted = 0
    let solved = 0
    let calls = 0
    let waited = 0
    const result = await execute(
      def,
      { preserve: true },
      {
        ctx: {
          clientId: 'test',
          platform: 'douyin',
          cookie: 'sessionid=original',
          userAgent: 'fixture',
          requestConfig: {},
          send: async (spec) => {
            calls++
            return { status: 429, statusText: 'blocked', headers: new AmagiHeaders(), body: {}, durationMs: 0, url: spec.url }
          }
        },
        ensureCookie: async () => {
          minted++
          return 'sessionid=minted'
        },
        solveChallenge: () => {
          solved++
          return 'sessionid=solved'
        },
        judge: () => ({ ok: false, kind: 'risk', code: 'RISK_CONTROL' }),
        sleep: async () => {
          waited++
        }
      }
    )
    expect(result.success).toBe(false)
    expect([calls, minted, solved, waited]).toEqual([1, 0, 0, 0])
  })
  it('缺省策略仍可审计且按原端点规则重试', async () => {
    let minted = 0
    let calls = 0
    const result = await execute(
      def,
      {},
      {
        ctx: {
          clientId: 'test',
          platform: 'douyin',
          cookie: 'sessionid=original',
          userAgent: 'fixture',
          requestConfig: {},
          send: async (spec) => {
            calls++
            return { status: 200, statusText: 'OK', headers: new AmagiHeaders(), body: {}, durationMs: 0, url: spec.url }
          }
        },
        ensureCookie: async () => {
          minted++
          return 'sessionid=upgraded'
        },
        judge: () => ({ ok: false, kind: 'risk', code: 'RISK_CONTROL' }),
        sleep: async () => {}
      }
    )
    expect(result.success).toBe(false)
    expect(minted).toBe(1)
    expect(calls).toBe(4)
  })
})
