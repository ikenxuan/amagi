// 自动生成，手改无意义 —— 由 packages/typegen 从 corpus 样本派生，重新生成会覆盖。
// 要改类型请改样本（corpus）或改生成器，然后重新跑生成。
//
// 文件名里的 `_V<n>` 是**同一判别式取值下的形状序号，不是 API 版本号**：
// 只有当同一判别式取值下仍然存在无法合并的形状差异时才 +1。
//
// 证据：1 份响应（amagi 7.0.0-beta.9）。参数与说明在 corpus/douyin/mixAweme.requests.json 里
//   mix_id  变体0

export type MixAweme_V0 = {
  aweme_list: AwemeList[]
  cursor: number
  has_more: number
  item_id_to_episode: string
  log_pb: LogPb
  status_code: number
  [property: string]: any
}

type AwemeList = {
  activity_video_type: number
  ai_follow_images: null
  anchors: null
  authentication_token: string
  author: Author
  author_mask_tag: number
  author_user_id: number
  aweme_control: AwemeControl
  aweme_id: string
  aweme_listen_struct: AwemeListenStruct
  aweme_type: number
  aweme_type_tags: string
  boost_status: number
  can_be_oc_cover: boolean
  can_cache_to_local: boolean
  caption: string
  cf_assets_type: number
  cf_recheck_ts: number
  cha_list: ChaList[]
  challenge_position: null
  chapter_bar_color: null
  chapter_list: null
  collect_stat: number
  collection_corner_mark: number
  comment_gid: string
  comment_list: null
  comment_permission_info: CommentPermissionInfo
  commerce_config_data: null
  common_left_top_labels: null
  component_control: ComponentControl
  component_info_v2: string
  cover_labels: unknown
  create_scale_type: null
  /** 作品发布时间，Unix 时间戳（秒）；不是作者或评论时间。 */
  create_time: number
  danmaku_control: DanmakuControl
  desc: string
  disable_relation_bar: number
  dislike_dimension_list: null
  dislike_dimension_list_v2: unknown[] | null
  distribute_circle: DistributeCircle
  diversion_bar_info: unknown[]
  douplus_user_type: number
  douyin_p_c_video_extra?: string
  douyin_pc_video_extra_seo: string
  duet_aggregate_in_music_tab: boolean
  duration: number
  eco_system_survey_info?: EcoSystemSurveyInfo
  ecom_comment_atmosphere_type: number
  effect_inflow_effects: null
  enable_comment_sticker_rec: boolean
  enable_decorated_emoji: boolean
  encrypt_interest_point_list: null
  encrypt_key_phrase_list: null
  ent_log_extra: EntLogExtra
  entertainment_product_info: EntertainmentProductInfo
  entertainment_recommend_info: string
  entertainment_video_paid_way: EntertainmentVideoPaidWay
  entertainment_video_type: number
  f_s_grouth_property: FSGrouthProperty
  fall_card_struct: FallCardStruct
  feed_comment_config: FeedCommentConfig
  flash_mob_trends: number
  follow_shoot_clip_info?: FollowShootClipInfo
  follow_shoot_property: FollowShootProperty
  follow_shot_assets: null
  friend_recommend_info: FriendRecommendInfo
  galileo_pad_textcrop?: GalileoPadTextcrop
  game_tag_info: GameTagInfo
  geofencing: unknown[]
  geofencing_regions: null
  group_id: string
  guide_scene_info: { [property: string]: any }
  hybrid_label: unknown
  image_album_music_info: ImageAlbumMusicInfo
  image_comment: ImageComment
  image_crop_ctrl: number
  image_follow_shot_assets: null
  image_infos: null
  image_list: null
  images: WorkImage[] | null
  img_bitrate: null
  impression_data: ImpressionData
  incentive_item_type: number
  interaction_stickers: WorkInteractionSticker[] | null
  interest_points: null
  is_24_story: number
  is_25_story: number
  is_ads: boolean
  is_aigc_media: boolean
  is_collects_selected: number
  is_duet_sing: boolean
  is_from_ad_auth: boolean
  is_image_beat: boolean
  is_life_item: boolean
  is_moment_history: number
  is_moment_story: number
  is_new_text_mode: number
  is_share_post: boolean
  is_story: number
  is_top: number
  is_use_music: boolean
  item_aigc_follow_shot: number
  item_title: string
  item_warn_notification: ItemWarnNotification
  jump_tab_info_list: null
  label_top_text: unknown
  libfinsert_task_id: string
  long_video: null
  luna_video_candidate_status?: string
  mark_largely_following: boolean
  media_type: number
  mix_info: MixInfo
  music: Music
  mv_info: null
  nearby_hot_comment: null
  nickname_position: null
  origin_comment_ids: null
  origin_duet_resource_uri: string
  origin_text_extra: unknown[]
  original: number
  original_images: null
  pack_usage_scene_by_req_path: string
  packed_clips: null
  pc_need_login?: boolean
  personal_page_botton_diagnose_style: number
  photo_search_entrance: PhotoSearchEntrance
  play_progress?: PlayProgress
  position: null
  prevent_download: boolean
  preview_title: string
  preview_video_status: number
  product_genre_info: ProductGenreInfo
  promotions: unknown[]
  publish_plus_alienation: PublishPlusAlienation
  rate: number
  ref_tts_id_list: null
  ref_voice_modify_id_list: null
  /** 作品原始国家/地区代码；不是客户端请求 region，不转换为地区名称。 */
  region: string
  relation_labels: null
  reply_smart_emojis: null
  risk_infos: RiskInfos
  sec_item_id: string
  select_anchor_expanded_content?: number
  seo_info?: { [property: string]: any }
  series_basic_info: { [property: string]: any }
  series_paid_info: SeriesPaidInfo
  share_info: ShareInfo3
  share_rec_extra: string
  share_url: string
  shoot_way: string
  should_open_ad_report: boolean
  show_follow_button: { [property: string]: any }
  slides_music_beats: null
  social_tag_list: null
  standard_bar_info_list: null
  star_atlas_info?: StarAtlasInfo
  statistics: Statistics
  status: Status2
  suggest_words?: SuggestWords
  text_extra: TextExtra[]
  trends_event_track: string
  trends_infos: null
  tts_id_list: null
  uniqid_position: null
  user_digged: number
  user_recommend_status: number
  video: Video
  video_control: VideoControl
  video_game_data_channel_config: { [property: string]: any }
  video_labels: unknown
  video_share_edit_status: number
  video_tag: VideoTag[]
  video_text: unknown[]
  visual_search_info: VisualSearchInfo
  voice_modify_id_list: null
  xigua_base_info: XiguaBaseInfo
  yumme_recreason: null
  [property: string]: any
  /** 作品 IP 属地原始文本；不是作者属地，地区转换由插件处理。 */
  ip_attribution?: string
  /** 作品发布地原始代码；可为国内行政代码或 GeoNames ID，不是中文城市名。 */
  city?: string
  admire_auth?: WorkMobileAdmireAuth
  aigc_chat_follow_shoot_property?: WorkMobileAiFollowShoot
  caption_template_id?: number
  comment_words_recommend?: WorkMobileCommentWordsRecommend
  common_bar_info?: string
  entertainment_ui_config?: WorkMobileEntertainmentUi
  fake_horizontal_info?: WorkMobileFakeHorizontal
  feed_comment_panel_ai_tab?: WorkMobileCommentAiTab
  feed_component_decision_reasons?: string
  friend_interaction?: number
  image_ins_creation_info?: WorkMobileImageCreation
  interactive_info?: WorkMobileInteractiveInfo
  is_friend_panel?: number
  meta_info?: WorkMobileMetaInfo
  press_panel_info?: string
  related_music_anchor?: WorkMobileRelatedMusicAnchor
  trends_top_music?: WorkMobileTrendsMusic
  unified_music_group?: WorkMobileUnifiedMusicGroup
  vtag_search?: WorkMobileVtagSearch
}

