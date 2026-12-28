/**
 * Web 作品详情 / 普通视频合集的完整移动组合字段补充。
 * 证据：2026-12-07 两轮 fields-only 对照；不是 UA-only、不是原生 App。
 * 不录入响应值或伪造 corpus；新增字段可选，未观测数组元素保留 unknown。
 * 仅补成功模型并保留已生成的更丰富子类型，不承诺完整上游协议。
 */
const TARGET = /^douyin\/(VideoWork|ImageAlbumWork|SlidesWork|TextWork|ParseWork|MixAweme)\/\1_V\d+\.ts$/
const declaration = (name: string) => new RegExp(`^type ${name} = \\{\\n[\\s\\S]*?^\\}`, 'm')

type Fields = Readonly<Record<string, string>>

/** 已观测结构的固定类型表；不是响应 JSON，也不读取在线样本。 */
const TYPES: Readonly<Record<string, Fields>> = {
  WorkMobileAdmireAuth: {
    admire_button: 'number',
    author_can_admire: 'number',
    exit_admire_in_aweme_post: 'number',
    is_admire: 'number',
    is_click_admire_icon_recently: 'number',
    is_fifty_admire_author_stable_fans: 'number',
    is_iron_fans_in_aweme_post: 'number',
    is_show_admire_button: 'number',
    is_show_admire_tab: 'number'
  },
  WorkMobileAiFollowShoot: {
    exclude_reason: 'string',
    extra_info: 'string',
    music_inflow_button_icon: 'string',
    music_inflow_button_text: 'string',
    should_ai_follow: 'boolean',
    sticker_detail_button_icon: 'string',
    sticker_detail_button_text: 'string'
  },
  WorkMobileAuthor: { allow_story_normal_like: 'boolean', story_message: 'number' },
  WorkMobileListen: { listen_diversion: 'WorkMobileListenDiversion', music_cover_listen: 'number' },
  WorkMobileListenDiversion: {
    extra: 'WorkMobileListenExtra[]',
    popup_scene: 'number',
    side_desc: 'string',
    sub_title_type: 'string'
  },
  WorkMobileListenExtra: { key: 'string', val: 'string' },
  WorkMobileCommentWordsRecommend: { zero_comment: 'null' },
  WorkMobileEntertainmentUi: {
    block_card_buttons: 'unknown[]',
    flow_bottom_buttons: 'unknown[]',
    landscape_block_buttons: 'unknown[]',
    guidance_buttons: 'null',
    landscape_preview_buttons: 'null'
  },
  WorkMobileFakeHorizontal: { bottom: 'number', left: 'number', right: 'number', top: 'number' },
  WorkMobileFallCard: { cover_bg_color: 'WorkMobileCoverBackground' },
  WorkMobileCoverBackground: { for_dark: 'string', for_white: 'string' },
  WorkMobileFeedComment: {
    image_challenge: 'WorkMobileImageChallenge',
    is_use_preload_threshold: 'boolean',
    preload_threshold: 'number'
  },
  WorkMobileImageChallenge: { inner_publish_text: 'string' },
  WorkMobileCommentAiTab: { fit_ai_summarize: 'boolean', show_comment_ai_tab: 'boolean' },
  WorkMobileInteractiveInfo: { comment_list: 'null', digg_list: 'null', digg_preload_uid_list: 'null' },
  WorkMobileMetaInfo: { req_time: 'number', sec_uid: 'string', source: 'number' },
  WorkMobileResource: { height: 'number', uri: 'string', url_list: 'string[]', width: 'number' },
  WorkMobileImageCreation: {
    button: 'string',
    dark_icon: 'WorkMobileResource',
    dark_panel_icon: 'WorkMobileResource',
    icon: 'WorkMobileResource',
    log_info: 'string',
    panel_icon: 'WorkMobileResource',
    schema: 'string',
    sub_title: 'string',
    title: 'string',
    type: 'number'
  },
  WorkMobileImagePreview: { data: 'string', meta_key: 'string', type: 'number' },
  WorkMobileImage: {
    index: 'number',
    preview: 'WorkMobileImagePreview',
    interaction_stickers: 'WorkMobileSticker[] | null'
  },
  WorkMobileSticker: {
    attr: 'string',
    clip_scope: 'number',
    image_index: 'number',
    index: 'number',
    sticker_config: 'string',
    tag_interaction: 'WorkMobileStickerTag | null',
    text_interaction: 'null',
    track_info: 'string',
    type: 'number'
  },
  WorkMobileStickerTag: {
    custom_tag: 'WorkMobileStickerCustomTag | null',
    orientation: 'number',
    title: 'string',
    type: 'number'
  },
  WorkMobileStickerCustomTag: { name: 'string' },
  WorkMobileMusic: { matched_song: 'WorkMobileMatchedSong', music_image_beats: 'WorkMobileImageBeats', play_url: 'WorkMobileMusicPlayUrl' },
  WorkMobileMatchedSong: {
    author: 'string',
    cover_medium: 'WorkMobileResource',
    dsp_name: 'string',
    full_clip_id: 'string',
    group_id: 'string',
    h5_url: 'string',
    id: 'string',
    source_id: 'string',
    title: 'string'
  },
  WorkMobileImageBeats: { music_image_beats_url: 'WorkMobileResource' },
  WorkMobileMusicPlayUrl: { data_size: 'number' },
  WorkMobileRelatedMusicAnchor: {
    extra: 'string',
    image_url: 'WorkMobileAnchorImage',
    priority: 'number',
    schema_url: 'string',
    type: 'string'
  },
  WorkMobileAnchorImage: { uri: 'string', url_list: 'string[]' },
  WorkMobileRiskInfo: { url: 'string' },
  WorkMobileSuggestWords: { suggest_words: 'WorkMobileSuggestGroup[]' },
  WorkMobileSuggestGroup: {
    extra_info: 'string',
    hint_text: 'string',
    icon_url: 'string',
    scene: 'string',
    words: 'WorkMobileSuggestWord[]'
  },
  WorkMobileSuggestWord: { info: 'string', word: 'string', word_id: 'string' },
  WorkMobileTextExtra: { sub_type: 'number' },
  WorkMobileTrendsMusic: { cover_medium: 'WorkMobileResource' },
  WorkMobileUnifiedMusicGroup: { major_ug_id: 'string', minor_ug_id: 'string', ug_id: 'string' },
  WorkMobileVisualSearch: { panel_entrance_intent: 'string', panel_entrance_text: 'string', tag_space: 'string' },
  WorkMobileVtagSearch: { default_vtag_data: 'string', default_vtag_enable: 'boolean' }
}

