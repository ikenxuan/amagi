import { createClient } from 'amagi/client/createClient'
import { createStaticAwemeFetcher } from 'amagi/model/fetchers/douyin/aweme'
import { createDouyinRoutes } from 'amagi/platforms/douyin/routes'
import { resolveDouyinShareInput } from 'amagi/platforms/douyin/share-input'
import axios, { type AxiosAdapter } from 'axios'
import express from 'express'
import { afterEach, describe, expect, it } from 'vitest'

import { closeAllServers, listenOnRandomPort } from '../../helpers/listen'

afterEach(closeAllServers)

const codeInfo = 'ǚfejhi0svxYb9➝'
const carrierResponse = {
  status_code: 0,
  data: {
    schema: 'aweme://article/detail?item_id=7580675484447558953&share_scene=long_article',
    share_scene: 'long_article',
    activity_info: '{}',
    popup_cover: 'https://cdn.example/cover.png',
    share_user_info: {
      nick_name: '分享者',
      user_id: '2743994658329064',
      sec_uid: 'public-sec-uid',
      avatar: { uri: 'avatar', url_list: ['https://cdn.example/avatar.jpeg'] }
    }
  },
  extra: { logid: 'request-log', now: 1796485518411 }
}

describe('Douyin anonymous App share endpoints', () => {
  it.each(['', 'http://signer.local'])('fetches share settings without cookies or signing, signer=%s', async (signerBaseUrl) => {
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      expect(config.headers.get('Cookie')).toBeUndefined()
      expect(config.headers.get('X-Khan')).toBeUndefined()
      return { status: 200, statusText: 'OK', headers: {}, config, data: { status_code: 0, command_patterns: ['test-rule'] } }
    }
    const result = await createClient({
      douyin: { web: { cookie: 'sessionid=web' }, app: { signerBaseUrl } },
      request: { adapter, headers: { Cookie: 'sessionid=injected' } }
    }).douyin.app.shareSettings()

    expect(result).toMatchObject({ success: true, data: { command_patterns: ['test-rule'] } })
    expect(urls).toEqual(['https://aweme.snssdk.com/aweme/v2/platform/share/settings/'])
  })

  it.each(['', 'http://signer.local'])('resolves a Unicode article code anonymously, signer=%s', async (signerBaseUrl) => {
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      const url = new URL(config.url!)
      expect(url.origin + url.pathname).toBe('https://aweme.snssdk.com/aweme/share/carrier/parse/')
      expect(Object.fromEntries(url.searchParams)).toEqual({ aid: '1128', carrier_type: '3', code_info: codeInfo, source_from: '' })
      expect(config.headers.get('Cookie')).toBeUndefined()
      expect(config.headers.get('X-Khan')).toBeUndefined()
      expect(config.headers.get('User-Agent')).toContain('Mozilla/5.0')
      expect(config.timeout).toBe(23000)
      expect(config.params).toBeUndefined()
      return { status: 200, statusText: 'OK', headers: {}, config, data: carrierResponse }
    }
    const result = await createClient({
      douyin: { web: { cookie: 'sessionid=web' }, app: { signerBaseUrl } },
      request: { adapter, headers: { Cookie: 'sessionid=injected', 'X-Khan': 'injected' }, params: { device_id: 'injected' } }
    }).douyin.app.shareCarrierParse({ code_info: codeInfo }, { timeout: 23000 })

    expect(result).toMatchObject({ success: true, data: carrierResponse })
    if (result.success) expect(new URL(result.data.data.schema).searchParams.get('item_id')).toBe('7580675484447558953')
    expect(urls).toHaveLength(1)
  })

  it.each(['  ##a+b/c=_-##  ', '  ︽︽PXegNo5oouy3c9※※  ', '   '])('sends code_info unchanged: %j', async (codeInfo) => {
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      const url = new URL(config.url!)
      expect(Object.fromEntries(url.searchParams)).toEqual({
        aid: '1128',
        carrier_type: '5',
        code_info: codeInfo,
        source_from: 'clipboard&share=1'
      })
      return { status: 200, statusText: 'OK', headers: {}, config, data: carrierResponse }
    }
    const result = await createClient({ request: { adapter } }).douyin.app.shareCarrierParse({
      code_info: codeInfo,
      carrier_type: 5,
      source_from: 'clipboard&share=1'
    })
    expect(result.success).toBe(true)
    expect(urls.map((url) => new URL(url).pathname)).toEqual(['/aweme/share/carrier/parse/'])
  })

  it.each(['settings', 'carrier'] as const)('isolates %s from shared Axios identity defaults', async (endpoint) => {
    const previousCommonHeaders = axios.defaults.headers.common
    const previousGetHeaders = axios.defaults.headers.get
    const previous = {
      params: axios.defaults.params,
      auth: axios.defaults.auth,
      transformResponse: axios.defaults.transformResponse,
      parseReviver: axios.defaults.parseReviver,
      adapter: axios.defaults.adapter,
      timeout: axios.defaults.timeout
    }
    const requests: Array<Parameters<AxiosAdapter>[0]> = []
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: JSON.stringify(endpoint === 'settings' ? { status_code: 0, command_patterns: ['test-rule'] } : carrierResponse)
      }
    }
    try {
      axios.defaults.headers.common = { ...previousCommonHeaders, Cookie: 'sessionid=global', 'X-Khan': 'global-signature' }
      axios.defaults.headers.get = { ...previousGetHeaders, Cookie: 'sessionid=global-get' }
      axios.defaults.params = { aid: '6383', device_id: 'global-device' }
      axios.defaults.auth = { username: 'global', password: 'global-password' }
      axios.defaults.transformResponse = [(data) => ({ injected: data })]
      axios.defaults.parseReviver = () => 'injected'
      axios.defaults.adapter = adapter
      axios.defaults.timeout = 19000
      const api = createClient({ request: { timeout: 23000 } }).douyin.app
      const result = endpoint === 'settings' ? await api.shareSettings() : await api.shareCarrierParse({ code_info: codeInfo })

      expect(requests).toHaveLength(1)
      const config = requests[0]
      expect(config.headers.get('Cookie')).toBeUndefined()
      expect(config.headers.get('X-Khan')).toBeUndefined()
      expect(config.params).toBeUndefined()
      expect(config.auth).toBeUndefined()
      expect(config.timeout).toBe(23000)
      expect(result.success).toBe(true)
      const url = new URL(config.url!)
      expect(Object.fromEntries(url.searchParams)).toEqual(
        endpoint === 'settings' ? {} : { aid: '1128', carrier_type: '3', code_info: codeInfo, source_from: '' }
      )
      expect(axios.defaults.headers.common.Cookie).toBe('sessionid=global')
      expect(axios.defaults.params).toEqual({ aid: '6383', device_id: 'global-device' })
    } finally {
      axios.defaults.headers.common = previousCommonHeaders
      axios.defaults.headers.get = previousGetHeaders
      Object.assign(axios.defaults, previous)
    }
  })

  it.each([{ code_info: '' }, { code_info: codeInfo, carrier_type: 0 }, { code_info: codeInfo, carrier_type: 3.5 }])(
    'rejects invalid parameters before sending: %j',
    async (params) => {
      const adapter: AxiosAdapter = async () => {
        throw new Error('invalid parameters must not reach transport')
      }
      const result = await createClient({ request: { adapter } }).douyin.app.shareCarrierParse(params)
      expect(result).toMatchObject({ success: false, error: { kind: 'validation' }, meta: { attempts: 0 } })
    }
  )

  it('returns platform errors without cleaning the input or calling another endpoint', async () => {
    const codeInfo = '  ︽︽PXegNo5oouy3c9※※  '
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { status_code: 100002, data: { message: 'code_info参数不合法' } }
      }
    }
    const result = await createClient({ request: { adapter } }).douyin.app.shareCarrierParse({ code_info: codeInfo })
    expect(result).toMatchObject({ success: false, error: { platform: { code: 100002 } } })
    expect(urls).toHaveLength(1)
    expect(new URL(urls[0]).pathname).toBe('/aweme/share/carrier/parse/')
    expect(new URL(urls[0]).searchParams.get('code_info')).toBe(codeInfo)
  })

  it.each([{ share_user_info: { avatar: {} } }, { schema: '' }, { schema: null }])('reports an unmatched carrier: %j', async (data) => {
    const adapter: AxiosAdapter = async (config) => ({ status: 200, statusText: 'OK', headers: {}, config, data: { status_code: 0, data } })
    const result = await createClient({ request: { adapter } }).douyin.app.shareCarrierParse({ code_info: codeInfo, carrier_type: 4 })
    expect(result).toMatchObject({ success: false, error: { kind: 'not_found', code: 'NOT_FOUND', platform: { code: 0 } } })
  })

  it('exposes the anonymous parser on the static App fetcher', async () => {
    const adapter: AxiosAdapter = async (config) => ({ status: 200, statusText: 'OK', headers: {}, config, data: carrierResponse })
    const result = await createStaticAwemeFetcher().appFetchShareCarrierParse({ code_info: codeInfo }, {}, { adapter })
    expect(result).toMatchObject({ success: true, data: carrierResponse })
  })

  it('accepts numeric HTTP query parameters through the generated App route', async () => {
    const adapter: AxiosAdapter = async (config) => {
      expect(new URL(config.url!).searchParams.get('carrier_type')).toBe('5')
      expect(config.headers.get('Cookie')).toBeUndefined()
      return { status: 200, statusText: 'OK', headers: {}, config, data: carrierResponse }
    }
    const app = express()
    app.use('/api/douyin', createDouyinRoutes('sessionid=web', { adapter }))
    const { base } = await listenOnRandomPort(app)
    const query = new URLSearchParams({ code_info: codeInfo, carrier_type: '5' })
    const response = await fetch(`${base}/api/douyin/app_fetch_share_carrier_parse?${query}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ success: true, data: carrierResponse })
  })
})

describe('official command helper with real SDK callbacks', () => {
  it('continues past unmatched SDK carriers without requiring debug mode', async () => {
    const carriers: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      const url = new URL(config.url!)
      const carrier = url.searchParams.get('carrier_type')
      if (carrier !== null) carriers.push(carrier)
      const data =
        carrier === null
          ? { status_code: 0, command_patterns: [codeInfo] }
          : carrier === '6'
            ? carrierResponse
            : { status_code: 0, data: carrier === '3' ? {} : { schema: carrier === '4' ? '' : null } }
      return { status: 200, statusText: 'OK', headers: {}, config, data }
    }
    const app = createClient({ request: { adapter } }).douyin.app
    const result = await resolveDouyinShareInput(codeInfo, {
      shareSettings: () => app.shareSettings(),
      shareCarrierParse: (params) => app.shareCarrierParse(params)
    })
    expect(result).toEqual({ id: '7580675484447558953', source: 'official_command', share_scene: 'long_article' })
    expect(carriers).toEqual(['3', '4', '5', '6'])
  })

  it('returns null after checking every carrier when none matches', async () => {
    const carriers: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      carriers.push(new URL(config.url!).searchParams.get('carrier_type')!)
      return { status: 200, statusText: 'OK', headers: {}, config, data: { status_code: 0, data: { schema: '' } } }
    }
    const app = createClient({ request: { adapter } }).douyin.app
    expect(
      await resolveDouyinShareInput(codeInfo, {
        commandPatterns: [codeInfo],
        shareCarrierParse: (params) => app.shareCarrierParse(params)
      })
    ).toBeNull()
    expect(carriers).toEqual(['3', '4', '5', '6'])
  })

  it.each([
    { status: 403, data: { status_code: 0, data: { schema: '' } } },
    { status: 429, data: { status_code: 0, data: { schema: '' } } },
    { status: 200, data: '' },
    { status: 200, data: { data: { schema: '' } } },
    { status: 200, data: { status_code: 100002, data: { schema: '' } } },
    { status: 200, data: { status_code: 0, user: {}, data: { schema: '' } } },
    { status: 200, data: { status_code: 0, filter_detail: { filter_reason: 'private_filter' }, data: { schema: '' } } },
    { status: 200, data: { status_code: 0, search_nil_info: { search_nil_type: 'antispam_check' }, data: { schema: '' } } },
    { status: 200, headers: { 'bdturing-verify': '1' }, data: { status_code: 0, data: { schema: '' } } },
    { status: 200, data: { status_code: 0, data: { schema: '   ' } } },
    { status: 200, data: { status_code: 0, data: { schema: 123 } } },
    { status: 200, data: { status_code: 0, data: [] } },
    { status: 200, data: { status_code: 0, data: 'invalid' } },
    { status: 200, data: { status_code: 0, data: { schema: 'https://example.invalid/video/123' } } }
  ])('stops SDK callbacks on failures or invalid schemas: %j', async (response) => {
    const carriers: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      carriers.push(new URL(config.url!).searchParams.get('carrier_type')!)
      return { statusText: 'response', headers: {}, ...response, config }
    }
    const app = createClient({ request: { adapter } }).douyin.app
    expect(
      await resolveDouyinShareInput(`${codeInfo} second`, {
        commandPatterns: [codeInfo, 'second'],
        shareCarrierParse: (params) => app.shareCarrierParse(params)
      })
    ).toBeNull()
    expect(carriers).toEqual(['3'])
  })
})
