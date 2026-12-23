import {
  injectCommentsShadowStyles,
  removeCommentsShadowStyles,
} from '../../utils/comments-shadow';
import { isPlayerFullscreen, isPlayerWidescreen } from '../../utils/dom';
import { resolveBiliPage } from '../registry';

export const VIDEO_STYLE_ELEMENT_ID = 'bui-video-styles';
export const COMMENTS_SHADOW_STYLE_ATTR = 'data-bui-comments-shadow';
export const VIDEO_HEADER_MIN_H_VAR = '--bui-video-header-min-h';

const AUTHOR_PANEL_PRIORITY_SELECTORS = [
  '.right-container .up-panel-container',
  '.playlist-container--right .up-panel-container',
  '.right-container #v_upinfo',
  '.right-container .membersinfo-upcard-wrap',
  '.up-panel-container',
  '#v_upinfo',
  '.membersinfo-upcard-wrap',
];
const MIN_HEADER_CLEARANCE_PX = 64;
const NORMAL_MODE_MAX_CLEARANCE_PX = 120;
const MAX_HEADER_CLEARANCE_PX = 480;

const CLUTTER_LINK_SELECTOR =
  'a[href*="live.bilibili.com"], a[href*="game.bilibili.com"], a[href*="cm.bilibili.com"]';
const REAL_VIDEO_LINK_SELECTOR = 'a[href*="/video/"], a[href*="/list/"], a[href*="/bangumi/"]';

/**
 * Extracts a stable per-video/episode key ignoring tracking query params (spm_id_from, vd_source, etc.).
 */
export function extractVideoIdentityKey(urlStr: string): string {
  if (resolveBiliPage(urlStr) !== 'video') return '';
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return '';
  }

  const p = url.searchParams.get('p') || '1';
  const videoMatch = url.pathname.match(/^\/video\/(BV[0-9A-Za-z]+|av\d+)/i);
  if (videoMatch?.[1]) {
    return `${videoMatch[1]}:p=${p}`;
  }

  if (url.pathname.startsWith('/list/')) {
    const cleanPath = url.pathname.replace(/\/+$/, '');
    const bvid = url.searchParams.get('bvid') || '';
    const oid = url.searchParams.get('oid') || '';
    return `${cleanPath}:bvid=${bvid}:oid=${oid}:p=${p}`;
  }

  return `${url.pathname}:p=${p}`;
}

export type AutoWidescreenResult = 'triggered' | 'already-wide' | 'pending';

/**
 * Attempts to click Bilibili's native widescreen toggle once when in normal screen mode.
 */
export function tryTriggerAutoWidescreen(doc: Document = document): AutoWidescreenResult {
  if (isPlayerFullscreen(doc) || isPlayerWidescreen(doc)) {
    return 'already-wide';
  }

  const wideBtn = doc.querySelector<HTMLElement>(
    '.bpx-player-ctrl-wide, .squirtle-video-widescreen',
  );
  if (!wideBtn) {
    return 'pending';
  }

  wideBtn.click();
  return 'triggered';
}

/**
 * Resolves the outermost author panel card in the right sidebar so border & padding
 * are included when synchronizing widescreen player top clearance.
 */
export function findVideoAuthorPanel(doc: Document = document): HTMLElement | null {
  for (const selector of AUTHOR_PANEL_PRIORITY_SELECTORS) {
    const candidate = doc.querySelector<HTMLElement>(selector);
    if (candidate) {
      return candidate.closest<HTMLElement>('.up-panel-container') ?? candidate;
    }
  }
  return null;
}

export function clearVideoHeaderClearance(doc: Document = document): void {
  const hadValue = Boolean(doc.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR));
  doc.documentElement.style.removeProperty(VIDEO_HEADER_MIN_H_VAR);
  if (hadValue && isPlayerWidescreen(doc)) {
    doc.defaultView?.dispatchEvent(new Event('resize'));
  }
}

/**
 * Keeps the left-column title card (#viewbox_report / .video-info-container) at least as tall
 * as the right-column author panel so the full-width widescreen player never overlaps the author panel.
 * Uses intrinsic element heights (scroll/sticky invariant).
 */