type Author = {
  accept_private_policy: boolean
  avatar_schema_list: null
  avatar_thumb: AvatarThumb
  aweme_control: AwemeControl
  aweme_count: number
  awemehts_greet_info: string
  batch_unfollow_contain_tabs: null
  batch_unfollow_relation_desc: null
  cf_list: null
  close_friend_type: number
  contacts_status: number
  contrail_list: null
  cover_url: AvatarThumb[]
  create_time: number
  creator_tag_list: null
  custom_verify: string
  data_label_list: null
  endorsement_info_list: null
  enterprise_verify_reason: string
  familiar_visitor_user: null
  favoriting_count: number
  follow_status: number
  follower_count: number
  follower_list_secondary_information_struct: null
  follower_status: number
  following_count: number
  hide_others_recommend_interest: number
  hide_self_recommend_interest: number
  identity_labels: null
  im_role_ids: null
  is_blocked_v2: boolean
  is_blocking_v2: boolean
  is_cf: number
  live_high_value: number
  mate_add_permission: number
  max_follower_count: number
  nickname: string
  not_seen_item_id_list: null
  not_seen_item_id_list_v2: null
  offline_info_list: null
  personal_tag_list: null
  prevent_download: boolean
  private_relation_list: null
  profile_component_disabled: null
  profile_mob_params: null
  profile_signature_components: null
  risk_notice_text: string
  sec_uid: string
  secret: number
  share_info: ShareInfo
  short_id: string
  signature: string
  signature_extra: null
  special_follow_status: number
  special_people_labels: null
  status: number
  story25_comment: number
  story_interactive: number
  story_ttl: number
  text_extra: null
  total_favorited: number
  uid: string
  unique_id: string
  user_canceled: boolean
  user_permissions: null
  verification_permission_ids: null
  verification_type: number
  webcast_preview_labels: null
  [property: string]: any
  allow_story_normal_like?: boolean
  story_message?: number
}

