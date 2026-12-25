import { createOpenAPI } from 'fumadocs-openapi/server'

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * 生成文档站使用的 OpenAPI 视图。
 *
 * `startServer` 的独立选项版可以通过 `token` 开启鉴权，但默认的门面服务没有
 * token。核心规范为了描述这项可选能力保留了 bearerAuth/401；Fumadocs 会忽略
 * OpenAPI 的空 security requirement，因而把可选鉴权显示成必填的 Authorization。
 * 文档站展示的是默认服务，所以在这里移除该运行时可选项，并把 200 信封拆成
 * Fumadocs 原生支持的成功/失败 `oneOf`。
 */
export const prepareDocsOpenApiSpec = (input: JsonObject): JsonObject => {
  const spec = JSON.parse(JSON.stringify(input)) as JsonObject
  delete spec.security

  const components = isObject(spec.components) ? spec.components : undefined
  if (components) delete components.securitySchemes

  const paths = isObject(spec.paths) ? spec.paths : undefined
  if (!paths) return spec

  for (const pathItem of Object.values(paths)) {
    if (!isObject(pathItem)) continue
    for (const operation of Object.values(pathItem)) {
      if (!isObject(operation) || !isObject(operation.responses)) continue
      delete operation.responses['401']

      const response = operation.responses['200']
      if (!isObject(response) || !isObject(response.content)) continue
      const media = response.content['application/json']
      if (!isObject(media) || !isObject(media.schema)) continue
      const schema = media.schema
      if (!isObject(schema.properties) || schema.oneOf !== undefined) continue

      const properties = schema.properties
      if (!isObject(properties.data) || !isObject(properties.error)) continue
      const required = Array.isArray(schema.required) ? schema.required.filter((key): key is string => typeof key === 'string') : []
      const commonRequired = required.filter((key) => key !== 'data' && key !== 'error' && key !== 'success')
      const commonProperties = Object.fromEntries(
        Object.entries(properties).filter(([key]) => key !== 'data' && key !== 'error' && key !== 'success')
      )
      const successProperties = {
        ...commonProperties,
        success: { const: true, description: '判别键：成功响应' },
        data: properties.data
      }
      const failureProperties = {
        ...commonProperties,
        success: { const: false, description: '判别键：失败响应' },
        error: properties.error
      }

      media.schema = {
        oneOf: [
          {
            title: '成功',
            description: '成功响应：读取 `data`。',
            type: 'object',
            required: [...commonRequired, 'success', 'data'],
            properties: successProperties
          },
          {
            title: '失败',
            description: '失败响应：读取 `error`。业务失败仍返回 HTTP 200。',
            type: 'object',
            required: [...commonRequired, 'success', 'error'],
            properties: failureProperties
          }
        ]
      }
    }
  }

  return spec
}

/**
 * OpenAPI 规范的唯一入口（server-only —— 用了 node:fs，被任何客户端组件 import 都会炸）。
 *
 * 规范本身是 `packages/core` 的产物（`scripts/gen-openapi.mts` 从四个端点注册表派生），
 * 这里只负责读取并转换它。文档站不再手写第二份路由表。
 *
 * 两个刻意的选择：
 * - **record 形式的 `input`**：数组形式下 schema id 就是那个相对路径字符串，会被原样
 *   烧进 59 个生成的 MDX（`document="../core/openapi.json"`），且按 `process.cwd()`
 *   解析。record 给它一个稳定短 id `amagi`，与工作目录无关。
 * - **不设 `proxyUrl`**：playground 直连用户自己的 `127.0.0.1:4567`。上游明文警告代理会
 *   转发收到的全部 header 与 body（含 HttpOnly `Cookie` 与 `Authorization`）——
 *   amagi 服务端持有运营者的四平台 cookie，`auth.ts` 的 token 也在 `Authorization` 里，
 *   挂公共代理等于把这两样往外送。
 *
 * 规范用 `import()` 直接当模块读，不走 `node:fs`：Turbopack 下
 * `fileURLToPath(new URL(..., import.meta.url))` 拿到的 URL 与 `node:url` 不同实例，
 * 预渲染时会抛 `ERR_INVALID_ARG_TYPE`；JSON 模块由打包器解析，构建期与运行期都稳。
 */
export const openapi = createOpenAPI({
  input: {
    amagi: async () => prepareDocsOpenApiSpec((await import('../../core/openapi.json')).default as unknown as Record<string, unknown>)
  }
})
