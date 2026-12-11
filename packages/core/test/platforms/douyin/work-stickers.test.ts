import { extractDouyinTextStickers } from 'amagi/platforms/douyin/work-stickers'
import { describe, expect, it } from 'vitest'

// Reduced from the verified JSON fields; no media URLs, cookies or OCR fixtures.
const verifiedWork = {
  aweme_id: '7715663111840524175',
  interaction_stickers: null,
  images: [
    {
      interaction_stickers: [{ tag_interaction: { title: '当你学会了剪映' }, track_info: '[{"x":0.3279,"y":0.5}]' }]
    },
    {
      interaction_stickers: [
        { tag_interaction: { title: '当你学会了搭配特效滤镜' }, track_info: '[{"x":0.3114,"y":0.4839}]' },
        { tag_interaction: { title: '你就会得到' }, track_info: '[{"x":0.4799,"y":0.61}]' },
        { tag_interaction: { custom_tag: { name: '最后有教程' } }, track_info: '[{"x":0.4108,"y":0.5415}]' }
      ]
    },
    {},
    {},
    {},
    {}
  ]
}

describe('extractDouyinTextStickers', () => {
  it('extracts the four verified image-level texts when work-level stickers are null, retaining JSON order and provenance', () => {
    const stickers = extractDouyinTextStickers({ status_code: 0, aweme_detail: verifiedWork })
    expect(
      stickers.map(({ text, source, image_index, sticker_index, original_order, x, y }) => ({
        text,
        source,
        image_index,
        sticker_index,
        original_order,
        x,
        y
      }))
    ).toEqual([
      { text: '当你学会了剪映', source: 'image', image_index: 0, sticker_index: 0, original_order: 0, x: 0.3279, y: 0.5 },
      { text: '当你学会了搭配特效滤镜', source: 'image', image_index: 1, sticker_index: 0, original_order: 1, x: 0.3114, y: 0.4839 },
      { text: '你就会得到', source: 'image', image_index: 1, sticker_index: 1, original_order: 2, x: 0.4799, y: 0.61 },
      { text: '最后有教程', source: 'image', image_index: 1, sticker_index: 2, original_order: 3, x: 0.4108, y: 0.5415 }
    ])
    expect(stickers[0].track_info).toBe('[{"x":0.3279,"y":0.5}]')
    expect(stickers[3].text_source).toBe('tag_interaction.custom_tag.name')
  })

  it('uses first-track positions for optional reading order without losing source indexes or mutating the work', () => {
    const before = JSON.stringify(verifiedWork)
    const stickers = extractDouyinTextStickers(verifiedWork, { order: 'reading' })
    expect(stickers.map(({ text }) => text)).toEqual(['当你学会了剪映', '当你学会了搭配特效滤镜', '最后有教程', '你就会得到'])
    expect(stickers.map(({ original_order }) => original_order)).toEqual([0, 1, 3, 2])
    expect(stickers.map(({ sticker_index }) => sticker_index)).toEqual([0, 0, 2, 1])
    expect(JSON.stringify(verifiedWork)).toBe(before)
  })

  it('retains both work and image sources, repeated text, and unassigned work stickers without inventing an image index', () => {
    const repeated = { tag_interaction: { title: '重复贴字' }, track_info: '[{"x":0,"y":0.5}]', image_index: 1 }
    const stickers = extractDouyinTextStickers({
      interaction_stickers: [repeated, { tag_interaction: { title: '未关联图片' }, track_info: 'bad-json' }],
      images: [{}, { interaction_stickers: [repeated] }]
    })
    expect(
      stickers.map(({ text, source, image_index, sticker_index, original_order, x, y }) => ({
        text,
        source,
        image_index,
        sticker_index,
        original_order,
        x,
        y
      }))
    ).toEqual([
      { text: '重复贴字', source: 'work', image_index: 1, sticker_index: 0, original_order: 0, x: 0, y: 0.5 },
      { text: '未关联图片', source: 'work', image_index: null, sticker_index: 1, original_order: 1, x: null, y: null },
      { text: '重复贴字', source: 'image', image_index: 1, sticker_index: 0, original_order: 2, x: 0, y: 0.5 }
    ])
    expect(stickers[1].track_info).toBe('bad-json')
  })

  it('ignores non-text entries, prefers a nonblank title, falls back to custom name and reads only the first track', () => {
    const stickers = extractDouyinTextStickers({
      interaction_stickers: [
        null,
        { tag_interaction: { title: 123, custom_tag: { name: '   ' } } },
        {
          tag_interaction: { title: '  标题  ', custom_tag: { name: '备用名' } },
          track_info: '[{"global_x":0,"global_y":0.25},{"x":1,"y":1}]'
        },
        { tag_interaction: { title: ' \n ', custom_tag: { name: '  自定义名  ' } }, track_info: '{"x":0.1,"y":0.2}' }
      ]
    })
    expect(
      stickers.map(({ text, text_source, sticker_index, original_order, x, y }) => ({
        text,
        text_source,
        sticker_index,
        original_order,
        x,
        y
      }))
    ).toEqual([
      { text: '标题', text_source: 'tag_interaction.title', sticker_index: 2, original_order: 2, x: 0, y: 0.25 },
      { text: '自定义名', text_source: 'tag_interaction.custom_tag.name', sticker_index: 3, original_order: 3, x: 0.1, y: 0.2 }
    ])
  })

  it.each([null, undefined, 'text', [], { aweme_detail: null }, { images: {} }, { interaction_stickers: 'bad' }])(
    'returns no invented text for absent or malformed detail: %j',
    (input) => {
      expect(extractDouyinTextStickers(input)).toEqual([])
    }
  )

  it('sorts known y/x within image groups, leaves missing coordinates last, and keeps exact ties stable', () => {
    const work = {
      interaction_stickers: [
        { image_index: 1, tag_interaction: { title: '图二' }, track_info: '[]' },
        { image_index: 0, tag_interaction: { title: '未知位置' }, track_info: 'broken' },
        { image_index: 0, tag_interaction: { title: '右' }, track_info: '[{"x":0.8,"y":0.4}]' },
        { image_index: 0, tag_interaction: { title: '左' }, track_info: '[{"x":0,"y":0.4}]' },
        { image_index: 0, tag_interaction: { title: '同位置' }, track_info: '[{"x":0,"y":0.4}]' },
        { image_index: -1, tag_interaction: { title: '未分图' }, track_info: '[{"x":0,"y":0}]' }
      ]
    }
    const stickers = extractDouyinTextStickers(work, { order: 'reading' })
    expect(stickers.map(({ text }) => text)).toEqual(['左', '同位置', '右', '未知位置', '图二', '未分图'])
    expect(stickers.map(({ original_order }) => original_order)).toEqual([3, 4, 2, 1, 0, 5])
  })

  it('treats non-finite or nonnumeric coordinates as unknown instead of guessing positions', () => {
    const stickers = extractDouyinTextStickers({
      interaction_stickers: [
        { tag_interaction: { title: '轨迹异常' }, track_info: [{ x: Infinity, y: '0.5' }] },
        { tag_interaction: { title: '无轨迹' } }
      ]
    })
    expect(stickers.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: null, y: null },
      { x: null, y: null }
    ])
    expect(stickers[1].track_info).toBeUndefined()
  })
})
