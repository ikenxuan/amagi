import {
  extractDouyinWorkId,
  matchDouyinShareCommands,
  parseDouyinArticleContent,
  parseDouyinYydsCommand,
  resolveDouyinShareInput
} from 'amagi/platforms/douyin/share-input'
import { describe, expect, it, vi } from 'vitest'

const workId = '7708975648740093055'

describe('Douyin share input helpers', () => {
  it('keeps decimal IDs as strings without rounding or stripping zeroes', async () => {
    expect(extractDouyinWorkId(`  ${workId}  `)).toBe(workId)
    expect(extractDouyinWorkId('0009007199254740993')).toBe('0009007199254740993')
    expect(await resolveDouyinShareInput(workId)).toEqual({ id: workId, source: 'id' })
  })

  it.each([
    `https://www.douyin.com/video/${workId}`,
    `https://www.douyin.com/note/${workId}/?share=1`,
    `https://www.douyin.com/article/${workId}`,
    `https://www.douyin.com/slides/${workId}`,
    `https://www.iesdouyin.com/share/video/${workId}/`,
    `https://www.douyin.com/?modal_id=${workId}`,
    `https://www.douyin.com/discover?modal_id=${workId}`,
    `aweme://article/detail?item_id=${workId}`,
    `aweme://aweme/detail?aweme_id=${workId}`
  ])('extracts an exact work ID from an official link: %s', (input) => {
    expect(extractDouyinWorkId(input)).toBe(workId)
  })

  it.each([
    'ID: 7708975648740093055',
    '9007199254740993x',
    '1e19',
    `http://www.douyin.com/video/${workId}`,
    `https://www.douyin.com.evil.example/video/${workId}`,
    `https://www.douyin.com@evil.example/video/${workId}`,
    `https://user:password@www.douyin.com/video/${workId}`,
    `https://www.douyin.com:8443/video/${workId}`,
    `https://www.douyin.com/user/profile?aweme_id=${workId}`,
    `https://aweme.snssdk.com/aweme/v1/play/?aweme_id=${workId}`,
    `aweme://article/detail?item_id=${workId}abc`,
    `aweme://article/detail?id=${workId}`
  ])('does not guess IDs from unrelated or malformed input: %s', (input) => {
    expect(extractDouyinWorkId(input)).toBeNull()
  })
})

// Exact remote rule from dy-share-settings-probe.json in the successful user session.
// It is a character class, NOT a list of alternatives; do not rewrite its delimiters.
const officialRule =
  '[ωω|ÊÊ|ΨΨ|ΘΘ|ππ|ㄍㄍ|ΦΦ|ÑÑ|ŠŠ|▽▽|ÄÄ|ΔΔ|￠￠|ηη|Э|Ю|Я|д|ё|ζ|ξ|ǐ|爱|哈|喽|嗨|嗯|好|么|哒|吗|我|︽︽|∏∏|※※|➝➝|ǚǚ|бб|жж|ˇˇ|êê|йй|¥¥|^^]([0-9a-zA-Z]{11,16})[ωω|ÊÊ|ΨΨ|ΘΘ|ππ|ㄍㄍ|ΦΦ|ÑÑ|ŠŠ|▽▽|ÄÄ|ΔΔ|￠￠|ηη|Э|Ю|Я|д|ё|ζ|ξ|ǐ|爱|哈|喽|嗨|嗯|好|么|哒|吗|我|︽︽|∏∏|※※|➝➝|ǚǚ|бб|жж|ˇˇ|êê|йй|¥¥|^^]'
const codeInfo = 'ŠFUe1Jgd2VY3Zb9Š'

