import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

import type { EndpointCtx } from 'amagi/contracts/endpoint'
import { AmagiHeaders } from 'amagi/contracts/request'
import { createAppDevice, completeAppUrl, registrationBody } from 'amagi/platforms/douyin/app/guest/device'
import { appGuestSessionFor, AppGuestSession } from 'amagi/platforms/douyin/app/guest/session'
import { describe, expect, it } from 'vitest'

import { createDouyinAppSessionSnapshot } from '../../helpers/douyin-app-session'

const versionCases = [
  ['40.0.0', 400000, 400001, 40009900],
  ['40.1.0', 400100, 400101, 40109900],
  ['40.2.0', 400200, 400201, 40209900],
  ['40.3.0', 400300, 400301, 40309900],
  ['40.4.0', 400400, 400401, 40409900],
  ['40.5.0', 400500, 400501, 40509900],
  ['40.6.0', 400600, 400601, 40609900],
  ['40.7.0', 400700, 400701, 40709900],
  ['40.8.0', 400800, 400801, 40809900],
  ['40.9.0', 400900, 400901, 40909900],
  ['41.0.0', 410000, 410001, 41009900],
  ['41.1.0', 410100, 410101, 41109900],
  ['41.2.0', 410200, 410201, 41209900]
] as const

describe('抖音 App 版本选择', () => {
  it.each(versionCases)('%s 在设备 UA、公共参数和注册资料中保持一致', (appVersion, versionCode, manifestVersionCode, updateVersionCode) => {
    const device = createAppDevice(appVersion)
    const userAgent = device.user_agent
    const url = new URL(completeAppUrl('https://aweme.snssdk.com/aweme/v1/feed/?count=1', device, appVersion))
    const registration = registrationBody(device, appVersion).header

    expect(userAgent).toContain('com.ss.android.ugc.aweme/' + versionCode)
    expect(url.searchParams.get('version_name')).toBe(appVersion)
    expect(url.searchParams.get('version_code')).toBe(String(versionCode))
    expect(url.searchParams.get('manifest_version_code')).toBe(String(manifestVersionCode))
    expect(url.searchParams.get('update_version_code')).toBe(String(updateVersionCode))
    expect(registration).toMatchObject({
      app_version: appVersion,
      version_code: versionCode,
      manifest_version_code: manifestVersionCode
    })
  })

  it('签名请求明确携带所选 app_version 和匹配的 URL、UA', async () => {
    const appVersion = '41.1.0'
    const session = new AppGuestSession({
      signerBaseUrl: 'http://signer.local',
      appVersion,
      session: createDouyinAppSessionSnapshot()
    })
    let signingRequest: Record<string, any> | undefined
    const ctx = {
      send: async (spec: { url: string; body?: unknown }) => {
        signingRequest = JSON.parse(String(spec.body))
        return {
          status: 200,
          url: spec.url,
          headers: new AmagiHeaders(),
          durationMs: 0,
          body: {
            ok: true,
            signObject: {
              url: signingRequest!.url,
              app_version: signingRequest!.app_version,
              method: signingRequest!.method,
              headers: signingRequest!.headers
            }
          }
        }
      }
    } as unknown as EndpointCtx

    await session.sign({ method: 'GET', url: 'https://aweme.snssdk.com/aweme/v1/feed/?count=1' }, ctx)

    expect(signingRequest?.app_version).toBe(appVersion)
    expect(new URL(signingRequest!.url).searchParams.get('version_name')).toBe(appVersion)
    expect(new URL(signingRequest!.url).searchParams.get('version_code')).toBe('410100')
    expect(signingRequest!.headers['User-Agent']).toContain('com.ss.android.ugc.aweme/410100')
  })

  it('省略 appVersion 保留 40.7.0，并将不同版本隔离为独立会话', () => {
    const sessionFile = join(mkdtempSync(join(tmpdir(), 'amagi-app-version-')), 'session.json')
    const defaultSession = appGuestSessionFor({ signerBaseUrl: 'http://signer.local', sessionFile })
    const v40Session = appGuestSessionFor({ signerBaseUrl: 'http://signer.local', sessionFile, appVersion: '40.7.0' })
    const v41Session = appGuestSessionFor({ signerBaseUrl: 'http://signer.local', sessionFile, appVersion: '41.2.0' })

    expect(defaultSession).toBe(v40Session)
    expect(v41Session).not.toBe(v40Session)
    expect(defaultSession.device.user_agent).toContain('/400700 ')
    expect(v41Session.device.user_agent).toContain('/410200 ')
  })

  it.each([false, true])('同一个配置对象切换版本后不复用旧版本会话（导入快照=%s）', (importSnapshot) => {
    const options = {
      signerBaseUrl: 'http://signer.local',
      sessionFile: join(mkdtempSync(join(tmpdir(), 'amagi-version-switch-')), 'session.json'),
      appVersion: '40.7.0',
      ...(importSnapshot ? { session: createDouyinAppSessionSnapshot() } : {})
    }
    const oldSession = appGuestSessionFor(options)
    options.appVersion = '41.2.0'
    const newSession = appGuestSessionFor(options)
    expect(newSession).not.toBe(oldSession)
    expect(newSession.device.user_agent).toContain('/410200 ')
    options.appVersion = '40.7.0'
    expect(appGuestSessionFor(options).device.user_agent).toContain('/400700 ')
  })

  it.each([undefined, '40.7.0'])('签名服务回显版本为 %s 时拒绝串用其他版本的结果', async (returnedVersion) => {
    const session = new AppGuestSession({
      signerBaseUrl: 'http://signer.local',
      appVersion: '41.2.0',
      session: createDouyinAppSessionSnapshot()
    })
    const ctx = {
      send: async (spec: { url: string; body?: unknown }) => {
        const request = JSON.parse(String(spec.body))
        return {
          status: 200,
          url: spec.url,
          headers: new AmagiHeaders(),
          durationMs: 0,
          body: { ok: true, signObject: { ...request, app_version: returnedVersion } }
        }
      }
    } as unknown as EndpointCtx
    await expect(
      session.sign({ method: 'GET', url: 'https://aweme.snssdk.com/aweme/v1/aweme/detail/?aweme_id=1' }, ctx)
    ).rejects.toMatchObject({ code: 'APP_SIGNER_INVALID_RESPONSE' })
  })

  it('新会话初始化时，注册资料、激活 URL 和 Feed 签名都使用所选版本', async () => {
    const session = new AppGuestSession({
      signerBaseUrl: 'http://signer.local',
      appVersion: '41.2.0',
      sessionFile: join(mkdtempSync(join(tmpdir(), 'amagi-version-init-')), 'session.json')
    })
    let registered: Record<string, any> = {}
    let activation: URL | undefined
    let signing: Record<string, any> = {}
    const ctx = {
      clientId: 'version-init',
      platform: 'douyin',
      cookie: '',
      userAgent: '',
      requestConfig: {},
      send: async (spec: Parameters<EndpointCtx['send']>[0]) => {
        const url = new URL(spec.url)
        let body: unknown = { status_code: 0 }
        let setCookie: string[] = []
        if (url.pathname.endsWith('/tt-encrypt')) {
          const request = JSON.parse(String(spec.body))
          registered = JSON.parse(gunzipSync(Buffer.from(request.data, 'base64')).toString())
          body = { ok: true, data: Buffer.from('ciphertext').toString('base64') }
        } else if (url.pathname.includes('device_register')) {
          body = { device_id_str: '123', install_id_str: '456' }
        } else if (url.hostname === 'ttwid.bytedance.com') {
          body = { redirect_url: 'https://aweme.snssdk.com/ttwid/union/register/callback/?ticket=test' }
        } else if (url.pathname.includes('/callback/')) {
          setCookie = ['ttwid=visitor; Domain=.snssdk.com; Path=/; Secure']
        } else if (url.pathname.includes('/app_alert_check/')) {
          activation = url
        } else if (url.pathname.endsWith('/sign')) {
          signing = JSON.parse(String(spec.body))
          body = { ok: true, signObject: signing }
        }
        return { url: spec.url, status: 200, headers: new AmagiHeaders(), durationMs: 0, body, setCookie }
      }
    } as unknown as EndpointCtx
    await session.ensure(ctx)
    expect(registered.header).toMatchObject({ app_version: '41.2.0', version_code: 410200, manifest_version_code: 410201 })
    expect(registered.header.user_agent).toContain('/410200 ')
    expect(activation?.searchParams.get('version_name')).toBe('41.2.0')
    expect(signing.app_version).toBe('41.2.0')
    expect(new URL(signing.url).searchParams.get('version_code')).toBe('410200')
  })
})