type AvatarThumb = {
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: any
}

type AwemeControl = {
  can_comment: boolean
  can_forward: boolean
  can_share: boolean
  can_show_comment: boolean
  [property: string]: any
}

type ShareInfo = {
  share_desc: string
  share_desc_info: string
  share_qrcode_url: AvatarThumb
  share_title: string
  share_title_myself: string
  share_title_other: string
  share_url: string
  share_weibo_desc: string
  [property: string]: any
}

type AwemeListenStruct = {
  trace_info: string
  [property: string]: any
  listen_diversion?: WorkMobileListenDiversion
  music_cover_listen?: number
}

type ChaList = {
  author: Author2
  banner_list: null
  cha_attrs: null
  cha_name: string
  cid: string
  collect_stat: number
  connect_music: unknown[]
  desc: string
  extra_attr: ExtraAttr
  hashtag_profile: string
  insert_template_category_list: null
  is_challenge: number
  is_commerce: boolean
  is_pgcshow: boolean
  schema: string
  search_impr: SearchImpr
  share_info: ShareInfo2
  show_items: null
  sub_type: number
  type: number
  user_count: number
  vertical_type?: number
  view_count: number
  [property: string]: any
}

type Author2 = {
  avatar_schema_list: null
  avatar_thumb: AvatarThumb2
  aweme_control: { [property: string]: any }
  batch_unfollow_contain_tabs: null
  batch_unfollow_relation_desc: null
  cf_list: null
  contrail_list: null
  cover_url: unknown[]
  create_time: number
  creator_tag_list: null
  data_label_list: null
  endorsement_info_list: null
  familiar_visitor_user: null
  follow_status: number
  follower_list_secondary_information_struct: null
  identity_labels: null
  im_role_ids: null
  nickname: string
  not_seen_item_id_list: null
  not_seen_item_id_list_v2: null
  offline_info_list: null
  personal_tag_list: null
  private_relation_list: null
  profile_component_disabled: null
  profile_mob_params: null
  profile_signature_components: null
  sec_uid: string
  short_id: string
  signature: string
  signature_extra: null
  special_people_labels: null
  status: number
  text_extra: null
  uid: string
  unique_id: string
  user_permissions: null
  verification_permission_ids: null
  webcast_preview_labels: null
  [property: string]: any
}

type AvatarThumb2 = {
  height: number
  uri: string
  url_list: unknown[]
  width: number
  [property: string]: any
}

type ExtraAttr = {
  is_live: boolean
  [property: string]: any
}

type SearchImpr = {
  entity_id: string
  [property: string]: any
}

type ShareInfo2 = {
  bool_persist: number
  share_desc: string
  share_desc_info: string
  share_quote: string
  share_signature_desc: string
  share_signature_url: string
  share_title: string
  share_title_myself: string
  share_title_other: string
  share_url: string
  share_weibo_desc: string
  [property: string]: any
}