const WORK_FIELDS: Fields = {
  admire_auth: 'WorkMobileAdmireAuth',
  aigc_chat_follow_shoot_property: 'WorkMobileAiFollowShoot',
  caption_template_id: 'number',
  comment_words_recommend: 'WorkMobileCommentWordsRecommend',
  common_bar_info: 'string',
  entertainment_ui_config: 'WorkMobileEntertainmentUi',
  fake_horizontal_info: 'WorkMobileFakeHorizontal',
  feed_comment_panel_ai_tab: 'WorkMobileCommentAiTab',
  feed_component_decision_reasons: 'string',
  friend_interaction: 'number',
  image_ins_creation_info: 'WorkMobileImageCreation',
  interactive_info: 'WorkMobileInteractiveInfo',
  ip_attribution: 'string',
  is_friend_panel: 'number',
  meta_info: 'WorkMobileMetaInfo',
  press_panel_info: 'string',
  related_music_anchor: 'WorkMobileRelatedMusicAnchor',
  suggest_words: 'WorkMobileSuggestWords',
  trends_top_music: 'WorkMobileTrendsMusic',
  unified_music_group: 'WorkMobileUnifiedMusicGroup'
}
const NESTED_FIELDS: Fields = {
  author: 'WorkMobileAuthor',
  aweme_listen_struct: 'WorkMobileListen',
  fall_card_struct: 'WorkMobileFallCard',
  feed_comment_config: 'WorkMobileFeedComment',
  music: 'WorkMobileMusic',
  risk_infos: 'WorkMobileRiskInfo',
  text_extra: 'WorkMobileTextExtra[]',
  visual_search_info: 'WorkMobileVisualSearch',
  vtag_search: 'WorkMobileVtagSearch'
}

