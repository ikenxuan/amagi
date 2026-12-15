import type { TextWork_V0 } from './TextWork_V0'
import type { TextWork_V1 } from './TextWork_V1'

export type TextWorkSuccess = TextWork_V0 | TextWork_V1
export type TextWorkError = never
export type TextWork = TextWorkSuccess | TextWorkError