type CommentPermissionInfo = {
  can_comment: boolean
  comment_permission_status: number
  item_detail_entry: boolean
  press_entry: boolean
  toast_guide: boolean
  [property: string]: any
}

type ComponentControl = {
  data_source_url: string
  [property: string]: any
}

type DanmakuControl = {
  activities: Activity[]
  danmaku_cnt: number
  enable_danmaku: boolean
  first_danmaku_offset?: number
  is_post_denied: boolean
  last_danmaku_offset?: number
  pass_through_params: string
  post_denied_reason: string
  post_privilege_level: number
  skip_danmaku: boolean
  smart_mode_decision: number
  [property: string]: any
}

type Activity = {
  id: number
  type: number
  [property: string]: any
}

type DistributeCircle = {
  campus_block_interaction: boolean
  distribute_type: number
  is_campus: boolean
  [property: string]: any
}

type EcoSystemSurveyInfo = {
  insert_tag_list: string
  [property: string]: any
}

type EntLogExtra = {
  log_extra: string
  [property: string]: any
}

type EntertainmentProductInfo = {
  market_info: MarketInfo
  sub_title: null
  [property: string]: any
}

type MarketInfo = {
  limit_free: LimitFree
  marketing_tag: null
  [property: string]: any
}

type LimitFree = {
  in_free: boolean
  [property: string]: any
}

type EntertainmentVideoPaidWay = {
  enable_use_new_ent_data: boolean
  paid_type: number
  paid_ways: unknown[]
  [property: string]: any
}

type FSGrouthProperty = {
  is_client_pack: boolean
  is_natural_traffic: boolean
  is_related_path: boolean
  [property: string]: any
}

type FallCardStruct = {
  recommend_reason: string
  recommend_reason_v2: string
  [property: string]: any
  cover_bg_color?: WorkMobileCoverBackground
}

type FeedCommentConfig = {
  audio_comment_permission: number
  author_audit_status: number
  common_comment_permission: number
  common_flags: string
  double_publish?: number
  double_publish_limit: number
  input_config_text: string
  input_config_text_type: string
  [property: string]: any
  image_challenge?: WorkMobileImageChallenge
  is_use_preload_threshold?: boolean
  preload_threshold?: number
}

type FollowShootClipInfo = {
  clip_from_user: string
  clip_video_all: string
  [property: string]: any
}

type FollowShootProperty = {
  recommended_camera_mode: string
  [property: string]: any
}

type FriendRecommendInfo = {
  disable_friend_recommend_guide_label: boolean
  friend_recommend_source: number
  label_user_list: null
  [property: string]: any
}

type GalileoPadTextcrop = {
  android_d_h_cut_ratio: number[]
  android_d_v_cut_ratio: number[]
  ipad_d_h_cut_ratio: number[]
  ipad_d_v_cut_ratio: number[] | null
  pc_blocked_area_ratio: null
  version: number
  [property: string]: any
}

type GameTagInfo = {
  is_game: boolean
  [property: string]: any
}

type ImageAlbumMusicInfo = {
  begin_time: number
  end_time: number
  volume: number
  [property: string]: any
}

type ImageComment = {
  comment_highlight_text: string
  [property: string]: any
}

type ImpressionData = {
  group_id_list_a: string[]
  group_id_list_b: string[]
  group_id_list_c: string[]
  group_id_list_d: unknown[]
  similar_id_list_a: string[] | null
  similar_id_list_b: string[] | null
  [property: string]: any
}

type ItemWarnNotification = {
  content: string
  show: boolean
  type: number
  [property: string]: any
}

type MixInfo = {
  cover_url: AvatarThumb
  extra: string
  ids: null
  is_iaa: number
  is_serial_mix: number
  mix_id: string
  mix_name: string
  mix_pic_type: number
  mix_type: number
  paid_episodes: null
  statis: Statis
  status: Status
  unread_mix_count: number
  [property: string]: any
}

type Statis = {
  current_episode: number
  updated_to_episode: number
  [property: string]: any
}

type Status = {
  viewed_in_mix: number
  [property: string]: any
}

