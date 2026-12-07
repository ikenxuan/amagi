import type { Comments_V0 } from './Comments_V0'
import type { Comments_V1 } from './Comments_V1'

export type CommentsSuccess = Comments_V0 | Comments_V1
export type CommentsError = never
export type Comments = CommentsSuccess | CommentsError