describe('official command patterns and injected carrier API', () => {
  it('matches the full official RegExp fragment, retaining actual single decorations', () => {
    expect(matchDouyinShareCommands('复制打开抖音 ŠŠFUe1Jgd2VY3Zb9ŠŠ', ['[invalid', officialRule, officialRule])).toEqual([codeInfo])
    expect(matchDouyinShareCommands('ǚǚfejhi0svxYb9➝➝', [officialRule])).toEqual(['ǚfejhi0svxYb9➝'])
  })

  it('uses supplied settings and skips only successful carriers without a valid schema', async () => {
    const requests: unknown[] = []
    const result = await resolveDouyinShareInput('复制打开抖音 ŠŠFUe1Jgd2VY3Zb9ŠŠ', {
      shareSettings: async () => ({ success: true, data: { status_code: 0, command_patterns: [officialRule] } }),
      shareCarrierParse: async (params) => {
        requests.push(params)
        if (params.carrier_type === 3) return { success: true, data: { status_code: 0, data: { share_user_info: {} } } }
        if (params.carrier_type === 4) return { success: true, data: { status_code: 0, data: { schema: '' } } }
        return {
          success: true,
          data: { status_code: 0, data: { schema: `aweme://article/detail?item_id=${workId}`, share_scene: 'long_article' } }
        }
      }
    })
    expect(result).toEqual({ id: workId, source: 'official_command', share_scene: 'long_article' })
    expect(requests).toEqual([
      { code_info: codeInfo, carrier_type: 3, source_from: '' },
      { code_info: codeInfo, carrier_type: 4, source_from: '' },
      { code_info: codeInfo, carrier_type: 5, source_from: '' }
    ])
  })

  it.each([3, 4, 5, 6] as const)('supports carrier %s with cached rules and raw app responses', async (carrier) => {
    const attempted: number[] = []
    const result = await resolveDouyinShareInput('ŠŠFUe1Jgd2VY3Zb9ŠŠ', {
      commandPatterns: [officialRule],
      shareCarrierParse: async ({ carrier_type }) => {
        attempted.push(carrier_type)
        return {
          status_code: 0,
          data: carrier_type === carrier ? { schema: `aweme://aweme/detail?aweme_id=${workId}` } : { share_user_info: { avatar: {} } }
        }
      }
    })
    expect(result).toEqual({ id: workId, source: 'official_command' })
    expect(attempted[attempted.length - 1]).toBe(carrier)
  })

  it.each([
    { status_code: 100002, data: { schema: `aweme://article/detail?item_id=${workId}` } },
    { status_code: 403 },
    { status_code: 429 },
    { success: false, data: { status_code: 0, data: { schema: `aweme://article/detail?item_id=${workId}` } } },
    { success: false, error: { code: 'HTTP_ERROR', status: 403 } },
    { success: false, error: { code: 'HTTP_ERROR', status: 429 } },
    { success: false, error: { code: 'EMPTY_RESPONSE' } },
    null,
    { data: {} }
  ])('stops all carriers and commands immediately after a failed response: %j', async (failed) => {
    const attempted: number[] = []
    const result = await resolveDouyinShareInput('ŠŠFUe1Jgd2VY3Zb9ŠŠ ǚǚfejhi0svxYb9➝➝', {
      commandPatterns: [officialRule],
      shareCarrierParse: async ({ carrier_type }) => {
        attempted.push(carrier_type)
        return attempted.length === 1 ? failed : { status_code: 0, data: { schema: `aweme://article/detail?item_id=${workId}` } }
      }
    })
    expect(result).toBeNull()
    expect(attempted).toEqual([3])
  })

  it('stops on a later risk failure instead of trying the remaining carriers', async () => {
    const attempted: number[] = []
    expect(
      await resolveDouyinShareInput(codeInfo, {
        commandPatterns: [officialRule],
        shareCarrierParse: async ({ carrier_type }) => {
          attempted.push(carrier_type)
          return carrier_type === 3 ? { status_code: 0, data: {} } : { status_code: 100002 }
        }
      })
    ).toBeNull()
    expect(attempted).toEqual([3, 4])
  })

  it('does not guess unrelated schema keys even from a successful response', async () => {
    expect(
      await resolveDouyinShareInput(codeInfo, {
        commandPatterns: [officialRule],
        shareCarrierParse: async () => ({ status_code: 0, data: { schema: `aweme://article/detail?id=${workId}` } })
      })
    ).toBeNull()
  })

  it('does not call carriers after failed settings or look up explicitly empty cached rules', async () => {
    expect(
      await resolveDouyinShareInput(codeInfo, {
        shareSettings: async () => ({ success: false, error: { status: 429 } }),
        shareCarrierParse: async () => {
          throw new Error('failed settings must stop')
        }
      })
    ).toBeNull()
    expect(
      await resolveDouyinShareInput(codeInfo, {
        commandPatterns: [],
        shareSettings: async () => {
          throw new Error('empty cached rules disable settings')
        },
        shareCarrierParse: async () => {
          throw new Error('empty rules disable carriers')
        }
      })
    ).toBeNull()
  })

  it('propagates caller settings and carrier errors unchanged without retrying', async () => {
    const error = new Error('caller rejected transport')
    await expect(
      resolveDouyinShareInput(codeInfo, {
        shareSettings: async () => {
          throw error
        },
        shareCarrierParse: async () => {
          throw new Error('settings failure must stop')
        }
      })
    ).rejects.toBe(error)
    let calls = 0
    await expect(
      resolveDouyinShareInput(codeInfo, {
        commandPatterns: [officialRule],
        shareCarrierParse: async () => {
          calls++
          throw error
        }
      })
    ).rejects.toBe(error)
    expect(calls).toBe(1)
  })
})

