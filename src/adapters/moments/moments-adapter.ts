import {
  injectCommentsShadowStyles,
  removeCommentsShadowStyles,
} from '../../utils/comments-shadow';

export const MOMENTS_STYLE_ELEMENT_ID = 'bui-moments-styles';
export const MOMENTS_COMMENTS_SHADOW_ATTR = 'data-bui-moments-comments-shadow';

const VIDEO_DYNAMIC_SELECTOR =
  '.bili-dyn-card-video, .bili-dyn-card-pgc, a[href*="/video/"], a[href*="/bangumi/play/"]';
const AD_DYNAMIC_SELECTOR =
  '.bili-dyn-ads, [class*="dyn-ad"], a[href*="cm.bilibili.com"], .bili-dyn-item__ornament--ad';

/**
 * Non-invasively tags non-video & commercial ad dynamic items and injects
 * transparent + notice-hiding CSS into open <bili-comments> ShadowRoots.
 */
export function tagMomentsDomStructure(doc: Document = document): void {
  const items = doc.querySelectorAll<HTMLElement>('.bili-dyn-list__item');
  for (const item of Array.from(items)) {
    const hasVideo = Boolean(item.querySelector(VIDEO_DYNAMIC_SELECTOR));
    if (hasVideo) {
      item.removeAttribute('data-bui-moments-nonvideo');
    } else {
      item.dataset.buiMomentsNonvideo = 'true';
    }

    const hasAd = Boolean(item.querySelector(AD_DYNAMIC_SELECTOR));
    if (hasAd && !hasVideo) {
      item.dataset.buiMomentsAd = 'true';
    } else {
      item.removeAttribute('data-bui-moments-ad');
    }
  }

  injectCommentsShadowStyles(doc, MOMENTS_COMMENTS_SHADOW_ATTR);
}

/**
 * Toggles video-only filtering on t.bilibili.com:
 * - Sets/removes html[data-bui-moments-video-only="true"] (works even on single-UP sub-feeds)
 * - Syncs with native .bili-dyn-list-tabs ("视频投稿" / "全部") when present
 */
export function toggleMomentsVideoOnlyFilter(
  doc: Document = document,
  enableVideoOnly: boolean,
): void {
  if (enableVideoOnly) {
    doc.documentElement.dataset.buiMomentsVideoOnly = 'true';
  } else {
    doc.documentElement.removeAttribute('data-bui-moments-video-only');
  }

  const targetLabel = enableVideoOnly ? '视频投稿' : '全部';
  const tabs = doc.querySelectorAll<HTMLElement>('.bili-dyn-list-tabs .bili-dyn-list-tabs__item');
  for (const tab of Array.from(tabs)) {
    const text = (tab.textContent ?? '').trim();
    if (text === targetLabel) {
      if (!tab.classList.contains('active')) {
        tab.click();
      }
      break;
    }
  }
}

export function readActiveMomentsTabLabel(doc: Document = document): string | null {
  const active = doc.querySelector<HTMLElement>(
    '.bili-dyn-list-tabs .bili-dyn-list-tabs__item.active',
  );
  if (!active) return null;
  return (active.textContent ?? '').trim();
}

export function hasMomentsVideoTab(doc: Document = document): boolean {
  const tabs = doc.querySelectorAll<HTMLElement>('.bili-dyn-list-tabs .bili-dyn-list-tabs__item');
  return Array.from(tabs).some((tab) => (tab.textContent ?? '').trim() === '视频投稿');
}

export function removeMomentsCommentsShadowStyles(doc: Document = document): void {
  removeCommentsShadowStyles(doc, MOMENTS_COMMENTS_SHADOW_ATTR);
}

/**
 * Removes all injected moments styles, tags, and <bili-comments> ShadowRoot styles.
 */
