export type DouyinStickerSource = 'work' | 'image'
export type DouyinStickerTextSource = 'tag_interaction.title' | 'tag_interaction.custom_tag.name'

/** Structured text from response JSON only; no media download, OCR or rendering. */
export interface DouyinTextSticker {
  text: string
  text_source: DouyinStickerTextSource
  source: DouyinStickerSource
  /** Zero-based containing image; null for an unassigned work-level sticker. */
  image_index: number | null
  /** Index in its source interaction_stickers array, including skipped non-text entries. */
  sticker_index: number
  /** Stable traversal order before any reading-order sort. */
  original_order: number
  /** Original JSON value, retained even when malformed or absent. */
  track_info: unknown
  /** First track's finite coordinates; unknown positions remain null. */
  x: number | null
  y: number | null
}

export interface DouyinTextStickerOptions {
  /** Default source order; reading uses image index, then first-track y/x only. */
  order?: 'source' | 'reading'
}

type JsonObject = Record<string, unknown>
const objectOf = (value: unknown): JsonObject | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : undefined
const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const coordinateOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const imageIndexOf = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null)

const positionOf = (trackInfo: unknown): { x: number | null; y: number | null } => {
  let parsed = trackInfo
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      parsed = undefined
    }
  }
  const first = objectOf(Array.isArray(parsed) ? parsed[0] : parsed)
  return {
    x: coordinateOf(first?.x) ?? coordinateOf(first?.global_x),
    y: coordinateOf(first?.y) ?? coordinateOf(first?.global_y)
  }
}

/**
 * Accepts an aweme object or an aweme_detail response envelope.
 * Reads both work-level and images[i].interaction_stickers. Never deduplicates text:
 * identical text can legitimately occur twice and each JSON source is preserved.
 */
export const extractDouyinTextStickers = (input: unknown, options: DouyinTextStickerOptions = {}): DouyinTextSticker[] => {
  const envelope = objectOf(input)
  const work = envelope && 'aweme_detail' in envelope ? objectOf(envelope.aweme_detail) : envelope
  if (!work) return []
  const result: DouyinTextSticker[] = []
  let originalOrder = 0
  const collect = (value: unknown, source: DouyinStickerSource, imageIndex: number | null): void => {
    if (!Array.isArray(value)) return
    value.forEach((entry, sticker_index) => {
      const original_order = originalOrder++
      const sticker = objectOf(entry)
      const tag = objectOf(sticker?.tag_interaction)
      const title = textOf(tag?.title)
      const name = textOf(objectOf(tag?.custom_tag)?.name)
      if (!title && !name) return
      result.push({
        text: title || name,
        text_source: title ? 'tag_interaction.title' : 'tag_interaction.custom_tag.name',
        source,
        image_index: source === 'image' ? imageIndex : imageIndexOf(sticker?.image_index),
        sticker_index,
        original_order,
        track_info: sticker?.track_info,
        ...positionOf(sticker?.track_info)
      })
    })
  }
  collect(work.interaction_stickers, 'work', null)
  if (Array.isArray(work.images)) {
    work.images.forEach((image, index) => collect(objectOf(image)?.interaction_stickers, 'image', index))
  }
  if (options.order === 'reading') {
    const compareKnown = (a: number | null, b: number | null): number => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b)
    result.sort(
      (a, b) =>
        compareKnown(a.image_index, b.image_index) ||
        compareKnown(a.y, b.y) ||
        compareKnown(a.x, b.x) ||
        a.original_order - b.original_order
    )
  }
  return result
}