type Music = {
  album: string
  artist_user_infos: null
  artists: unknown[]
  audition_duration: number
  author: string
  author_deleted: boolean
  author_position: null
  author_status: number
  avatar_large: AvatarThumb
  avatar_medium: AvatarThumb
  avatar_thumb: AvatarThumb
  binded_challenge_id: number
  can_background_play: boolean
  collect_stat: number
  cover_hd: AvatarThumb
  cover_large: AvatarThumb
  cover_medium: AvatarThumb
  cover_thumb: AvatarThumb
  dmv_auto_show: boolean
  dsp_status: number
  duration: number
  end_time: number
  external_song_info: unknown[]
  extra: string
  id: string
  id_str: string
  is_audio_url_with_cookie: boolean
  is_commerce_music: boolean
  is_del_video: boolean
  is_matched_metadata: boolean
  is_original: boolean
  is_original_sound: boolean
  is_pgc: boolean
  is_restricted: boolean
  is_video_self_see: boolean
  lyric_short_position: null
  mid: string
  music_chart_ranks: null
  music_collect_count: number
  music_cover_atmosphere_color_value: string
  music_status: number
  musician_user_infos: null
  mute_share: boolean
  offline_desc: string
  owner_handle: string
  owner_id: string
  owner_nickname: string
  pgc_music_type: number
  play_url: PlayUrl
  position: null
  prevent_download: boolean
  prevent_item_download_status: number
  preview_end_time: number
  preview_start_time: number
  reason_type: number
  redirect: boolean
  schema_url: string
  search_impr: SearchImpr
  sec_uid: string
  shoot_duration: number
  show_origin_clip: boolean
  source_platform: number
  start_time: number
  status: number
  strong_beat_url?: AvatarThumb
  tag_list: null
  talent_hashtag_name_list: null
  title: string
  unshelve_countries: null
  user_count: number
  video_duration: number
  [property: string]: any
  matched_song?: WorkMobileMatchedSong
  music_image_beats?: WorkMobileImageBeats
}

type PlayUrl = {
  height: number
  uri: string
  url_key: string
  url_list: string[]
  width: number
  [property: string]: any
  data_size?: number
}

type PhotoSearchEntrance = {
  ecom_type: number
  [property: string]: any
}

type PlayProgress = {
  last_modified_time: number
  play_progress: number
  [property: string]: any
}

type ProductGenreInfo = {
  material_genre_sub_type_set: number[]
  product_genre_type: number
  special_info: SpecialInfo
  [property: string]: any
}

type SpecialInfo = {
  recommend_group_name: number
  [property: string]: any
}

type PublishPlusAlienation = {
  alienation_type: number
  [property: string]: any
}

type RiskInfos = {
  content: string
  risk_sink: boolean
  type: number
  vote: boolean
  warn: boolean
  [property: string]: any
  url?: string
  /** 原始提示等级。 */
  warn_level?: number | null
  /** 提示图标资源地址，可缺，不自动下载。 */
  icon_url?: string | null
}

type SeriesPaidInfo = {
  item_price: number
  series_paid_status: number
  [property: string]: any
}

type ShareInfo3 = {
  share_link_desc: string
  share_url: string
  [property: string]: any
}

type StarAtlasInfo = {
  click_track_url_list: null
  log_extra: string
  track_url_list: null
  [property: string]: any
}

type Statistics = {
  aweme_id: string
  collect_count: number
  comment_count: number
  digg_count: number
  play_count: number
  recommend_count: number
  share_count: number
  [property: string]: any
}

type Status2 = {
  allow_friend_recommend: boolean
  allow_friend_recommend_guide: boolean
  allow_self_recommend_to_friend: boolean
  allow_share: boolean
  aweme_id: string
  enable_soft_delete: number
  in_reviewing: boolean
  is_delete: boolean
  is_prohibited: boolean
  listen_video_status: number
  not_allow_soft_del_reason?: string
  part_see: number
  private_status: number
  review_result: ReviewResult
  [property: string]: any
}

type ReviewResult = {
  review_status: number
  [property: string]: any
}

type SuggestWords = {
  suggest_words: SuggestWord[]
  [property: string]: any
}

type SuggestWord = {
  extra_info: string
  hint_text: string
  icon_url: string
  scene: string
  words: Word[]
  [property: string]: any
}

type Word = {
  info: string
  word: string
  word_id: string
  [property: string]: any
}

