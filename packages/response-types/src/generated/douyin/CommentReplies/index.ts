import type { CommentReplies_V0 } from './CommentReplies_V0'
import type { CommentReplies_V1 } from './CommentReplies_V1'

export type CommentRepliesSuccess = CommentReplies_V0 | CommentReplies_V1
export type CommentRepliesError = never
export type CommentReplies = CommentRepliesSuccess | CommentRepliesError
