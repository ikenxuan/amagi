import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { afterEach, describe, expect, test, vi } from 'vitest'

const execFileAsync = promisify(execFile)
const ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const CLI_PATH = fileURLToPath(new URL('../scripts/cli.mts', import.meta.url))
const CLI_MODULE = '../scripts/cli.mts'
const { default: cli } = (await import(CLI_MODULE)) as {
  default: {
    serve: (
      argv: string[],
      options: { env: Record<string, string | undefined>; stdout: (value: string) => void; exit: (code: number) => void }
    ) => Promise<void>
  }
}

const endpointList = [
  {
    platform: 'bilibili',
    hasCookie: false,
    endpoints: [
      {
        name: 'bvToAv',
        summary: 'BV 号转换得到的 AV 号',
        schema: {
          type: 'object',
          properties: { bvid: { type: 'string', minLength: 1 } },
          required: ['bvid']
        },
        seeds: { bvid: ['BV1xx411c7mD'], mid: [1], uid: [1], host_mid: [1] },
        stored: 0,
        combinations: 1,
        unseeded: [],
        source: 'packages/core/src/platforms/bilibili/endpoints/bvToAv.ts',
        computed: true
      }
    ]
  }
]

const run = async (argv: string[]): Promise<{ output: string; exitCode?: number }> => {
  let output = ''
  let exitCode: number | undefined
  await cli.serve(argv, {
    env: {},
    stdout: (value) => {
      output += value
    },
    exit: (code) => {
      exitCode = code
    }
  })
  return { output, exitCode }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('agent CLI', () => {
  test.each([
    { name: 'direct arguments', prefix: [] },
    { name: 'a leading pnpm separator', prefix: ['--'] }
  ])(
    'runs pending list through the CLI entry point with $name',
    async ({ prefix }) => {
      const sample = {
        pendingId: 'pending-1',
        platform: 'bilibili',
        endpoint: 'videoInfo',
        path: 'bilibili/videoInfo/sample.json',
        params: { bvid: 'BV1xx411c7mD' },
        ok: true,
        verdict: { kind: 'ok', reason: 'stored' },
        diffCount: 0,
        breaking: []
      }
      let requestedUrl: string | undefined
      const server = createServer((request, response) => {
        requestedUrl = request.url
        response.setHeader('content-type', 'application/json')
        response.end(
          JSON.stringify({
            pending: [
              sample,
              { ...sample, pendingId: 'pending-2', platform: 'douyin' },
              { ...sample, pendingId: 'pending-3', endpoint: 'userInfo' }
            ]
          })
        )
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

      try {
        const address = server.address()
        if (address === null || typeof address === 'string') throw new Error('Expected a TCP server address')
        const { stdout } = await execFileAsync(
          process.execPath,
          [
            '--import',
            'tsx',
            CLI_PATH,
            ...prefix,
            'pending',
            'list',
            '--platform',
            'bilibili',
            '--endpoint',
            'videoInfo',
            '--url',
            `http://127.0.0.1:${address.port}`,
            '--json'
          ],
          { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 10000 }
        )

        expect(requestedUrl).toBe('/api/pending?summary=true')
        expect(JSON.parse(stdout)).toEqual({ pending: [sample] })
      } finally {
        await promisify(server.close.bind(server))()
      }
    },
    15000
  )

  test('filters platform-level seeds before recording an endpoint', async () => {
    let recordParams: unknown
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.endsWith('/api/endpoints')) return new Response(JSON.stringify(endpointList))
        if (url.endsWith('/api/record')) {
          recordParams = JSON.parse(String(init?.body)).params
          return new Response(
            JSON.stringify({
              ok: false,
              verdict: { kind: 'compute', reason: 'local result' },
              payload: { aid: 2 },
              http: { status: 0, durationMs: 1, bytes: 9 }
            })
          )
        }
        throw new Error(`unexpected URL ${url}`)
      })
    )

    const result = await run(['record', 'one', 'bilibili', 'bvToAv', '--json'])

    expect(result.exitCode).toBeUndefined()
    expect(recordParams).toEqual({ bvid: 'BV1xx411c7mD' })
    expect(JSON.parse(result.output).outcome.payload).toEqual({ aid: 2 })
  })

  test('uses the server summary view for pending list', async () => {
    let requestedUrl = ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrl = String(input)
        return new Response(
          JSON.stringify({
            pending: [
              {
                pendingId: 'pending-1',
                platform: 'bilibili',
                endpoint: 'videoInfo',
                path: 'bilibili/videoInfo/sample.json',
                params: { bvid: 'BV1xx411c7mD' },
                ok: true,
                verdict: { kind: 'ok', reason: 'stored' },
                diffCount: 0,
                breaking: []
              }
            ]
          })
        )
      })
    )

    const result = await run(['pending', 'list', '--json'])
    const parsed = JSON.parse(result.output)

    expect(requestedUrl).toContain('/api/pending?summary=true')
    expect(parsed.pending).toEqual([expect.objectContaining({ pendingId: 'pending-1', diffCount: 0, breaking: [] })])
    expect(parsed.pending[0]).not.toHaveProperty('outcome')
  })

  const endpoint = {
    ...endpointList[0]!.endpoints[0]!,
    name: 'videoInfo',
    computed: false,
    schema: {
      properties: { bvid: { type: 'string' }, page: { type: 'integer', minimum: 1 } },
      required: ['bvid']
    }
  }
  const platforms = [{ ...endpointList[0]!, endpoints: [endpoint] }]
  const code = { html: '<pre>browser rendering</pre>', source: 'export type VideoInfo = { code: number }', chars: 39, totalChars: 39 }
  const outcome = {
    ok: true,
    pendingId: 'pending-1',
    verdict: { kind: 'accept', reason: 'accepted' },
    payload: { code: 0 },
    rawPayload: { code: 0, data: [] },
    typeSource: code,
    payloadHighlight: code
  }
  const sample = {
    pendingId: 'pending-1',
    platform: 'bilibili',
    endpoint: 'videoInfo',
    path: 'corpus/bilibili/videoInfo/sample.json',
    params: { bvid: 'BV1xx411c7mD' },
    outcome
  }
  const summary = {
    ...sample,
    outcome: undefined,
    ok: true,
    verdict: outcome.verdict,
    diffCount: 0,
    breaking: []
  }
  const entry = {
    paramsHash: 'abcdef012345',
    label: 'public video',
    params: sample.params,
    recordedAt: '2026-09-04T00:00:00Z',
    verdict: 'ok',
    sampleHash: 'abcdef012345',
    shapeKey: 'fixture-shape'
  }
  const collection = {
    path: 'corpus/bilibili/videoInfo.requests.json',
    collection: { version: 1, endpoint: 'bilibili.videoInfo', requests: [entry] },
    effect: 'read',
    issues: []
  }
  const status = {
    platforms: [{ platform: 'bilibili', envName: 'AMAGI_COOKIE_BILIBILI', hasCookie: true, length: 10, source: 'file' }],
    envIsGitIgnored: true,
    envPath: 'packages/web/.env',
    envExists: true
  }
  const stored = { written: sample.path, requestsAppended: false, requestsIssues: [] }
  const generation = {
    written: ['bilibili/VideoInfo/VideoInfo_V0.ts'],
    removed: [],
    storedSamples: [],
    warnings: [],
    summary: [],
    note: ''
  }
  const comparison = {
    platform: 'bilibili',
    endpoint: 'videoInfo',
    left: { sampleHash: 'abcdef012345', code, fields: 1, recursive: [] },
    right: { sampleHash: '123456abcdef', code, fields: 1, recursive: [] },
    diffs: [],
    same: 1,
    counts: {},
    note: ''
  }

  type Step = { path: string; body?: unknown; response: unknown }
  const endpointStep: Step = { path: '/api/endpoints', response: platforms }
  const recordStep: Step = {
    path: '/api/record',
    body: { platform: 'bilibili', endpoint: 'videoInfo', params: sample.params },
    response: outcome
  }
  const storeStep: Step = { path: '/api/store', body: { pendingId: 'pending-1', mode: 'sample-only' }, response: stored }
  const generateStep: Step = {
    path: '/api/generate',
    body: { platform: 'bilibili', endpoint: 'videoInfo', savedOnly: true },
    response: generation
  }
  const requestsStep: Step = {
    path: '/api/requests',
    body: { platform: 'bilibili', endpoint: 'videoInfo', op: 'list' },
    response: collection
  }

  test.each<{ command: string[]; steps: Step[]; expected: unknown }>([
    {
      command: ['endpoints', 'list', '--platform', 'bilibili'],
      steps: [endpointStep],
      expected: { endpoints: [{ platform: 'bilibili', endpoints: [{ name: 'videoInfo' }] }] }
    },
    {
      command: ['endpoints', 'search', '--query', 'VIDEO'],
      steps: [endpointStep],
      expected: { matches: [{ platform: 'bilibili', name: 'videoInfo' }] }
    },
    {
      command: ['endpoints', 'show', 'bilibili', 'videoInfo'],
      steps: [endpointStep],
      expected: { platform: 'bilibili', endpoint }
    },
    {
      command: ['record', 'one', 'bilibili', 'videoInfo', '--direction', 'error', '--shape-choice', 'separate', '--generate'],
      steps: [
        endpointStep,
        recordStep,
        {
          path: '/api/direction',
          body: { pendingId: 'pending-1', direction: 'error', shapeChoice: 'separate' },
          response: { ...outcome, direction: 'error', shapeIndex: 1 }
        },
        storeStep,
        generateStep
      ],
      expected: { outcome: { pendingId: 'pending-1', direction: 'error', shapeIndex: 1 }, stored, generated: generation }
    },
    {
      command: ['record', 'batch', 'bilibili', 'videoInfo', '--direction', 'success', '--save', '--generate'],
      steps: [
        endpointStep,
        {
          path: '/api/record-batch',
          body: { platform: 'bilibili', endpoint: 'videoInfo' },
          response: { outcomes: [outcome], unseeded: [], notes: [] }
        },
        { path: '/api/direction', body: { pendingId: 'pending-1', direction: 'success' }, response: outcome },
        storeStep,
        generateStep
      ],
      expected: { batch: { outcomes: [{ pendingId: 'pending-1' }] }, stored: [stored], storeFailures: [], adjustmentFailures: [] }
    },
    {
      command: ['pending', 'list'],
      steps: [{ path: '/api/pending?summary=true', response: { pending: [summary] } }],
      expected: { pending: [{ pendingId: 'pending-1', diffCount: 0 }] }
    },
    {
      command: ['pending', 'show', 'pending-1'],
      steps: [{ path: '/api/pending?pendingId=pending-1', response: { pending: [sample] } }],
      expected: { pendingId: 'pending-1', outcome: { typeSource: { source: code.source } } }
    },
    {
      command: ['pending', 'update', 'pending-1', '--shape-index', '2'],
      steps: [{ path: '/api/direction', body: { pendingId: 'pending-1', shapeIndex: 2 }, response: { ...outcome, shapeIndex: 2 } }],
      expected: { pendingId: 'pending-1', shapeIndex: 2 }
    },
    {
      command: ['pending', 'store', 'pending-1', '--share', 'public video'],
      steps: [{ ...storeStep, body: { pendingId: 'pending-1', mode: 'sample-and-params', label: 'public video' } }],
      expected: stored
    },
    {
      command: ['pending', 'discard', 'pending-1'],
      steps: [{ path: '/api/discard', body: { pendingId: 'pending-1' }, response: { discarded: true, existed: true } }],
      expected: { discarded: true, existed: true }
    },
    {
      command: ['cookies', 'status'],
      steps: [{ path: '/api/cookies', response: status }],
      expected: status
    },
    {
      command: ['cookies', 'set', 'bilibili', '--value', 'fixture-value'],
      steps: [{ path: '/api/cookies', body: { bilibili: 'fixture-value' }, response: { written: 1, removed: 0, status } }],
      expected: { written: 1, removed: 0, status }
    },
    {
      command: ['cookies', 'clear', 'bilibili'],
      steps: [{ path: '/api/cookies', body: { bilibili: '' }, response: { written: 0, removed: 1, status } }],
      expected: { written: 0, removed: 1, status }
    },
    { command: ['requests', 'list', 'bilibili', 'videoInfo'], steps: [requestsStep], expected: collection },
    { command: ['requests', 'get', 'bilibili', 'videoInfo', entry.paramsHash], steps: [requestsStep], expected: { entry } },
    {
      command: ['requests', 'groups', 'bilibili', 'videoInfo'],
      steps: [requestsStep],
      expected: { sharedShapeGroups: [], uniqueFingerprint: [{ ...entry, displayName: entry.label }], unclassified: [] }
    },
    {
      command: ['requests', 'upsert', 'bilibili', 'videoInfo', '--params', '{}', '--label', 'attempt', '--verdict', 'reject:empty'],
      steps: [
        {
          ...requestsStep,
          body: { platform: 'bilibili', endpoint: 'videoInfo', op: 'upsert', params: {}, label: 'attempt', verdict: 'reject:empty' }
        }
      ],
      expected: collection
    },
    {
      command: ['requests', 'remove', 'bilibili', 'videoInfo', entry.paramsHash],
      steps: [{ ...requestsStep, body: { platform: 'bilibili', endpoint: 'videoInfo', op: 'remove', paramsHash: entry.paramsHash } }],
      expected: collection
    },
    {
      command: ['types', 'generate', 'bilibili', 'videoInfo', '--pending-id', 'pending-1', '--pending-id', 'pending-1'],
      steps: [{ path: '/api/pending?summary=true&pendingId=pending-1', response: { pending: [summary] } }, storeStep, generateStep],
      expected: { generation, stored: [stored], storeFailures: [] }
    },
    {
      command: ['types', 'show', 'bilibili', 'videoInfo'],
      steps: [
        {
          path: '/api/generated?platform=bilibili&endpoint=videoInfo',
          response: { platform: 'bilibili', endpoint: 'videoInfo', files: [{ path: generation.written[0], code }], issues: [] }
        }
      ],
      expected: { files: [{ code: { source: code.source } }], issues: [] }
    },
    {
      command: ['samples', 'inspect', 'pending-1'],
      steps: [{ path: '/api/pending?pendingId=pending-1', response: { pending: [sample] } }],
      expected: { pendingId: 'pending-1', payload: outcome.payload, tree: { path: '$', type: 'object' } }
    },
    {
      command: ['samples', 'compare', 'bilibili', 'videoInfo', comparison.left.sampleHash, comparison.right.sampleHash],
      steps: [
        {
          path: '/api/compare',
          body: { platform: 'bilibili', endpoint: 'videoInfo', left: comparison.left.sampleHash, right: comparison.right.sampleHash },
          response: comparison
        }
      ],
      expected: { left: { code: { source: code.source } }, right: { code: { source: code.source } }, diffs: [] }
    }
  ])('executes $command with the expected HTTP contract', async ({ command, steps, expected }) => {
    const fetchMock = vi.fn()
    for (const step of steps) fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(step.response)))
    vi.stubGlobal('fetch', fetchMock)

    const result = await run([...command, '--json'])

    expect(result.exitCode, result.output).toBeUndefined()
    expect(JSON.parse(result.output)).toMatchObject(expected as Record<string, unknown>)
    expect(result.output).not.toContain('browser rendering')
    expect(result.output).not.toContain('fixture-value')
    expect(fetchMock).toHaveBeenCalledTimes(steps.length)
    for (const [index, step] of steps.entries()) {
      const [input, init] = fetchMock.mock.calls[index]!
      expect(String(input)).toBe(`http://127.0.0.1:7345${step.path}`)
      expect(init.method ?? 'GET').toBe(step.body === undefined ? 'GET' : 'POST')
      if (step.body !== undefined) {
        expect(new Headers(init.headers).get('content-type')).toBe('application/json')
        expect(JSON.parse(init.body)).toEqual(step.body)
      }
    }
  })

  test('merges seeds, saved presets, explicit file parameters, and omissions in order', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'amagi-cli-'))
    const file = join(directory, 'params.json')
    await writeFile(file, JSON.stringify({ bvid: 'explicit' }))
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(platforms)))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...collection,
            collection: { ...collection.collection, requests: [{ ...entry, params: { bvid: 'preset', page: 2 } }] }
          })
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(outcome)))
    vi.stubGlobal('fetch', fetchMock)

    try {
      const result = await run([
        'record',
        'one',
        'bilibili',
        'videoInfo',
        '--request-hash',
        entry.paramsHash,
        '--params-file',
        relative(process.env.INIT_CWD ?? process.cwd(), file),
        '--omit',
        'page',
        '--json'
      ])

      expect(result.exitCode, result.output).toBeUndefined()
      expect(JSON.parse(fetchMock.mock.calls[2]![1].body).params).toEqual({ bvid: 'explicit' })
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  test.each([
    { argv: ['record', 'one', 'bilibili', 'videoInfo', '--save', '--share', 'label'], code: 'CONFLICTING_STORE_MODES' },
    {
      argv: ['record', 'batch', 'bilibili', 'videoInfo', '--shape-index', '1', '--shape-choice', 'separate'],
      code: 'CONFLICTING_SHAPE_OPTIONS'
    },
    { argv: ['pending', 'update', 'pending-1'], code: 'MISSING_PENDING_UPDATE' },
    { argv: ['pending', 'update', 'pending-1', '--shape-index', '1', '--shape-choice', 'merge'], code: 'CONFLICTING_SHAPE_OPTIONS' },
    { argv: ['cookies', 'set', 'bilibili'], code: 'MISSING_VALUE' },
    { argv: ['requests', 'upsert', 'bilibili', 'videoInfo', '--label', 'label', '--verdict', 'ok'], code: 'MISSING_PARAMS' },
    { argv: ['samples', 'inspect', 'pending-1', '--payload', '{}'], code: 'INVALID_INSPECT_INPUT' }
  ])('rejects invalid input with $code before sending HTTP requests', async ({ argv, code }) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const result = await run([...argv, '--json'])

    expect(result.exitCode).toBe(1)
    expect(JSON.parse(result.output).code).toBe(code)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('uses global connection options and sends the console token in a header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(status)))
    vi.stubGlobal('fetch', fetchMock)

    const result = await run(['--url', 'https://127.0.0.1:7357', '--token', 'fixture-token', 'cookies', 'status', '--json'])

    expect(result.exitCode, result.output).toBeUndefined()
    const [input, init] = fetchMock.mock.calls[0]!
    expect(String(input)).toBe('https://127.0.0.1:7357/api/cookies')
    expect([...new Headers(init.headers).values()]).toContain('fixture-token')
    expect(result.output).not.toContain('fixture-token')
  })

  test('reports HTTP failures as structured errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('pending sample missing', { status: 404 })))

    const result = await run(['pending', 'show', 'missing', '--json'])

    expect(result.exitCode).toBe(1)
    expect(JSON.parse(result.output)).toMatchObject({ code: 'CONSOLE_HTTP_404', message: 'pending sample missing' })
  })

  test('keeps processing a batch after a direction update fails and leaves that sample unsaved', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(platforms)))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ unseeded: [], notes: [], outcomes: [outcome, { ...outcome, pendingId: 'pending-2' }] }))
      )
      .mockResolvedValueOnce(new Response('update failed', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...outcome, pendingId: 'pending-2' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(stored)))
    vi.stubGlobal('fetch', fetchMock)

    const result = await run(['record', 'batch', 'bilibili', 'videoInfo', '--direction', 'success', '--save', '--json'])

    expect(result.exitCode, result.output).toBeUndefined()
    expect(JSON.parse(result.output)).toMatchObject({
      adjustmentFailures: [{ pendingId: 'pending-1', message: 'update failed' }],
      storeFailures: [],
      stored: [stored]
    })
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(JSON.parse(fetchMock.mock.calls[4]![1].body).pendingId).toBe('pending-2')
  })
})
