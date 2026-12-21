export const MOMENTS_STYLE_ELEMENT_ID = 'bui-moments-styles';
export const MOMENTS_COMMENTS_SHADOW_ATTR = 'data-bui-moments-comments-shadow';

const VIDEO_DYNAMIC_SELECTOR =
  '.bili-dyn-card-video, .bili-dyn-card-pgc, a[href*="/video/"], a[href*="/bangumi/play/"]';
const AD_DYNAMIC_SELECTOR =
  '.bili-dyn-ads, [class*="dyn-ad"], a[href*="cm.bilibili.com"], .bili-dyn-item__ornament--ad';

const MOMENTS_COMMENTS_SHADOW_CSS = `
:host {
  background: transparent !important;
}
bili-comments-notice,
#notice,
.activity-notice,
[class*="activity-notice"] {
  display: none !important;
}
`.trim();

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

  const commentHosts = doc.querySelectorAll<HTMLElement>('bili-comments');
  for (const host of Array.from(commentHosts)) {
    const shadow = host.shadowRoot;
    if (!shadow) continue;
    if (!shadow.querySelector(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}="true"]`)) {
      const style = doc.createElement('style');
      style.setAttribute(MOMENTS_COMMENTS_SHADOW_ATTR, 'true');
      style.textContent = MOMENTS_COMMENTS_SHADOW_CSS;
      shadow.appendChild(style);
    }
  }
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
  const commentHosts = doc.querySelectorAll<HTMLElement>('bili-comments');
  for (const host of Array.from(commentHosts)) {
    host.shadowRoot?.querySelector(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}]`)?.remove();
  }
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
}

${S} .bili-dyn-up-list__item__name {
  color: var(--bui-text-2) !important;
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
${S} .bili-dyn-item {
  background: var(--bui-glass-bg) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  margin-bottom: 14px !important;
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-title__text:not(.bili-dyn-title__text--vip) {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-time {
  color: var(--bui-text-3) !important;
}

${S} .bili-rich-text__content,
${S} .bili-dyn-content {
  color: var(--bui-text-1) !important;
}

${S} .bili-rich-text-topic,
${S} .bili-rich-text-module.at,
${S} .bili-rich-text-link {
  color: var(--bui-accent) !important;
}

/* Nested forwarded quotes & embedded cards (ZERO nested backdrop-filter) */
${S} .bili-dyn-content__orig.reference,
${S} .bili-dyn-quote {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  padding: 12px 14px !important;
}

${S} .bili-dyn-card-video,
${S} .bili-dyn-card-pgc,
${S} .bili-dyn-card-article,
${S} .bili-dyn-card-music,
${S} .bili-dyn-card-common,
${S} .bili-dyn-card-live,
${S} .bili-dyn-card-opus {
  background: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  overflow: hidden !important;
}

${S} .bili-dyn-card-video__title,
${S} .bili-dyn-card-pgc__title,
${S} .bili-dyn-card-article__title {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-card-video__desc,
${S} .bili-dyn-card-video__stat,
${S} .bili-dyn-card-pgc__desc {
  color: var(--bui-text-2) !important;
}

${S} .bili-album__preview,
${S} .bili-album__preview__picture,
${S} .bili-dyn-gallery {
  border-radius: 12px !important;
  overflow: hidden !important;
}

${S} .bili-dyn-action,
${S} .bili-dyn-item__footer {
  color: var(--bui-text-2) !important;
}

${S} .bili-dyn-action:hover,
${S} .bili-dyn-action.active {
  color: var(--bui-accent) !important;
}

/* Inline expanded comments inside dynamic cards */
${S} .bili-dyn-item__panel,
${S} .bili-dyn-item__panel .bb-comment,
${S} bili-comments {
  --bg1: transparent;
  --bg2: var(--bui-btn-secondary-bg);
  --bg3: var(--bui-glass-bg-elevated);
  --bg1_float: var(--bui-glass-bg-elevated);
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

/* Dark-mode safe modals & popovers on t.bilibili.com */
${S} .bili-modal,
${S} .vui_dialog,
${S} .vui_popover-content,
${S} .bili-dyn-more__menu,
${S} [role="dialog"] {
  background: var(--bui-glass-bg-elevated) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}
${S} .bili-dyn-item :is(.bili-dyn-more__menu, .vui_popover-content) {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
`.trim();
}