export function untagMomentsDomStructure(doc: Document = document): void {
  const ownedPeek = doc.documentElement.hasAttribute('data-bui-moments-native');
  doc.documentElement.removeAttribute('data-bui-moments-native');
  if (ownedPeek) {
    doc.documentElement.removeAttribute('data-bui-native-peek');
  }
  doc.documentElement.removeAttribute('data-bui-moments-video-only');
  doc.getElementById(MOMENTS_STYLE_ELEMENT_ID)?.remove();

  const tagged = doc.querySelectorAll<HTMLElement>(
    '[data-bui-moments-nonvideo], [data-bui-moments-ad]',
  );
  for (const el of Array.from(tagged)) {
    el.removeAttribute('data-bui-moments-nonvideo');
    el.removeAttribute('data-bui-moments-ad');
  }

  removeMomentsCommentsShadowStyles(doc);
}

/**
 * Generates scoped CSS for Moments Page (t.bilibili.com/*).
 * Preserves 100% of native Vue VDOM nodes, UP quick-filter, tabs, and inline comments.
 */
export function buildMomentsStyleCss(): string {
  const S = 'html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"])';

  return `
/* ===== GLOBAL MOMENTS CANVAS & BACKGROUND CLEANUP ===== */
${S} #app,
${S} .bili-dyn-home--member,
${S} .bili-dyn-detail,
${S} .dyn-home,
${S} .bili-dyn-list {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  color: var(--bui-text-1);
}

${S} #app > .bg,
${S} .bili-dyn-home--member > .bg,
${S} .bili-dyn-home--member__bg {
  display: none !important;
}

/* ===== 1. HIDE LEFT & RIGHT DISTRACTION SIDEBARS & ADS ===== */
${S} .bili-dyn-home--member > aside.left,
${S} .bili-dyn-home--member > aside.right,
${S} .bili-dyn-search-trendings,
${S} .bili-dyn-banner,
${S} .bili-dyn-ads,
${S} .bili-dyn-live-users,
${S} .topic-panel,
${S} .palette-button-wrap,
${S} [data-bui-moments-ad="true"],
${S}[data-bui-moments-video-only="true"] [data-bui-moments-nonvideo="true"] {
  display: none !important;
}

/* ===== 2. CENTERED SINGLE-COLUMN IMMERSIVE STREAM (MAX-WIDTH 740PX) ===== */
${S} .bili-dyn-home--member {
  display: flex !important;
  justify-content: center !important;
  width: 100% !important;
  max-width: 740px !important;
  margin: 0 auto !important;
  padding: 10px 16px 64px !important;
  box-sizing: border-box !important;
}

${S} .bili-dyn-home--member > main,
${S} .bili-dyn-detail {
  width: 100% !important;
  max-width: 740px !important;
  margin: 0 auto !important;
  min-width: 0 !important;
}

@media (min-width: 1720px) {
  ${S} .bili-dyn-home--member,
  ${S} .bili-dyn-home--member > main,
  ${S} .bili-dyn-detail {
    max-width: 820px !important;
  }
}

@media (min-width: 2160px) {
  ${S} .bili-dyn-home--member,
  ${S} .bili-dyn-home--member > main,
  ${S} .bili-dyn-detail {
    max-width: 860px !important;
  }
}

/* ===== 3. COMPOSER, HORIZONTAL UP AVATAR STRIP & STICKY CATEGORY TABS ===== */
${S} .bili-dyn-publishing,
${S} .bili-dyn-up-list {
  background: var(--bui-glass-bg) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  margin-bottom: 14px !important;
  color: var(--bui-text-1) !important;
  box-sizing: border-box !important;
}

${S} .bili-dyn-publishing {
  padding: 16px 18px !important;
}

${S} .bili-dyn-publishing__content,
${S} .bili-dyn-publishing__editor,
${S} .bili-dyn-publishing__bd,
${S} .bili-dyn-publishing__footer,
${S} .bili-dyn-publishing__tools,
${S} .bili-dyn-publishing__header {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1) !important;
}

/* Topic selector pill ("选择话题") inside composer */
${S} .bili-dyn-publishing__topic,
${S} .bili-topic-selector,
${S} .bili-dyn-publishing [class*="topic-select"] {
  background: var(--bui-btn-secondary-bg) !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 999px !important;
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease !important;
}

${S} .bili-dyn-publishing__topic:hover,
${S} .bili-topic-selector:hover,
${S} .bili-dyn-publishing [class*="topic-select"]:hover,
${S} .bili-dyn-publishing__topic.active,
${S} .bili-topic-selector.active {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-publishing__topic, .bili-topic-selector) :is(span, div, p) {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
}

/* Composer title & rich-text editor box (high-contrast in dark & light themes) */
${S} .bili-dyn-publishing__title,
${S} .bili-dyn-publishing__title input {
  background: transparent !important;
  border-color: var(--bui-divider) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
}

${S} .bili-dyn-publishing .bili-rich-textarea,
${S} .bili-dyn-publishing__input {
  background: var(--bui-btn-secondary-bg) !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 12px !important;
  padding: 10px 12px !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease !important;
}

${S} .bili-dyn-publishing .bili-rich-textarea:focus-within,
${S} .bili-dyn-publishing__input:focus-within {
  background: var(--bui-glass-bg-elevated) !important;
  border-color: var(--bui-accent-border) !important;
  box-shadow: 0 0 0 3px var(--bui-accent-soft) !important;
}

${S} .bili-dyn-publishing .bili-rich-textarea__inner,
${S} .bili-dyn-publishing .bili-rich-textarea__inner *,
${S} .bili-dyn-publishing [contenteditable],
${S} .bili-dyn-publishing [contenteditable] *,
${S} .bili-dyn-publishing textarea,
${S} .bili-dyn-publishing input {
  background: transparent !important;
  border-color: transparent !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  caret-color: var(--bui-accent) !important;
}

${S} .bili-dyn-publishing .bili-rich-textarea :is([class*="topic"], [class*="at"], a) {
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

${S} .bili-dyn-publishing .bili-rich-textarea__inner::before,
${S} .bili-dyn-publishing .bili-rich-textarea__inner:empty::before,
${S} .bili-dyn-publishing .bili-rich-textarea [data-placeholder]::before,
${S} .bili-dyn-publishing textarea::placeholder,
${S} .bili-dyn-publishing input::placeholder,
${S} .bili-dyn-publishing [class*="placeholder"] {
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  opacity: 0.82 !important;
}

/* Composer toolbar icons, word counter, visibility setting & submit button */
${S} .bili-dyn-publishing__action,
${S} .bili-dyn-publishing__launcher,
${S} .bili-dyn-publishing__setting,
${S} .bili-dyn-publishing__tools [class*="icon"],
${S} .bili-dyn-publishing__tools button {
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  transition: color 0.15s ease, background 0.15s ease !important;
}

${S} .bili-dyn-publishing__action:hover,
${S} .bili-dyn-publishing__action.active,
${S} .bili-dyn-publishing__launcher:hover,
${S} .bili-dyn-publishing__setting:hover,
${S} .bili-dyn-publishing__tools button:hover {
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
  background: var(--bui-accent-soft) !important;
  border-radius: 8px !important;
}

${S} .bili-dyn-publishing__words,
${S} .bili-dyn-publishing [class*="word-count"],
${S} .bili-dyn-publishing [class*="char-count"] {
  color: var(--bui-text-3) !important;
  -webkit-text-fill-color: var(--bui-text-3) !important;
}

${S} .bili-dyn-publishing svg {
  color: currentColor !important;
}

${S} .bili-dyn-publishing svg [fill]:not([fill="none"]),
${S} .bili-dyn-publishing svg:not([fill="none"]) path:not([fill="none"]):not([stroke]) {
  fill: currentColor !important;
}

${S} .bili-dyn-publishing svg [stroke]:not([stroke="none"]) {
  stroke: currentColor !important;
}

${S} .bili-dyn-publishing__submit,
${S} .bili-dyn-publishing__action.submit,
${S} .bili-dyn-publishing button[class*="submit"],
${S} .bili-dyn-publishing .bili-button--primary {
  background: var(--bui-accent) !important;
  background-color: var(--bui-accent) !important;
  border: 1px solid transparent !important;
  border-radius: 999px !important;
  color: var(--bui-accent-fg) !important;
  -webkit-text-fill-color: var(--bui-accent-fg) !important;
  font-weight: 600 !important;
  box-shadow: 0 3px 10px var(--bui-accent-soft) !important;
  transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease !important;
}

${S} .bili-dyn-publishing__submit:hover:not(.disabled):not(:disabled),
${S} .bili-dyn-publishing__action.submit:hover:not(.disabled):not(:disabled),
${S} .bili-dyn-publishing button[class*="submit"]:hover:not(.disabled):not(:disabled),
${S} .bili-dyn-publishing .bili-button--primary:hover:not(.disabled):not(:disabled) {
  background: var(--bui-accent-hover) !important;
  background-color: var(--bui-accent-hover) !important;
  transform: translateY(-0.5px);
}

${S} .bili-dyn-publishing__submit.disabled,
${S} .bili-dyn-publishing__submit:disabled,
${S} .bili-dyn-publishing__action.submit.disabled,
${S} .bili-dyn-publishing button[class*="submit"]:disabled,
${S} .bili-dyn-publishing .bili-button--primary.disabled,
${S} .bili-dyn-publishing .bili-button--primary:disabled {
  background: var(--bui-btn-secondary-bg) !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  color: var(--bui-text-3) !important;
  -webkit-text-fill-color: var(--bui-text-3) !important;
  box-shadow: none !important;
  opacity: 0.78 !important;
}

/* Horizontal UP Avatar Quick-Filter Strip */
${S} .bili-dyn-up-list {
  padding: 14px 16px !important;
}

${S} .bili-dyn-up-list__window::before,
${S} .bili-dyn-up-list__window::after,
${S} .bili-dyn-up-list__mask {
  background: none !important;
  display: none !important;
}

${S} .bili-dyn-up-list__nav,
${S} .bili-dyn-up-list [class*="up-list__nav"],
${S} .bili-dyn-up-list__btn {
  background: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 999px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} .bili-dyn-up-list__item__face.all {
  background: var(--bui-accent-soft) !important;
  color: var(--bui-accent) !important;
}

${S} .bili-dyn-up-list__item__name {
  color: var(--bui-text-2) !important;
  transition: color 0.15s ease !important;
}

${S} .bili-dyn-up-list__item:hover .bili-dyn-up-list__item__name {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-up-list__item.active .bili-dyn-up-list__item__face {
  box-shadow: 0 0 0 2.5px var(--bui-accent) !important;
}

${S} .bili-dyn-up-list__item.active .bili-dyn-up-list__item__name {
  color: var(--bui-accent) !important;
  font-weight: 600 !important;
}

${S} .bili-dyn-up-list__item__face__dot {
  background-color: var(--bui-accent) !important;
}

/* Sticky frosted capsule tab bar (全部 / 视频投稿 / 追番追剧 / 专栏) */
${S} .bili-dyn-list-tabs {
  position: sticky !important;
  top: 68px !important;
  z-index: 30 !important;
  height: auto !important;
  min-height: 0 !important;
  background: var(--bui-glass-bg-elevated) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 7px 14px !important;
  margin-bottom: 14px !important;
  box-sizing: border-box !important;
}

${S} .bili-dyn-list-tabs__list {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  height: auto !important;
  padding: 0 !important;
}

${S} .bili-dyn-list-tabs__item {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  line-height: 32px !important;
  padding: 0 14px !important;
  margin: 0 !important;
  font-size: 13px !important;
  color: var(--bui-text-2) !important;
  border: 1px solid transparent !important;
  border-radius: 999px !important;
  transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease !important;
}

${S} .bili-dyn-list-tabs__item:hover {
  background: var(--bui-btn-secondary-bg) !important;
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-list-tabs__item.active {
  color: var(--bui-accent) !important;
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  font-weight: 600 !important;
}

${S} .bili-dyn-list-tabs__highlight,
${S} .bili-dyn-list-tabs__ind,
${S} .bili-dyn-list-tabs__line,
${S} .bili-dyn-list-tabs__slider,
${S} .bili-dyn-list-tabs [class*="highlight"],
${S} .bili-dyn-list-tabs [class*="slider"],
${S} .bili-dyn-list-tabs > :not(.bili-dyn-list-tabs__list):empty,
${S} .bili-dyn-list-tabs__list > :not(.bili-dyn-list-tabs__item):empty,
${S} .bili-dyn-list-tabs__item::after,
${S} .bili-dyn-list-tabs__item::before {
  display: none !important;
  content: none !important;
  opacity: 0 !important;
}

/* ===== 4. CENTERED FROSTED DYNAMIC CARDS (SINGLE-LAYER BLUR, 120HZ) ===== */
${S} .bili-dyn-list-notification,
${S} .bili-dyn-new-notice,
${S} [class*="dyn-list-notification"] {
  background: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-accent-border) !important;
  border-radius: 999px !important;
  color: var(--bui-accent) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  font-weight: 600 !important;
}

${S} .bili-dyn-list-no-more,
${S} .bili-dyn-empty,
${S} .bili-dyn-list-loading,
${S} .bili-dyn-list__status {
  background: transparent !important;
  color: var(--bui-text-3) !important;
}

${S} .bili-dyn-item {
  background: var(--bui-glass-bg) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  margin-bottom: 14px !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.18s ease, box-shadow 0.18s ease !important;
}

${S} .bili-dyn-item:hover {
  border-color: var(--bui-accent-border) !important;
}

${S} .bili-dyn-title__text:not(.bili-dyn-title__text--vip) {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-time,
${S} .bili-dyn-item__desc {
  color: var(--bui-text-3) !important;
}

${S} .bili-dyn-more__btn {
  color: var(--bui-text-2) !important;
}

${S} .bili-dyn-more__btn:hover {
  color: var(--bui-accent) !important;
}

${S} .bili-rich-text,
${S} .bili-rich-text__content,
${S} .bili-dyn-content,
${S} .dyn-card-opus__title,
${S} .bili-dyn-card-opus__title {
  color: var(--bui-text-1) !important;
}

${S} .dyn-card-opus__summary,
${S} .bili-dyn-card-opus__summary,
${S} .bili-dyn-card-invalid {
  color: var(--bui-text-2) !important;
}

${S} .bili-rich-text-topic,
${S} .bili-rich-text-module.at,
${S} .bili-rich-text-link,
${S} .bili-rich-text__action,
${S} .dyn-card-opus__action,
${S} .bili-dyn-orig-author__name {
  color: var(--bui-accent) !important;
}

/* Nested forwarded quotes & embedded cards (ZERO nested backdrop-filter) */
${S} .bili-dyn-content__orig.reference,
${S} .bili-dyn-quote {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  padding: 12px 14px !important;
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-card-video,
${S} .bili-dyn-card-pgc,
${S} .bili-dyn-card-article,
${S} .bili-dyn-card-music,
${S} .bili-dyn-card-common,
${S} .bili-dyn-card-live,
${S} .bili-dyn-card-opus,
${S} .dyn-card-opus,
${S} .bili-dyn-card-reserve,
${S} .dyn-reserve,
${S} .bili-dyn-card-vote,
${S} .dyn-vote,
${S} .bili-dyn-card-goods,
${S} .dyn-goods,
${S} .bili-dyn-card-ugc,
${S} .bili-dyn-card-medialist,
${S} .bili-dyn-card-audio,
${S} .bili-dyn-upower-lottery,
${S} .dyn-upower-lottery {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.16s ease, box-shadow 0.16s ease !important;
}

${S} :is(.bili-dyn-card-video, .bili-dyn-card-pgc, .bili-dyn-card-article, .bili-dyn-card-music, .bili-dyn-card-common, .bili-dyn-card-live, .bili-dyn-card-reserve, .dyn-reserve):hover {
  border-color: var(--bui-accent-border) !important;
}

/* Neutralize hardcoded white/light inner card bodies so dark-mode text is always legible */
${S} [class*="bili-dyn-card-"] :is([class*="__body"], [class*="__info"], [class*="__content"], [class*="__main"]) {
  background: transparent !important;
  background-color: transparent !important;
}

${S} .bili-dyn-card-video__cover {
  overflow: hidden !important;
}

${S} .bili-dyn-card-video__cover img {
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1) !important;
}

${S} .bili-dyn-card-video:hover .bili-dyn-card-video__cover img {
  transform: scale(1.03);
}

${S} .bili-dyn-card-video__title,
${S} .bili-dyn-card-pgc__title,
${S} .bili-dyn-card-article__title,
${S} .bili-dyn-card-common__title,
${S} .bili-dyn-card-live__title,
${S} .bili-dyn-card-reserve__title,
${S} .dyn-reserve__title,
${S} .bili-dyn-card-vote__title,
${S} .dyn-vote__title {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-card-video__desc,
${S} .bili-dyn-card-video__stat,
${S} .bili-dyn-card-pgc__desc,
${S} .bili-dyn-card-article__desc,
${S} .bili-dyn-card-common__desc,
${S} .bili-dyn-card-live__desc,
${S} .bili-dyn-card-reserve__desc,
${S} .dyn-reserve__desc,
${S} .bili-dyn-card-vote__desc,
${S} .dyn-vote__desc {
  color: var(--bui-text-2) !important;
}

/* Topic / game / location tag pills on dynamic cards */
${S} .bili-dyn-tag,
${S} .dyn-tag,
${S} .bili-dyn-item [class*="additional-bar"] {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 999px !important;
  color: var(--bui-text-2) !important;
}

${S} .bili-album__preview,
${S} .bili-album__preview__picture,
${S} .bili-dyn-gallery {
  border-radius: 12px !important;
  overflow: hidden !important;
}

${S} .bili-dyn-item__footer {
  color: var(--bui-text-2) !important;
  border-top-color: var(--bui-divider) !important;
}

${S} .bili-dyn-action {
  color: var(--bui-text-2) !important;
  border-radius: 999px !important;
  padding: 4px 12px !important;
  transition: color 0.15s ease, background 0.15s ease !important;
}

${S} .bili-dyn-action:hover {
  background: var(--bui-accent-soft) !important;
  color: var(--bui-accent) !important;
}

${S} .bili-dyn-action.active {
  color: var(--bui-accent) !important;
  font-weight: 600 !important;
}

${S} .bili-dyn-action svg {
  color: currentColor !important;
}

/* Inline expanded comments inside dynamic cards */
${S} .bili-dyn-item__panel,
${S} .bili-dyn-item__panel .bb-comment,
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
  --line_regular: var(--bui-divider);
  --line_light: var(--bui-divider);
  --brand_pink: var(--bui-accent);
  --Pi5: var(--bui-accent);
  --Lb5: var(--bui-accent);
  background: transparent !important;
}

${S} .bili-dyn-item__panel {
  border-top: 1px solid var(--bui-divider) !important;
}

/* Dark-mode safe modals, emoji pickers, topic/mention panels & popovers on t.bilibili.com */
${S} .bili-modal,
${S} .vui_dialog,
${S} .vui_popover-content,
${S} .bili-dyn-more__menu,
${S} [role="dialog"] {
  background: var(--bui-popover-bg) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} .bili-emoji-picker,
${S} .bili-dyn-emoji,
${S} .bili-dyn-publishing__emoji,
${S} .emoji-panel,
${S} .emoji-box,
${S} .bili-topic-search,
${S} .bili-dyn-topic-panel,
${S} .bili-at-popup,
${S} .bili-dyn-at-panel,
${S} :is(.bili-dyn-publishing, .bili-dyn-item__panel) :is([class*="emoji-picker"], [class*="emoji-panel"], [class*="topic-panel"], [class*="at-panel"]):not(button):not([role="button"]):not([class*="btn"]) {
  background: var(--bui-popover-bg) !important;
  background-color: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

${S} .bili-dyn-item :is(.bili-dyn-more__menu, .vui_popover-content),
${S} .bili-dyn-publishing :is(.vui_popover-content, .bili-dyn-more__menu) {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
`.trim();
}