export function syncVideoHeaderClearance(doc: Document = document): number | null {
  const panel = findVideoAuthorPanel(doc);
  if (!panel) {
    clearVideoHeaderClearance(doc);
    return null;
  }

  const rectH = panel.getBoundingClientRect().height;
  const panelHeight = rectH > 0 ? rectH : panel.offsetHeight;
  let precedingHeight = 0;
  let prev = panel.previousElementSibling;
  while (prev) {
    if (prev instanceof HTMLElement) {
      const h = prev.getBoundingClientRect().height || prev.offsetHeight;
      if (h > 0) {
        const style = doc.defaultView?.getComputedStyle(prev);
        if (
          !style ||
          (style.display !== 'none' &&
            style.position !== 'absolute' &&
            style.position !== 'fixed')
        ) {
          const marginY =
            (style ? parseFloat(style.marginTop) || 0 : 0) +
            (style ? parseFloat(style.marginBottom) || 0 : 0);
          precedingHeight += h + marginY;
        }
      }
    }
    prev = prev.previousElementSibling;
  }

  const rawRequiredPx = Math.ceil(panelHeight + precedingHeight);
  if (rawRequiredPx < MIN_HEADER_CLEARANCE_PX || rawRequiredPx > MAX_HEADER_CLEARANCE_PX) {
    clearVideoHeaderClearance(doc);
    return null;
  }

  const widescreen = isPlayerWidescreen(doc);
  const requiredPx = widescreen
    ? rawRequiredPx
    : Math.min(rawRequiredPx, NORMAL_MODE_MAX_CLEARANCE_PX);

  const nextVal = `${requiredPx}px`;
  const prevVal = doc.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR);
  if (prevVal !== nextVal) {
    doc.documentElement.style.setProperty(VIDEO_HEADER_MIN_H_VAR, nextVal);
    if (widescreen) {
      doc.defaultView?.dispatchEvent(new Event('resize'));
    }
  }
  return requiredPx;
}

/**
 * Non-invasively tags right-sidebar non-video clutter cards (live/game/commercial links),
 * syncs left/right top-row clearance for widescreen mode,
 * and injects transparent + notice-hiding CSS into open <bili-comments> ShadowRoots.
 */
export function tagVideoDomStructure(doc: Document = document): void {
  const sidebarItems = doc.querySelectorAll<HTMLElement>(
    '.recommend-list-v1 > *, .rec-list > *, .recommend-list-container > *',
  );
  for (const item of Array.from(sidebarItems)) {
    const hasClutterLink = Boolean(item.querySelector(CLUTTER_LINK_SELECTOR));
    const hasRealVideoLink = Boolean(item.querySelector(REAL_VIDEO_LINK_SELECTOR));
    if (hasClutterLink && !hasRealVideoLink) {
      item.dataset.buiVideoClutter = 'true';
    } else {
      item.removeAttribute('data-bui-video-clutter');
    }
  }

  syncVideoHeaderClearance(doc);
  injectCommentsShadowStyles(doc, COMMENTS_SHADOW_STYLE_ATTR);
}

export function clearVideoClutterTags(doc: Document = document): void {
  const tagged = doc.querySelectorAll<HTMLElement>('[data-bui-video-clutter]');
  for (const el of Array.from(tagged)) {
    el.removeAttribute('data-bui-video-clutter');
  }
}

export function removeVideoCommentsShadowStyles(doc: Document = document): void {
  removeCommentsShadowStyles(doc, COMMENTS_SHADOW_STYLE_ATTR);
}

/**
 * Removes all injected video styles, clutter tags, header clearance, and <bili-comments> ShadowRoot styles.
 */
export function untagVideoDomStructure(doc: Document = document): void {
  const ownedPeek = doc.documentElement.hasAttribute('data-bui-video-native');
  doc.documentElement.removeAttribute('data-bui-video-native');
  if (ownedPeek) {
    doc.documentElement.removeAttribute('data-bui-native-peek');
  }
  doc.getElementById(VIDEO_STYLE_ELEMENT_ID)?.remove();
  clearVideoHeaderClearance(doc);
  clearVideoClutterTags(doc);
  removeVideoCommentsShadowStyles(doc);
}

