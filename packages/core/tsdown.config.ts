import { defineConfig } from 'tsdown'

import packageJson from './package.json' with { type: 'json' }

export default defineConfig({
  target: 'node18',
  shims: true,
  entry: {
    'default/index': 'src/index.ts',
    'exports/*': 'src/exports/*.ts'
  },
  format: {
    esm: {}
  },
  dts: {
    sourcemap: false,
    compilerOptions: {
      declarationMap: false
    }
  },
  outExtensions() {
    return {
      js: '.mjs',
      dts: '.d.ts'
    }
  },
  define: {
    __VERSION__: JSON.stringify(packageJson.version)
  }
})