/** 保留原字段类型；只补缺失字段和已证实的 null/unknown 空壳。 */
export const supplementDouyinWorkMobileFields = (path: string, source: string): string => {
  if (!TARGET.test(path)) return source
  const workName = path.startsWith('douyin/MixAweme/') ? 'AwemeList' : 'AwemeDetail'
  if (!declaration(workName).test(source)) return source
  let out = source
  const visited = new Set<string>()
  const namedType = (expr: string): string | undefined => expr.match(/^(\w+)(?:\[\])?(?: \| null)?$/)?.[1]
  const emit = (name: string): void => {
    const fields = TYPES[name]
    if (fields === undefined || declaration(name).test(out)) return
    out += `\n// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。\ntype ${name} = {\n${Object.entries(fields)
      .map(([key, expr]) => `  ${key}?: ${expr}`)
      .join('\n')}\n  [property: string]: unknown\n}\n`
    for (const expr of Object.values(fields)) {
      const child = namedType(expr)
      if (child !== undefined) emit(child)
    }
  }
  const patchType = (actual: string, template: string): void => {
    const fields = TYPES[template]
    const pair = `${actual}:${template}`
    if (fields === undefined || visited.has(pair) || !declaration(actual).test(out)) return
    visited.add(pair)
    for (const [key, expr] of Object.entries(fields)) patchField(actual, key, expr)
  }
  const patchField = (name: string, key: string, expr: string, optionalExisting = false): void => {
    const field = new RegExp(`^  ${key}(\\??): ([^\\n]+)$`, 'm')
    const block = out.match(declaration(name))?.[0]
    if (block === undefined) return
    const current = block.match(field)
    const template = namedType(expr)
    if (current === null) {
      if (template !== undefined) emit(template)
      out = out.replace(declaration(name), (value) => value.replace(/\n\}$/, `\n  ${key}?: ${expr}\n}`))
      return
    }
    let actualExpr = current[2]!
    if (['null', 'unknown', 'any', 'unknown[]', 'unknown[] | null', '{ [property: string]: any }'].includes(actualExpr)) {
      if (template !== undefined) emit(template)
      actualExpr =
        actualExpr === 'null' || actualExpr.endsWith(' | null')
          ? expr === 'null' || expr.includes(' | null')
            ? expr
            : `${expr} | null`
          : expr
    }
    const optional = optionalExisting ? '?' : current[1]!
    out = out.replace(declaration(name), (value) => value.replace(field, `  ${key}${optional}: ${actualExpr}`))
    const actual = namedType(actualExpr)
    if (actual !== undefined && template !== undefined) patchType(actual, template)
  }
  out = out.replace(declaration(workName), (block) =>
    block.replace(/^  (pc_need_login|select_anchor_expanded_content|seo_info|galileo_pad_textcrop):/gm, '  $1?:')
  )
  // 两轮仅能证明 null/数组；空数组不推导元素，已有丰富元素声明保留。
  patchField(workName, 'dislike_dimension_list_v2', 'unknown[] | null')
  out = out.replace(declaration(workName), (block) =>
    block.replace(/^(  dislike_dimension_list_v2\??: )([^\n]+)$/m, (line, prefix: string, expr: string) =>
      /\bnull\b/.test(expr) ? line : `${prefix}${expr} | null`
    )
  )
  for (const [key, expr] of Object.entries(WORK_FIELDS)) patchField(workName, key, expr, true)
  for (const [key, expr] of Object.entries(NESTED_FIELDS)) patchField(workName, key, expr)
  patchField(workName, 'interaction_stickers', 'WorkMobileSticker[] | null')
  // 图片可能本来是 null，也可能已有更丰富 Image/Video 模型；旧规则提供资源/逐图视频。
  const imageExpr = out.match(declaration(workName))?.[0].match(/^  images\??: ([^\n]+)$/m)?.[1]
  const imageName = imageExpr === undefined ? undefined : namedType(imageExpr)
  if (imageName !== undefined) patchType(imageName, 'WorkMobileImage')

  const typeAt = (root: string, keys: readonly string[]): string | undefined => {
    let name: string | undefined = root
    for (const key of keys) {
      const expr: string | undefined = out.match(declaration(name))?.[0].match(new RegExp(`^  ${key}\\??: ([^\\n]+)$`, 'm'))?.[1]
      name = expr === undefined ? undefined : namedType(expr)
      if (name === undefined) return undefined
    }
    return name
  }
  const optionalAt = (keys: readonly string[], field: string): void => {
    const name = typeAt(workName, keys)
    if (name !== undefined) out = out.replace(declaration(name), (block) => block.replace(new RegExp(`^  ${field}:`, 'm'), `  ${field}?:`))
  }
  optionalAt(['status'], 'not_allow_soft_del_reason')
  optionalAt(['video'], 'gaussian_cover')
  optionalAt(['video'], 'video_model')
  optionalAt(['video_control', 'duet_info'], 'fail_info')
  if (path.startsWith('douyin/MixAweme/')) optionalAt([], 'play_progress')
  return out
}