/**
 * Generates the scoped CSS for Video Playback Page (/video/* and /list/*).
 * Preserves 100% of native bpx-player geometry, resize math, and event handlers.
 */
export function buildVideoStyleCss(): string {
  const S = 'html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"])';
  const SEND_MSG_SEL =
    ':is(.up-detail-top .send-msg, #v_upinfo .send-msg, .up-panel-container .send-msg, .membersinfo-upcard-wrap .send-msg, #v_upinfo a[href*="message.bilibili.com"]:not(:has(button, .default-btn)), .up-panel-container a[href*="message.bilibili.com"]:not(:has(button, .default-btn)), .membersinfo-upcard-wrap a[href*="message.bilibili.com"]:not(:has(button, .default-btn)))';

  return `
/* ===== GLOBAL VIDEO CANVAS TRANSPARENCY ===== */
${S} #app,
${S} #i_cecream,
${S} .bili-Layout,
${S} #mirror-vdcon,
${S} .video-container-v1,
${S} .playlist-container {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1);
}

/* ===== 1. CINEMA PLAYER FRAME (TOP CORNERS SQUARE, BOTTOM CORNERS ROUNDED, ZERO GEOMETRY OVERRIDE) ===== */
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) {
  border-radius: 0 0 16px 16px !important;
  overflow: hidden !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow), 0 14px 36px rgba(0, 0, 0, 0.22) !important;
}

${S}:not([data-bui-fullscreen="true"]) #playerWrap,
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player),
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-primary-area,
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-video-area,
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-video-wrap {
  border-top-left-radius: 0 !important;
  border-top-right-radius: 0 !important;
}

/* Reset frame in web-fullscreen, fullscreen, and mini-player */
${S} .bpx-player-container[data-screen="web"],
${S} .bpx-player-container[data-screen="full"],
${S}[data-bui-fullscreen="true"] .bpx-player-container {
  border-radius: 0 !important;
  border: none !important;
  box-shadow: none !important;
}

${S} .bpx-player-container[data-screen="mini"],
${S} #bilibili-player.mini-player .bpx-player-container {
  border-radius: 10px !important;
  border: 1px solid var(--bui-glass-border) !important;
}

/* Danmaku sending bar in normal / widescreen mode (no backdrop-filter inside player) */
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-sending-area,
${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-sending-bar {
  background: var(--bui-glass-bg-elevated) !important;
  color: var(--bui-text-1) !important;
  border-top: 1px solid var(--bui-divider) !important;
  border-radius: 0 0 15px 15px !important;
}

${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-sending-area .bpx-player-sending-bar {
  background: transparent !important;
  border-top: none !important;
}

${S}:not([data-bui-fullscreen="true"]) #bilibili-player:not(.mode-webfullscreen):not(.mode-fullscreen):not(.mini-player) .bpx-player-container:not([data-screen="web"]):not([data-screen="full"]):not([data-screen="mini"]):not(.bpx-state-web-fullscreen) .bpx-player-video-inputbar {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  color: var(--bui-text-1) !important;
}

/* Player custom OKLCH theme color sync */
${S} #bilibili-player,
${S} .bpx-player-container {
  --bpx-primary-color: var(--bui-accent) !important;
  --bpx-fn-hover-color: var(--bui-accent) !important;
}

${S} .bpx-player-progress-schedule-current,
${S} .bpx-player-volumebar-current,
${S} .bpx-player-shadow-progress-schedule-current {
  background-color: var(--bui-accent) !important;
}

${S} .bpx-player-dm-switch input:checked + label .bui-switch-body,
${S} .bpx-player-ctrl-setting-checkbox input:checked + label .bui-switch-body {
  background-color: var(--bui-accent) !important;
  border-color: var(--bui-accent) !important;
}

${S} .bpx-player-ctrl-quality-menu-item.bpx-state-active,
${S} .bpx-player-ctrl-playbackrate-menu-item.bpx-state-active,
${S} .bpx-player-sending-bar .bpx-player-video-btn-dm:hover {
  color: var(--bui-accent) !important;
}

/* ===== 2. LEFT COLUMN FROSTED SURFACES (SINGLE-LAYER BLUR) ===== */
${S} .video-container-v1 > .left-container,
${S} .video-container-v1 > .right-container,
${S} .right-container > .right-container-inner,
${S} .playlist-container--left,
${S} .playlist-container--right {
  margin-top: 0 !important;
}

${S} #viewbox_report,
${S} .video-info-container {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 14px 18px !important;
  margin-top: 0 !important;
  margin-bottom: 14px !important;
  min-height: var(--bui-video-header-min-h, 114px) !important;
  height: auto !important;
  box-sizing: border-box !important;
  display: flex !important;
  flex-direction: column !important;
  justify-content: center !important;
}

${S} #viewbox_report h1.video-title,
${S} .video-info-container .video-title {
  color: var(--bui-text-1) !important;
}

${S} #viewbox_report .video-info-detail,
${S} #viewbox_report .video-info-detail-list,
${S} #viewbox_report .view-text,
${S} #viewbox_report .dm-text,
${S} #viewbox_report .pubdate-ip-text,
${S} .video-info-container .video-info-detail {
  color: var(--bui-text-2) !important;
}

/* Triple-Action Toolbar */
${S} #arc_toolbar_report,
${S} .video-toolbar-container,
${S} .video-toolbar-v1 {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 12px 18px !important;
  margin-top: 14px !important;
  border-bottom: 1px solid var(--bui-glass-border) !important;
}

${S} .video-toolbar-left-item,
${S} .video-toolbar-right-item,
${S} .toolbar-left-item-wrap {
  color: var(--bui-text-1) !important;
  background: transparent !important;
}

${S} .video-toolbar-left-item:hover,
${S} .video-toolbar-right-item:hover,
${S} .video-toolbar-left-item.on,
${S} .video-like.on,
${S} .video-coin.on,
${S} .video-fav.on,
${S} .toolbar-left-item-wrap .on {
  color: var(--bui-accent) !important;
}

${S} .video-toolbar-left-item.on svg,
${S} .video-like.on svg,
${S} .video-coin.on svg,
${S} .video-fav.on svg,
${S} .toolbar-left-item-wrap .on svg {
  color: var(--bui-accent) !important;
  fill: currentColor !important;
}

/* Description & Tags */
${S} #v_desc,
${S} .video-desc-container,
${S} #v_tag,
${S} .video-tag-container {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 14px 18px !important;
  margin-top: 12px !important;
  color: var(--bui-text-1) !important;
}

${S} .desc-info-text {
  color: var(--bui-text-1) !important;
}

${S} #v_desc .toggle-btn,
${S} .video-desc-container .toggle-btn,
${S} .video-desc-container .toggle-btn-text {
  color: var(--bui-text-2) !important;
}

${S} #v_desc .toggle-btn:hover,
${S} .video-desc-container .toggle-btn:hover,
${S} .video-desc-container .toggle-btn:hover .toggle-btn-text {
  color: var(--bui-accent) !important;
}

${S} .tag-panel .tag-link,
${S} .video-tag-container .tag-link,
${S} .bgm-tag,
${S} .channel-link {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 999px !important;
  color: var(--bui-text-2) !important;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease !important;
}

${S} .tag-panel .tag-link:hover,
${S} .video-tag-container .tag-link:hover,
${S} .bgm-tag:hover,
${S} .channel-link:hover {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
}

/* Comments Container & <bili-comments> Shadow DOM Variable Bridge */
${S} #commentapp,
${S} #comment,
${S} .comment-m-v1 {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 18px 22px !important;
  margin-top: 14px !important;
  --bg1: transparent;
  --bg2: var(--bui-btn-secondary-bg);
  --bg3: var(--bui-glass-bg-elevated);
}

${S} bili-comments {
  --bg1: transparent;
  --bg2: var(--bui-btn-secondary-bg);
  --bg3: var(--bui-glass-bg-elevated);
  --bg1_float: var(--bui-popover-bg);
  --bg2_float: var(--bui-popover-subtle);
  --graph_bg_regular: var(--bui-btn-secondary-bg);
  --graph_bg_thin: var(--bui-btn-secondary-bg);
  --text1: var(--bui-text-1);
  --text2: var(--bui-text-2);
  --text3: var(--bui-text-3);
  --text4: var(--bui-text-3);
  --graph_weak: var(--bui-text-3);
  --graph_icon: var(--bui-text-2);
  --line_regular: var(--bui-divider);
  --line_light: var(--bui-divider);
  --brand_pink: var(--bui-accent);
  --Pi5: var(--bui-accent);
  --Lb5: var(--bui-accent);
  display: block;
}

${S} .bb-comment,
${S} .comment-container {
  background: transparent !important;
}

/* Opaque-frosted surface for light-DOM & body-portaled comment emoji pickers (no nested backdrop-filter) */
${S} :is(#commentapp, #comment, .comment-m-v1, .bb-comment) :is(.emoji-panel, .emoji-box, .comment-emoji-box, .bili-emoji-picker, [class*="emoji-panel"], [class*="emoji-picker"], [class*="emoji-box"]):not(img):not(button):not([role="button"]):not([class*="btn"]):not(:is(.emoji-panel, .emoji-box, .comment-emoji-box, .bili-emoji-picker, [class*="emoji-panel"], [class*="emoji-picker"], [class*="emoji-box"]) *),
${S} body > :is(.bili-emoji-picker, .comment-emoji-box) {
  background: var(--bui-popover-bg) !important;
  background-color: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  color: var(--bui-text-1) !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

${S} :is(#commentapp, #comment, .comment-m-v1, .bb-comment, body) :is(.emoji-panel, .emoji-box, .comment-emoji-box, .bili-emoji-picker) :is(.emoji-tabs, .emoji-tab-wrap, .tabs, .tab-bar) {
  background: var(--bui-popover-subtle) !important;
  border-top: 1px solid var(--bui-divider) !important;
}

/* ===== 3. RIGHT COLUMN FROSTED CARDS ===== */
${S} #v_upinfo,
${S} .up-panel-container,
${S} .membersinfo-upcard-wrap {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 12px 16px !important;
  margin-top: 0 !important;
  margin-bottom: 14px !important;
  box-sizing: border-box !important;
}

${S} #v_upinfo,
${S} .up-info-container,
${S} .up-panel-container {
  height: auto !important;
  min-height: 0 !important;
}

${S} .up-info-container .up-name:not(.is-vip),
${S} .up-panel-container .up-name:not(.is-vip) {
  color: var(--bui-text-1) !important;
}

${S} .up-info-container .up-description,
${S} .up-panel-container .up-description {
  color: var(--bui-text-2) !important;
}

${S} .up-info__btn-panel .follow-btn.not-follow,
${S} .up-panel-container .b-gz.not-follow {
  background: var(--bui-accent) !important;
  border-color: var(--bui-accent) !important;
  color: var(--bui-accent-fg) !important;
  -webkit-text-fill-color: var(--bui-accent-fg) !important;
}

${S} .up-info__btn-panel .follow-btn.following,
${S} .up-info__btn-panel .charge-btn,
${S} .up-info__btn-panel .default-btn.new-charge-btn {
  background: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
}

${S} .up-info__btn-panel .follow-btn.following:hover,
${S} .up-info__btn-panel .charge-btn:hover,
${S} .up-info__btn-panel .default-btn.new-charge-btn:hover {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

/* Author panel "发消息" compact frosted capsule button (no nested backdrop-filter) */
${S} .up-detail-top {
  display: flex !important;
  align-items: center !important;
}

${S} ${SEND_MSG_SEL} {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 4px !important;
  height: 24px !important;
  padding: 0 10px !important;
  margin-top: 0 !important;
  margin-right: 0 !important;
  margin-bottom: 0 !important;
  border-radius: 999px !important;
  background: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  font-size: 12px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  text-decoration: none !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  box-sizing: border-box !important;
  cursor: pointer !important;
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    color 0.16s ease,
    box-shadow 0.16s ease,
    transform 0.16s ease !important;
}

${S} ${SEND_MSG_SEL}:not(:first-child) {
  margin-left: 8px !important;
}

${S} ${SEND_MSG_SEL}:first-child:not(:only-child) {
  margin-left: 0 !important;
}

${S} ${SEND_MSG_SEL} ${SEND_MSG_SEL} {
  display: inline-flex !important;
  height: auto !important;
  padding: 0 !important;
  margin: 0 !important;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}

${S} ${SEND_MSG_SEL}:is(:hover, :focus-visible) {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
  box-shadow: 0 3px 10px var(--bui-accent-soft) !important;
  transform: translateY(-0.5px) !important;
}

${S} ${SEND_MSG_SEL}:active {
  transform: translateY(0) scale(0.98) !important;
}

${S} ${SEND_MSG_SEL} :is(span, i) {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  line-height: 1 !important;
  margin: 0 !important;
}

${S} ${SEND_MSG_SEL} svg {
  width: 13px !important;
  height: 13px !important;
  margin: 0 !important;
  flex-shrink: 0 !important;
  color: currentColor !important;
}

${S} ${SEND_MSG_SEL} svg [fill]:not([fill="none"]),
${S} ${SEND_MSG_SEL} svg:not([fill="none"]) path:not([fill="none"]):not([stroke]) {
  fill: currentColor !important;
}

${S} ${SEND_MSG_SEL} svg [stroke]:not([stroke="none"]) {
  stroke: currentColor !important;
}

/* Danmaku List Collapse Box */
${S} #danmukuBox,
${S} .danmaku-box,
${S} .bpx-player-auxiliary {
  background: var(--bui-glass-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  overflow: hidden !important;
  margin-bottom: 12px !important;
}

${S} #danmukuBox .bui-collapse-header,
${S} .danmaku-box .bui-collapse-header,
${S} #danmukuBox .danmaku-wrap {
  background: transparent !important;
  color: var(--bui-text-1) !important;
}

/* Episode / Collection / Playlist Pod */
${S} .video-pod,
${S} #multi_page,
${S} .multi-page-v1,
${S} .base-video-sections-v1,
${S} .action-list-container,
${S} .playlist-video-action-list-container {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 12px !important;
  margin-bottom: 12px !important;
}

${S} .video-pod .video-pod__body,
${S} .base-video-sections-v1 .video-sections-content-list,
${S} .multi-page-v1 .cur-list {
  background: transparent !important;
}

${S} .video-pod .header-top .title,
${S} .video-pod__header .title,
${S} .base-video-sections-v1 .sections-head_title,
${S} #multi_page .head-con .head-title,
${S} .video-pod__item:not(.active) .title,
${S} .video-episode-card__info-title:not(.video-episode-card__info-title-active),
${S} .cur-list li:not(.on) a {
  color: var(--bui-text-1) !important;
}

${S} .video-pod .amt,
${S} .video-pod__header [class*="count"],
${S} .video-pod__item:not(.active) :is(.duration, [class*="duration"], [class*="stat"]),
${S} .cur-list li:not(.on) .duration {
  color: var(--bui-text-3) !important;
}

${S} .video-pod__item.active,
${S} .video-pod .active,
${S} .cur-list li.on,
${S} .video-episode-card__info-title-active,
${S} .action-list-item.on,
${S} .action-list-item-wrap.on {
  background: var(--bui-accent-soft) !important;
  color: var(--bui-accent) !important;
  border-radius: 10px !important;
}

/* Related Recommendations Single-Column Frosted Card */
${S} .recommend-list-v1,
${S} .recommend-list-container {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 12px !important;
}

/* Prevent nested backdrop-filter and double borders/padding on compound parent-child wrappers */
${S} :is(#viewbox_report, .video-info-container) :is(#viewbox_report, .video-info-container),
${S} :is(#arc_toolbar_report, .video-toolbar-container, .video-toolbar-v1) :is(#arc_toolbar_report, .video-toolbar-container, .video-toolbar-v1),
${S} :is(#v_desc, .video-desc-container) :is(#v_desc, .video-desc-container),
${S} :is(#v_tag, .video-tag-container) :is(#v_tag, .video-tag-container),
${S} :is(#commentapp, #comment, .comment-m-v1) :is(#commentapp, #comment, .comment-m-v1),
${S} :is(#v_upinfo, .up-panel-container, .up-info-container, .membersinfo-upcard-wrap) :is(#v_upinfo, .up-panel-container, .up-info-container, .membersinfo-upcard-wrap, .members-info-container, .members-info-v1),
${S} :is(.video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1) :is(.video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1),
${S} :is(.playlist-video-action-list-container, .action-list-container) :is(.playlist-video-action-list-container, .action-list-container),
${S} :is(.recommend-list-container, .recommend-list-v1) :is(.recommend-list-container, .recommend-list-v1) {
  background: transparent !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  margin: 0 !important;
}

${S} :is(#viewbox_report, .video-info-container) :is(#viewbox_report, .video-info-container) {
  min-height: 0 !important;
  height: auto !important;
}

${S} .video-page-card-small {
  border-radius: 12px !important;
  padding: 6px !important;
  background: transparent !important;
  transition: background 0.16s ease !important;
  content-visibility: auto;
  contain-intrinsic-size: auto 96px;
}

${S} .video-page-card-small:hover {
  background: var(--bui-glass-bg-elevated) !important;
}

${S} .video-page-card-small .pic-box,
${S} .video-page-card-small .pic {
  border-radius: 10px !important;
  overflow: hidden !important;
}

${S} .video-page-card-small .info > a,
${S} .video-page-card-small .title {
  color: var(--bui-text-1) !important;
}

${S} .video-page-card-small .info > a:hover,
${S} .video-page-card-small .title:hover {
  color: var(--bui-accent) !important;
}

${S} .video-page-card-small .upname,
${S} .video-page-card-small .playinfo {
  color: var(--bui-text-3) !important;
}

/* ===== 4. AD, GAME PROMO, LIVE DIVERSION & ACTIVITY BANNER PURIFICATION ===== */
${S} #slide_ad,
${S} .slide-ad-exp,
${S} .ad-report,
${S} .ad-floor-exp,
${S} #bannerAd,
${S} #right-bottom-banner,
${S} .video-card-ad-small,
${S} .video-page-special-card-small,
${S} .video-page-game-card-small,
${S} .video-page-operator-card-small,
${S} .video-ad-creative-card,
${S} .vcd,
${S} .pop-live-small-mode,
${S} #live_recommand_report,
${S} .live-order-m-exp,
${S} #activity_vote,
${S} .activity-m-v1,
${S} .strip-ad,
${S} .inside-wrp,
${S} .reply-notice,
${S} .comment-notice,
${S} bili-comments-notice,
${S} .fixed-sidenav-storage,
${S} .palette-button-wrap,
${S} [data-bui-video-clutter="true"] {
  display: none !important;
}

/* ===== 5. DARK-MODE & FROSTED FIX FOR VIDEO MODALS & POPOVERS ===== */
${S} .bili-dialog-m .box,
${S} .collection-m-exp,
${S} .coin-operated-m-exp,
${S} .bili-modal,
${S} .vui_dialog,
${S} .vui_popover-content,
${S} .van-popover.el-popper,
${S} .van-popper,
${S} .video-share-popover,
${S} [role="dialog"] {
  background: var(--bui-glass-bg-elevated) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} .collection-m-exp *,
${S} .coin-operated-m-exp *,
${S} .bili-dialog-m .box * {
  border-color: var(--bui-divider);
}

${S} :is(#viewbox_report, .video-info-container, #arc_toolbar_report, .video-toolbar-container, .video-toolbar-v1, #v_desc, .video-desc-container, #v_tag, .video-tag-container, #commentapp, #comment, .comment-m-v1, #v_upinfo, .up-panel-container, .membersinfo-upcard-wrap, .video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1, .action-list-container, .playlist-video-action-list-container, .recommend-list-v1, .recommend-list-container) :is(.vui_popover-content, .van-popover, .van-popper, .video-share-popover, [role="dialog"]) {
  background: var(--bui-popover-bg) !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
`.trim();
}