// Recovered douyin-parse.mjs contract: YYDS视频口令: Base64 JSON with top-level awemeId.
const yydsText = (json: string): string => `YYDS视频口令：${Buffer.from(json, 'utf8').toString('base64')}`

describe('YYDS Base64 JSON, not another upstream API', () => {
  it('decodes only the recovered awemeId shape entirely offline', async () => {
    const text = yydsText('{"awemeId":"7708975648740093055","title":"中文"}')
    expect(parseDouyinYydsCommand(text)).toBe(workId)
    expect(
      await resolveDouyinShareInput(text, {
        shareSettings: async () => {
          throw new Error('local YYDS must not load settings')
        },
        shareCarrierParse: async () => {
          throw new Error('local YYDS must not exchange a carrier')
        }
      })
    ).toEqual({ id: workId, source: 'yyds' })
  })

  it.each(['{"awemeId":9007199254740993}', '{"awemeId":"9007199254740993"}', '{"awemeId":123}', '{"awemeId":"0009007199254740993"}'])(
    'preserves quoted and integer JSON IDs without rounding: %s',
    (json) => {
      const expected = json.includes('000900') ? '0009007199254740993' : json.includes('123') ? '123' : '9007199254740993'
      expect(parseDouyinYydsCommand(yydsText(json))).toBe(expected)
    }
  )

  it('accepts the Base64URL alphabet and omitted padding used by the old token matcher', () => {
    const token = Buffer.from('{"awemeId":"7708975648740093055","caption":"😀"}', 'utf8').toString('base64url')
    expect(parseDouyinYydsCommand(`yyds视频口令: ${token}`)).toBe(workId)
  })

  it.each([
    'null',
    '[]',
    '{}',
    '{"aweme_id":"7708975648740093055"}',
    '{"data":{"awemeId":"7708975648740093055"}}',
    '{"awemeId":-123}',
    '{"awemeId":1.5}',
    '{"awemeId":"1e19"}',
    '{"awemeId":"123abc"}',
    '{broken'
  ])('returns null rather than guessing YYDS keys or IDs: %s', (json) => {
    expect(parseDouyinYydsCommand(yydsText(json))).toBeNull()
  })

  it('rejects malformed Base64 or non-command payloads, without falling into App exchange', async () => {
    expect(parseDouyinYydsCommand('YYDS视频口令: a')).toBeNull()
    expect(parseDouyinYydsCommand(yydsText('{"awemeId":"123"}') + '@')).toBeNull()
    expect(parseDouyinYydsCommand(Buffer.from('{"awemeId":"123"}').toString('base64'))).toBeNull()
    expect(
      await resolveDouyinShareInput(yydsText('{broken'), {
        commandPatterns: ['.*'],
        shareCarrierParse: async () => {
          throw new Error('invalid YYDS must not use a guessed API')
        }
      })
    ).toBeNull()
  })
})

