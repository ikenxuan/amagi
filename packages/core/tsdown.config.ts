import { brotliCompressSync, constants } from 'node:zlib'

import { defineConfig } from 'tsdown'

import packageJson from './package.json' with { type: 'json' }
import { RESPONSE_SCHEMAS } from './src/server/response-schemas.generated.ts'

export default defineConfig({
  target: 'node18',
  shims: true,
  entry: {
    'default/index': 'src/index.ts',
    'exports/*': 'src/exports/*.ts'
  },
  // 只在打包时压缩，保留可读、可逐字节校验的生成源码。数据随 OpenAPI 分块发布。
  plugins: [
    {
      name: 'compress-response-schemas',
      load: {
        filter: { id: /[/\\]server[/\\]response-schemas\.generated\.ts$/ },
        handler() {
          const compressed = brotliCompressSync(JSON.stringify(RESPONSE_SCHEMAS), {
            params: { [constants.BROTLI_PARAM_QUALITY]: 10 }
          }).toString('base64')
          return [
            "import { brotliDecompressSync } from 'node:zlib'",
            `const compressed = Buffer.from('${compressed}', 'base64')`,
            "export const RESPONSE_SCHEMAS = JSON.parse(brotliDecompressSync(compressed).toString('utf8'))"
          ].join('\n')
        }
      }
    }
  ],
  format: {
    esm: {}
  },
  dts: {
    sourcemap: false,
    compilerOptions: {
      declarationMap: false
    }
  },
  outExtensions: () => {
    return {
      js: '.mjs',
      dts: '.d.ts'
    }
  },
  define: {
    __VERSION__: JSON.stringify(packageJson.version)
  }
})
