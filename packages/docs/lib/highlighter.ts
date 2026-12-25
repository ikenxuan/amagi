import { createHighlights } from 'fumadocs-core/highlight/highlights'

/**
 * 全站共享的 Highlights 实例。
 *
 * v17 默认用 Highlights 替代 Shiki，并沿用 GitHub Light / GitHub Dark 与
 * `--shiki-*` CSS 变量。OpenAPI、AutoTypeTable、首页示例都复用这一份配置，
 * 避免各处高亮主题漂移；需要 Twoslash 的构建管线再用 `override()` 追加 transformer。
 */
export const highlighter = createHighlights()