describe('official HTTPS short links with a caller-owned single-hop transport', () => {
  it('extracts an official work URL from share prose without any network callbacks', async () => {
    expect(await resolveDouyinShareInput(`7. 分享 https://www.douyin.com/note/${workId}/。复制打开抖音`)).toEqual({
      id: workId,
      source: 'url'
    })
  })

  it('follows only validated short-link hops and reads the final work ID locally', async () => {
    const requested: string[] = []
    const result = await resolveDouyinShareInput('分享 https://v.douyin.com/AbC_1/，复制打开抖音', {
      resolveRedirect: async (url) => {
        requested.push(url)
        return requested.length === 1 ? '/next-2/' : `https://www.iesdouyin.com/share/video/${workId}/?share=1`
      },
      shareSettings: async () => {
        throw new Error('valid short link must not load settings')
      },
      shareCarrierParse: async () => {
        throw new Error('valid short link must not exchange commands')
      }
    })
    expect(result).toEqual({ id: workId, source: 'url' })
    expect(requested).toEqual(['https://v.douyin.com/AbC_1/', 'https://v.douyin.com/next-2/'])
  })

  it.each([
    'http://v.douyin.com/abc/',
    'https://v.douyin.com.evil.example/abc/',
    'https://v.douyin.com@evil.example/abc/',
    'https://user:password@v.douyin.com/abc/',
    'https://v.douyin.com:8443/abc/',
    'https://v.douyin.com/abc/video.mp4',
    'https://v.douyin.com/',
    'https://aweme.snssdk.com/aweme/v1/play/'
  ])('never passes an unsafe or media URL to the redirect callback: %s', async (input) => {
    expect(
      await resolveDouyinShareInput(input, {
        resolveRedirect: async () => {
          throw new Error('unsafe input must not reach transport')
        }
      })
    ).toBeNull()
  })

  it.each([
    'http://www.douyin.com/video/7708975648740093055',
    '//evil.example/video/7708975648740093055',
    'https://www.douyin.com.evil.example/video/7708975648740093055',
    'https://www.douyin.com/aweme/v1/play/?aweme_id=7708975648740093055',
    'https://v.douyin.com/media/video.mp4',
    'https://p9.douyinpic.com/cover.jpg',
    'aweme://article/detail?item_id=7708975648740093055'
  ])('rejects an unsafe Location before any next request: %s', async (location) => {
    let calls = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        resolveRedirect: async () => {
          calls++
          if (calls > 1) throw new Error('unsafe Location must not reach another request')
          return location
        }
      })
    ).toBeNull()
    expect(calls).toBe(1)
  })

  it('returns null for absent callbacks, absent Location, cycles and more than six hops', async () => {
    expect(await resolveDouyinShareInput('https://v.douyin.com/abc/')).toBeNull()
    expect(await resolveDouyinShareInput('https://v.douyin.com/abc/', { resolveRedirect: async () => null })).toBeNull()
    let cycles = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        resolveRedirect: async () => {
          cycles++
          return '/abc/'
        }
      })
    ).toBeNull()
    expect(cycles).toBe(1)
    let hops = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        resolveRedirect: async () => {
          hops++
          return `/hop-${hops}/`
        }
      })
    ).toBeNull()
    expect(hops).toBe(6)
  })

  it('propagates caller transport errors unchanged without wrapping or logging them', async () => {
    const error = new Error('transport unavailable')
    await expect(
      resolveDouyinShareInput('https://v.douyin.com/abc/', {
        resolveRedirect: async () => {
          throw error
        }
      })
    ).rejects.toBe(error)
  })
})

