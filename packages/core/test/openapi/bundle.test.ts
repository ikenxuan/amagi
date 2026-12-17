import { fileURLToPath } from 'node:url'

import { RESPONSE_SCHEMAS } from 'amagi/server/response-schemas.generated'
import { build } from 'tsdown'
import { expect, it } from 'vitest'

it('发布包只在 OpenAPI 动态分块中携带压缩后的响应 schema', async () => {
  const { bundles } = await build({
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    clean: false,
    write: false,
    dts: false,
    logLevel: 'error'
  })
  const files = bundles.flatMap((bundle) => bundle.chunks)
  const chunks = files.filter((file) => file.type === 'chunk')
  const schemaChunks = chunks.filter((chunk) => chunk.moduleIds.some((id) => id.endsWith('response-schemas.generated.ts')))
  expect(schemaChunks).toHaveLength(1)
  const [openApiChunk] = schemaChunks
  expect(openApiChunk.isDynamicEntry).toBe(true)
  expect(Buffer.byteLength(openApiChunk.code)).toBeLessThan(Buffer.byteLength(JSON.stringify(RESPONSE_SCHEMAS)))
  expect(files.some((file) => file.fileName.endsWith('openapi.json'))).toBe(false)
}, 30_000)