type TextExtra = {
  caption_end?: number
  caption_start?: number
  end: number
  hashtag_id?: string
  hashtag_name?: string
  is_commerce?: boolean
  search_query_id?: string
  search_text?: string
  start: number
  type: number
  [property: string]: any
  sub_type?: number
}

type Video = {
  audio: Audio
  big_thumbs: BigThumb[]
  bit_rate: BitRate[]
  bit_rate_audio: BitRateAudio[] | null
  cover: AvatarThumb
  download_addr: DownloadAddr
  download_suffix_logo_addr?: DownloadAddr
  duration: number
  dynamic_cover: AvatarThumb
  format: string
  gaussian_cover?: AvatarThumb
  has_download_suffix_logo_addr?: boolean
  height: number
  is_h265: number
  is_source_HDR: number
  meta: string
  misc_download_addrs?: string
  optimized_cover?: AvatarThumb
  origin_cover: AvatarThumb
  play_addr: PlayAddr2
  play_addr_265?: PlayAddr2
  play_addr_h264: PlayAddr2
  ratio: string
  width: number
  [property: string]: any
}

type Audio = {
  original_sound_infos: null
  [property: string]: any
}

type BigThumb = {
  duration: number
  fext: string
  img_num: number
  img_url: string
  img_urls: string[]
  img_x_len: number
  img_x_size: number
  img_y_len: number
  img_y_size: number
  interval: number
  uri: string
  uris: string[]
  [property: string]: any
}

type BitRate = {
  FPS: number
  HDR_bit: string
  HDR_type: string
  bit_rate: number
  format: string
  gear_name: string
  is_bytevc1: number
  is_h265: number
  play_addr: PlayAddr
  quality_type: number
  video_extra: string
  [property: string]: any
}

type PlayAddr = {
  data_size?: number
  file_cs?: string
  file_hash: string
  height: number
  uri: string
  url_key: string
  url_list: string[]
  width: number
  [property: string]: any
}

type BitRateAudio = {
  audio_extra: string
  audio_meta: AudioMeta
  audio_quality: number
  [property: string]: any
}

type AudioMeta = {
  bitrate: number
  codec_type: string
  encoded_type: string
  file_hash: string
  file_id: string
  format: string
  fps: number
  logo_type: string
  media_type: string
  quality: string
  quality_desc: string
  size: number
  sub_info: string
  url_list: UrlList
  [property: string]: any
}

type UrlList = {
  backup_url: string
  fallback_url: string
  main_url: string
  [property: string]: any
}

type DownloadAddr = {
  data_size?: number
  file_cs: string
  height: number
  uri: string
  url_list: string[]
  width: number
  [property: string]: any
}

type PlayAddr2 = {
  data_size: number
  file_cs: string
  file_hash: string
  height: number
  uri: string
  url_key: string
  url_list: string[]
  width: number
  [property: string]: any
}

type VideoControl = {
  allow_douplus: boolean
  allow_download: boolean
  allow_duet: boolean
  allow_dynamic_wallpaper: boolean
  allow_music: boolean
  allow_react: boolean
  allow_record: boolean
  allow_share: boolean
  allow_stitch: boolean
  disable_record_reason: string
  download_ignore_visibility: boolean
  download_info: DownloadInfo
  draft_progress_bar: number
  duet_ignore_visibility: boolean
  duet_info: DuetInfo
  prevent_download_type: number
  share_grayed: boolean
  share_ignore_visibility: boolean
  share_type: number
  show_ai_corner: boolean
  show_progress_bar: number
  show_watermark: boolean
  timer_info: { [property: string]: any }
  timer_status: number
  [property: string]: any
}

type DownloadInfo = {
  fail_info?: FailInfo
  level: number
  [property: string]: any
}

type FailInfo = {
  code: number
  msg: string
  reason: string
  [property: string]: any
}

type DuetInfo = {
  fail_info?: FailInfo2
  level: number
  [property: string]: any
}

type FailInfo2 = {
  code: number
  reason: string
  [property: string]: any
}

type VideoTag = {
  level: number
  tag_id: number
  tag_name: string
  [property: string]: any
}

type VisualSearchInfo = {
  is_ecom_img: boolean
  is_high_accuracy_ecom: boolean
  is_high_recall_ecom: boolean
  is_show_img_entrance: boolean
  [property: string]: any
  panel_entrance_intent?: string
  panel_entrance_text?: string
  tag_space?: string
}