describe('short-link budgets, normalization and fail-closed transport', () => {
  it.each([0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'does not call transport for a zero or invalid redirect budget: %s',
    async (maxRedirects) => {
      expect(
        await resolveDouyinShareInput('https://v.douyin.com/abc/', {
          maxRedirects,
          resolveRedirect: async () => {
            throw new Error('invalid budget must not send requests')
          }
        })
      ).toBeNull()
    }
  )

  it('accepts a final work URL at the exact caller-supplied hop limit', async () => {
    let calls = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        maxRedirects: 1,
        resolveRedirect: async () => {
          calls++
          return `https://www.douyin.com/article/${workId}`
        }
      })
    ).toEqual({ id: workId, source: 'url' })
    expect(calls).toBe(1)
  })

  it('stops before exceeding a smaller explicit budget', async () => {
    let calls = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        maxRedirects: 2,
        resolveRedirect: async () => {
          calls++
          return `/hop-${calls}/`
        }
      })
    ).toBeNull()
    expect(calls).toBe(2)
  })

  it('allows an explicit larger budget without changing the six-hop default', async () => {
    let calls = 0
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        maxRedirects: 7,
        resolveRedirect: async () => {
          calls++
          return calls === 7 ? `https://douyin.com/slides/${workId}` : `/hop-${calls}/`
        }
      })
    ).toEqual({ id: workId, source: 'url' })
    expect(calls).toBe(7)
  })

  it('normalizes the request URL and ignores fragments when detecting cycles', async () => {
    const requested: string[] = []
    expect(
      await resolveDouyinShareInput('分享（https://V.DOUYIN.COM/abc/?share=1#first）。', {
        resolveRedirect: async (url) => {
          requested.push(url)
          return '/abc/?share=1#second'
        }
      })
    ).toBeNull()
    expect(requested).toEqual(['https://v.douyin.com/abc/?share=1'])
  })

  it('detects a multi-hop cycle before repeating any request', async () => {
    const requested: string[] = []
    expect(
      await resolveDouyinShareInput('https://v.douyin.com/abc/', {
        resolveRedirect: async (url) => {
          requested.push(url)
          return requested.length === 1 ? '/next/' : '/abc/'
        }
      })
    ).toBeNull()
    expect(requested).toEqual(['https://v.douyin.com/abc/', 'https://v.douyin.com/next/'])
  })

  it.each([
    '',
    '   ',
    'https://user:password@www.douyin.com/video/7708975648740093055',
    'https://www.douyin.com:8443/video/7708975648740093055',
    'https://v.douyin.com/%2Fmedia.mp4/',
    '/media/video.mp4',
    'https://www.douyin.com/cover.jpg',
    'https://v.douyin.com/',
    'https://v.douyin.com/a/b/',
    '7708975648740093055'
  ])('stops on an empty or disallowed Location without carrier fallback: %s', async (location) => {
    let calls = 0
    expect(
      await resolveDouyinShareInput(`https://v.douyin.com/abc/ ${codeInfo}`, {
        commandPatterns: [officialRule],
        resolveRedirect: async () => {
          calls++
          return location
        },
        shareSettings: async () => {
          throw new Error('failed short link must not load settings')
        },
        shareCarrierParse: async () => {
          throw new Error('failed short link must not switch to a carrier')
        }
      })
    ).toBeNull()
    expect(calls).toBe(1)
  })

  it('does not try a second short link or a carrier after a missing Location', async () => {
    const requested: string[] = []
    expect(
      await resolveDouyinShareInput(`https://v.douyin.com/abc/ https://v.douyin.com/next/ ${codeInfo}`, {
        commandPatterns: [officialRule],
        resolveRedirect: async (url) => {
          requested.push(url)
          return null
        },
        shareCarrierParse: async () => {
          throw new Error('failed short link must stop')
        }
      })
    ).toBeNull()
    expect(requested).toEqual(['https://v.douyin.com/abc/'])
  })

  it.each([
    'https://evil.example/path/https://v.douyin.com/abc/',
    'https://evil.example/?next=https://v.douyin.com/abc/',
    'https://v.douyin.com/a/b/',
    'https://v.douyin.com/video.mp4',
    'https://v.douyin.com/%61bc/'
  ])('does not extract a nested URL or relax the short-link path allowlist: %s', async (input) => {
    expect(
      await resolveDouyinShareInput(input, {
        resolveRedirect: async () => {
          throw new Error('invalid path must not send requests')
        }
      })
    ).toBeNull()
  })

  it('does not implicitly fetch or use settings/carriers when no redirect callback exists', async () => {
    const implicitFetch = vi.fn(() => {
      throw new Error('implicit fetch is forbidden')
    })
    vi.stubGlobal('fetch', implicitFetch)
    try {
      expect(
        await resolveDouyinShareInput(`https://v.douyin.com/abc/ ${codeInfo}`, {
          commandPatterns: [officialRule],
          shareSettings: async () => {
            throw new Error('short links must not use settings')
          },
          shareCarrierParse: async () => {
            throw new Error('short links must not use carriers')
          }
        })
      ).toBeNull()
      expect(await resolveDouyinShareInput('unrecognized input')).toBeNull()
      expect(implicitFetch).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('article_content JSON is parsed locally without guessing other fields', () => {
  it('extracts only the confirmed Markdown, abstract and has_more fields without mutation', () => {
    const markdown = '# 中文文章\n\n正文 ![封面](https://p9.douyinpic.com/cover.jpg)'
    const content = JSON.stringify({ markdown, long_article_abstract: '摘要', has_more: true, content: 'not a fallback' })
    const article = Object.freeze({ article_content: content })
    expect(parseDouyinArticleContent(article.article_content)).toEqual({ markdown, long_article_abstract: '摘要', has_more: true })
    expect(article.article_content).toBe(content)
  })

  it('distinguishes missing fields from empty strings and explicit false', () => {
    expect(parseDouyinArticleContent('{}')).toEqual({ markdown: null, long_article_abstract: null, has_more: null })
    expect(parseDouyinArticleContent('{"markdown":"","long_article_abstract":"","has_more":false}')).toEqual({
      markdown: '',
      long_article_abstract: '',
      has_more: false
    })
    expect(parseDouyinArticleContent('{"markdown":null,"long_article_abstract":null,"has_more":null}')).toEqual({
      markdown: null,
      long_article_abstract: null,
      has_more: null
    })
  })

  it('does not read nested Markdown, text, HTML or camelCase aliases', () => {
    expect(
      parseDouyinArticleContent(
        JSON.stringify({
          data: { markdown: 'nested' },
          content: 'fallback',
          text: 'fallback',
          html: '<p>fallback</p>',
          longArticleAbstract: 'fallback',
          hasMore: false
        })
      )
    ).toEqual({ markdown: null, long_article_abstract: null, has_more: null })
  })

  it.each(
    [
      null,
      undefined,
      123,
      {},
      [],
      '',
      '   ',
      '{broken',
      'null',
      '[]',
      '123',
      '"text"',
      '{"markdown":123}',
      '{"markdown":{}}',
      '{"long_article_abstract":[]}',
      '{"has_more":0}',
      '{"has_more":"false"}'
    ].map((content) => [content])
  )('returns null for malformed JSON, non-string input or incorrect known field types: %j', (content) => {
    expect(parseDouyinArticleContent(content)).toBeNull()
  })
})
