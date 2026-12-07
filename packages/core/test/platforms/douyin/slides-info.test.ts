import { createClient } from 'amagi/client/createClient'
import { douyinFetcher } from 'amagi/model/fetchers/douyin'
import { createDouyinRoutes } from 'amagi/platforms/douyin/routes'
import { slidesInfoRequest } from 'amagi/platforms/douyin/web/endpoints/slidesInfo'
import type { AxiosAdapter } from 'axios'
import express from 'express'
import { afterEach, describe, expect, it } from 'vitest'

import { closeAllServers, listenOnRandomPort } from '../../helpers/listen'

afterEach(closeAllServers)
const id = '7715663111840524175'
const payload = {
  status_code: 0,
  aweme_details: [
    {
      aweme_id: id,
      images: [
        {
          uri: 'first',
          width: 1080,
          height: 1920,
          clip_type: 4,
          url_list: ['https://example.invalid/a'],
          download_url_list: [],
          video: { duration: 3000, width: 1080, height: 1920, play_addr: { uri: 'video', url_list: ['https://example.invalid/v'] } }
        },
        { uri: 'second', width: 1080, height: 1920, clip_type: 2, url_list: ['https://example.invalid/b'], download_url_list: [] }
      ]
    }
  ],
  emoji_list: null,
  filter_list: null,
  verification_filter_list: null,
  extra: {},
  log_pb: {}
}

describe('独立 slidesinfo 正式 SDK 与 HTTP 接线', () => {
  it('请求是单个数字字符串ID的完整匿名组合，非Web普通detail', () => {
    const spec = slidesInfoRequest(id)
    const url = new URL(spec.url)
    expect(url.origin + url.pathname).toBe('https://www.iesdouyin.com/web/api/v2/aweme/slidesinfo/')
    expect(url.searchParams.get('aweme_ids')).toBe(`[${id}]`)
    expect(url.searchParams.get('reflow_source')).toBe('reflow_page')
    expect(url.searchParams.get('request_source')).toBe('200')
    expect(url.searchParams.get('verifyFp')).toBe(url.searchParams.get('fp'))
    expect(spec.complete).toBe(true)
    expect(spec.headers).not.toHaveProperty('Cookie')
  })
  it('正式client完整隔离签名Cookie与注入query，原样保留多图/视频', async () => {
    const urls: string[] = []
    const adapter: AxiosAdapter = async (config) => {
      urls.push(config.url!)
      const url = new URL(config.url!)
      expect(url.searchParams.has('a_bogus')).toBe(false)
      expect(url.searchParams.has('X-Bogus')).toBe(false)
      expect(url.searchParams.has('device_id_injected')).toBe(false)
      expect(config.headers.get('Cookie')).toBeUndefined()
      expect(config.headers.get('X-Khan')).toBeUndefined()
      expect(config.headers.get('User-Agent')).toContain('Android 13')
      expect(config.headers.get('Referer')).toBe('https://open.douyin.com/')
      expect(config.timeout).toBe(15000)
      return { status: 200, statusText: 'OK', headers: {}, config, data: payload }
    }
    const result = await createClient({
      douyin: { web: { cookie: 'sessionid=fixture' } },
      request: { adapter, headers: { Cookie: 'sessionid=injected', 'X-Khan': 'injected' }, params: { device_id_injected: '1' } }
    }).douyin.web.slidesInfo({ aweme_id: id }, { timeout: 15000 })
    expect(result.success).toBe(true)
    expect(urls).toHaveLength(1)
    if (result.success) expect(result.data).toEqual(payload)
  })
  it.each(['', 'wrong', '123,456', '[123]', '12&x=1'])('非法单ID零请求：%s', async (aweme_id) => {
    let calls = 0
    const adapter: AxiosAdapter = async () => {
      calls++
      throw new Error('must not send')
    }
    const result = await createClient({ request: { adapter } }).douyin.web.slidesInfo({ aweme_id })
    expect(result.success).toBe(false)
    expect(calls).toBe(0)
  })
  it.each([{ aweme_details: [] }, { aweme_details: [{ aweme_id: 'other', images: [] }] }])(
    'status0但无匹配作品失败且不重试',
    async ({ aweme_details }) => {
      let calls = 0
      const adapter: AxiosAdapter = async (config) => {
        calls++
        return { status: 200, statusText: 'OK', headers: {}, config, data: { ...payload, aweme_details } }
      }
      const result = await createClient({ request: { adapter } }).douyin.web.slidesInfo({ aweme_id: id })
      expect(result).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } })
      expect(calls).toBe(1)
    }
  )
  it.each([403, 429])('HTTP %s不会继续探测或重试', async (status) => {
    let calls = 0
    const adapter: AxiosAdapter = async (config) => {
      calls++
      return { status, statusText: 'blocked', headers: {}, config, data: {} }
    }
    const result = await createClient({ request: { adapter } }).douyin.web.slidesInfo({ aweme_id: id })
    expect(result.success).toBe(false)
    expect(calls).toBe(1)
  })
  it('旧静态fetcher和完整HTTP路由均调用同一端点', async () => {
    const adapter: AxiosAdapter = async (config) => ({ status: 200, statusText: 'OK', headers: {}, config, data: payload })
    const result = await douyinFetcher.fetchSlidesInfo({ aweme_id: id }, '', { adapter })
    expect(result).toMatchObject({ success: true, data: payload })
    const app = express().use('/api/douyin', createDouyinRoutes('', { adapter }))
    const { base } = await listenOnRandomPort(app)
    const response = await fetch(`${base}/api/douyin/fetch_slides_info?aweme_id=${id}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ success: true, data: payload })
  })
})