type XiguaBaseInfo = {
  item_id: number
  star_altar_order_id: number
  star_altar_type: number
  status: number
  [property: string]: any
}

type LogPb = {
  impr_id: string
  [property: string]: any
}

// 作品/图片级贴字：仅JSON结构，不渲染、不下载媒体。
type WorkInteractionSticker = {
  image_index?: number
  tag_interaction?: WorkStickerTag | null
  track_info?: string
  [property: string]: unknown
  attr?: string
  clip_scope?: number
  index?: number
  sticker_config?: string
  text_interaction?: null
  type?: number
}
type WorkStickerTag = {
  title?: string
  custom_tag?: { name?: string } | null
  [property: string]: unknown
  orientation?: number
  type?: number
}

// 图片日常的数组形态；仅资源地址，不把零时长顶层video当视频内容。
type WorkImage = {
  uri: string
  url_list: string[]
  width: number
  height: number
  download_url_list?: string[]
  clip_type?: number
  interaction_stickers?: WorkInteractionSticker[] | null
  [property: string]: unknown
  index?: number
  preview?: WorkMobileImagePreview
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileAdmireAuth = {
  admire_button?: number
  author_can_admire?: number
  exit_admire_in_aweme_post?: number
  is_admire?: number
  is_click_admire_icon_recently?: number
  is_fifty_admire_author_stable_fans?: number
  is_iron_fans_in_aweme_post?: number
  is_show_admire_button?: number
  is_show_admire_tab?: number
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileAiFollowShoot = {
  exclude_reason?: string
  extra_info?: string
  music_inflow_button_icon?: string
  music_inflow_button_text?: string
  should_ai_follow?: boolean
  sticker_detail_button_icon?: string
  sticker_detail_button_text?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileCommentWordsRecommend = {
  zero_comment?: null
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileEntertainmentUi = {
  block_card_buttons?: unknown[]
  flow_bottom_buttons?: unknown[]
  landscape_block_buttons?: unknown[]
  guidance_buttons?: null
  landscape_preview_buttons?: null
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileFakeHorizontal = {
  bottom?: number
  left?: number
  right?: number
  top?: number
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileCommentAiTab = {
  fit_ai_summarize?: boolean
  show_comment_ai_tab?: boolean
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileImageCreation = {
  button?: string
  dark_icon?: WorkMobileResource
  dark_panel_icon?: WorkMobileResource
  icon?: WorkMobileResource
  log_info?: string
  panel_icon?: WorkMobileResource
  schema?: string
  sub_title?: string
  title?: string
  type?: number
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileResource = {
  height?: number
  uri?: string
  url_list?: string[]
  width?: number
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileInteractiveInfo = {
  comment_list?: null
  digg_list?: null
  digg_preload_uid_list?: null
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileMetaInfo = {
  req_time?: number
  sec_uid?: string
  source?: number
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileRelatedMusicAnchor = {
  extra?: string
  image_url?: WorkMobileAnchorImage
  priority?: number
  schema_url?: string
  type?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileAnchorImage = {
  uri?: string
  url_list?: string[]
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileTrendsMusic = {
  cover_medium?: WorkMobileResource
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileUnifiedMusicGroup = {
  major_ug_id?: string
  minor_ug_id?: string
  ug_id?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileListenDiversion = {
  extra?: WorkMobileListenExtra[]
  popup_scene?: number
  side_desc?: string
  sub_title_type?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileListenExtra = {
  key?: string
  val?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileCoverBackground = {
  for_dark?: string
  for_white?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileImageChallenge = {
  inner_publish_text?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileMatchedSong = {
  author?: string
  cover_medium?: WorkMobileResource
  dsp_name?: string
  full_clip_id?: string
  group_id?: string
  h5_url?: string
  id?: string
  source_id?: string
  title?: string
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileImageBeats = {
  music_image_beats_url?: WorkMobileResource
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileVtagSearch = {
  default_vtag_data?: string
  default_vtag_enable?: boolean
  [property: string]: unknown
}

// 完整移动组合的已观测 JSON 字段；不推断必填或封闭协议。
type WorkMobileImagePreview = {
  data?: string
  meta_key?: string
  type?: number
  [property: string]: unknown
}
