export const SEARCH_STYLE_ELEMENT_ID = 'bui-search-styles';

const EXPLICIT_AD_MARKER_SELECTOR =
  '.bili-video-card__info--ad, .bili-video-card__mask--ad, .ad-report, [class*="ad-card"]';
const COMMERCIAL_LINK_SELECTOR =
  'a[href*="cm.bilibili.com"], a[href*="game.bilibili.com"], a[href*="gaoneng.bilibili.com"]';
const REAL_VIDEO_LINK_SELECTOR = 'a[href*="/video/BV"], a[href*="/video/av"]';
const PROTECTED_SEARCH_CONTENT_SELECTOR =
  '.vui_tabs, .search-conditions, .conditions-order, .more-conditions, .video-list, .search-content, .search-all-list, .search-page, .search-nodata, .search-empty, .vui_empty, .media-card, .b-user-info-card, .bili-live-card, .bili-video-card';
const HIDDEN_HEADER_SEED_SELECTOR =
  '.bili-header, .mini-header, .international-header, .search-input, .search-input-wrap, .search-input-container, .search-fixed-header, .search-sticky-header';

function isProtectedOrRootContainer(el: HTMLElement): boolean {
  const tag = el.tagName.toUpperCase();
  if (tag === 'BODY' || tag === 'HTML') return true;
  if (
    el.id === 'app' ||
    el.id === 'i_cecream' ||
    el.classList.contains('search-layout') ||
    el.classList.contains('search-page-wrapper') ||
    el.classList.contains('search-header')
  ) {
    return true;
  }
  return (
    el.matches(PROTECTED_SEARCH_CONTENT_SELECTOR) ||
    Boolean(el.querySelector(PROTECTED_SEARCH_CONTENT_SELECTOR))
  );
}

/**
 * Extracts decoded `?keyword=` query param when on search.bilibili.com;
 * returns null for non-search hosts.
 */
export function extractSearchKeywordFromUrl(urlStr: string): string | null {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return null;
  }
  if (url.hostname.toLowerCase() !== 'search.bilibili.com') {
    return null;
  }
  return url.searchParams.get('keyword') ?? '';
}

/**
 * Marks video result grids (`data-bui-search-grid="true"`) and tags entire commercial/ad
 * grid cell wrappers (`data-bui-search-ad="true"`) so hiding them leaves zero blank grid cells.
 */
export function tagSearchDomStructure(doc: Document = document): void {
  const nextHiddenHeaders = new Set<HTMLElement>();

  // 1. Walk up from hidden native headers & duplicate search-input nodes to collapse dedicated outer wrappers
  const headerSeeds = doc.querySelectorAll<HTMLElement>(HIDDEN_HEADER_SEED_SELECTOR);
  for (const seed of Array.from(headerSeeds)) {
    let highest: HTMLElement | null = null;
    let cur = seed.parentElement;
    while (cur && !isProtectedOrRootContainer(cur)) {
      highest = cur;
      cur = cur.parentElement;
    }
    if (highest) {
      nextHiddenHeaders.add(highest);
    }
  }

  // 2. Collapse empty 64px header-offset spacer divs placed before .search-header / .vui_tabs
  const topContainers = doc.querySelectorAll<HTMLElement>(
    '#i_cecream, .search-layout, .search-header',
  );
  for (const container of Array.from(topContainers)) {
    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (
        child.matches('.search-header, .vui_tabs, .search-content') ||
        child.querySelector(PROTECTED_SEARCH_CONTENT_SELECTOR)
      ) {
        break;
      }
      if (isProtectedOrRootContainer(child)) continue;
      const text = (child.textContent ?? '').trim();
      const hasInteractiveOrMedia = Boolean(
        child.querySelector('img, video, canvas, input, button, a'),
      );
      if (text === '' && !hasInteractiveOrMedia) {
        nextHiddenHeaders.add(child);
      }
    }
  }

  // Diff-sync data-bui-search-hidden-header so early-hydrated empty containers recover cleanly
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>('[data-bui-search-hidden-header]'))) {
    if (!nextHiddenHeaders.has(el)) {
      el.removeAttribute('data-bui-search-hidden-header');
    }
  }
  for (const el of nextHiddenHeaders) {
    if (el.dataset.buiSearchHiddenHeader !== 'true') {
      el.dataset.buiSearchHiddenHeader = 'true';
    }
  }

  const grids = doc.querySelectorAll<HTMLElement>(
    '.search-page-video .video-list, .search-all-list .video-list, .video-list.row, .video-list',
  );
  for (const grid of Array.from(grids)) {
    if (grid.dataset.buiSearchGrid !== 'true') {
      grid.dataset.buiSearchGrid = 'true';
    }
    for (const cell of Array.from(grid.children)) {
      if (!(cell instanceof HTMLElement)) continue;
      const hasExplicitAdMarker = Boolean(cell.querySelector(EXPLICIT_AD_MARKER_SELECTOR));
      const hasCommercialLink = Boolean(cell.querySelector(COMMERCIAL_LINK_SELECTOR));
      const hasRealVideoLink = Boolean(cell.querySelector(REAL_VIDEO_LINK_SELECTOR));
      const isAd = hasExplicitAdMarker || (hasCommercialLink && !hasRealVideoLink);
      if (isAd) {
        if (cell.dataset.buiSearchAd !== 'true') {
          cell.dataset.buiSearchAd = 'true';
        }
      } else if (cell.hasAttribute('data-bui-search-ad')) {
        cell.removeAttribute('data-bui-search-ad');
      }
    }
  }

  // Also catch standalone commercial banner sections inside .search-all-list
  const PROTECTED_RESULT_SECTION_SELECTOR =
    '.video-list, .media-card, .b-user-info-card, .bili-live-card';
  const topSections = doc.querySelectorAll<HTMLElement>('.search-all-list > *');
  for (const section of Array.from(topSections)) {
    if (
      section.matches(PROTECTED_RESULT_SECTION_SELECTOR) ||
      section.querySelector(PROTECTED_RESULT_SECTION_SELECTOR) !== null
    ) {
      if (section.hasAttribute('data-bui-search-ad')) {
        section.removeAttribute('data-bui-search-ad');
      }
      continue;
    }
    const isAdSection = Boolean(
      section.querySelector(EXPLICIT_AD_MARKER_SELECTOR) ||
        section.querySelector(COMMERCIAL_LINK_SELECTOR),
    );
    if (isAdSection) {
      if (section.dataset.buiSearchAd !== 'true') {
        section.dataset.buiSearchAd = 'true';
      }
    } else if (section.hasAttribute('data-bui-search-ad')) {
      section.removeAttribute('data-bui-search-ad');
    }
  }
}

/**
 * Removes injected search structural data attributes without touching native-peek flags or style element.
 */
export function clearSearchDomTags(doc: Document = document): void {
  const tagged = doc.querySelectorAll<HTMLElement>(
    '[data-bui-search-grid], [data-bui-search-ad], [data-bui-search-hidden-header]',
  );
  for (const el of Array.from(tagged)) {
    el.removeAttribute('data-bui-search-grid');
    el.removeAttribute('data-bui-search-ad');
    el.removeAttribute('data-bui-search-hidden-header');
  }
}

/**
 * Removes all injected search styles and structural data attributes.
 */
export function untagSearchDomStructure(doc: Document = document): void {
  const ownedPeek = doc.documentElement.hasAttribute('data-bui-search-native');
  doc.documentElement.removeAttribute('data-bui-search-native');
  if (ownedPeek) {
    doc.documentElement.removeAttribute('data-bui-native-peek');
  }
  doc.getElementById(SEARCH_STYLE_ELEMENT_ID)?.remove();
  clearSearchDomTags(doc);
}

/**
 * Generates scoped CSS for Search Page (search.bilibili.com/*).
 * Preserves .search-header (so .vui_tabs and .search-conditions stay intact) while hiding
 * the duplicate native .search-input bar.
 */
export function buildSearchStyleCss(): string {
  const S = 'html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"])';

  return `
/* ===== GLOBAL SEARCH CANVAS & WIDTH ALIGNMENT ===== */
${S} #app,
${S} #i_cecream,
${S} .search-layout,
${S} .search-page-wrapper,
${S} .search-header,
${S} .search-content,
${S} .search-all-list,
${S} .search-page-video {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1);
}

${S} #i_cecream,
${S} .search-layout,
${S} .search-page-wrapper {
  padding-top: 0 !important;
  margin-top: 0 !important;
}

${S} .search-layout,
${S} .search-header,
${S} .search-content,
${S} .search-page-wrapper,
${S} .i_wrapper {
  width: 100% !important;
  max-width: var(--bui-container-max, 2560px) !important;
  margin-left: auto !important;
  margin-right: auto !important;
  padding-left: var(--bui-page-gutter, clamp(20px, 2.8vw, 56px)) !important;
  padding-right: var(--bui-page-gutter, clamp(20px, 2.8vw, 56px)) !important;
  box-sizing: border-box !important;
}

@media (max-width: 820px) {
  ${S} .search-layout,
  ${S} .search-header,
  ${S} .search-content,
  ${S} .search-page-wrapper,
  ${S} .i_wrapper {
    padding-left: 12px !important;
    padding-right: 12px !important;
  }
}

${S} .search-layout .search-header,
${S} .search-layout .search-content,
${S} .search-layout .search-page-wrapper,
${S} .search-layout .search-page,
${S} .search-layout .search-all-list,
${S} .search-layout .search-page-video,
${S} .search-layout .i_wrapper:not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions),
${S} .search-header .i_wrapper:not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions),
${S} .search-content .search-page-wrapper,
${S} .search-content .i_wrapper:not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions),
${S} .search-page-wrapper .i_wrapper:not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions),
${S} .search-page .i_wrapper:not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions) {
  width: 100% !important;
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
}

/* ===== 1. HIDE DUPLICATE NATIVE SEARCH INPUT & ADS (NEVER HIDE .search-header) ===== */
${S} .search-input,
${S} .search-input-wrap,
${S} .search-input-container,
${S} .search-center,
${S} .search-fixed-header,
${S} .search-sticky-header,
${S} #bili-header-container,
${S} .bili-header-container,
${S} .bili-header-placeholder,
${S} .palette-button-wrap,
${S} .side-buttons,
${S} .ad-report,
${S} [data-bui-search-hidden-header="true"],
${S} [data-bui-search-ad="true"] {
  display: none !important;
}

${S} .search-header {
  padding-top: 4px !important;
  margin-top: 0 !important;
  border-bottom: none !important;
}

/* ===== 2. TWO ROWS OF FROSTED FILTER CAPSULES (CATEGORY + SORT/DURATION/DATE) ===== */
${S} .vui_tabs,
${S} .search-layout .vui_tabs,
${S} .search-header .vui_tabs {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 8px 20px !important;
  margin-bottom: 10px !important;
  box-sizing: border-box !important;
}

${S} .vui_tabs--nav {
  border-bottom: none !important;
}

${S} .vui_tabs--nav-item,
${S} .vui_tabs--nav-text {
  color: var(--bui-text-2) !important;
}

${S} .vui_tabs--nav-item:hover .vui_tabs--nav-text {
  color: var(--bui-text-1) !important;
}

${S} .vui_tabs--nav-item-active .vui_tabs--nav-text {
  color: var(--bui-accent) !important;
  font-weight: 700 !important;
}

${S} .vui_tabs--nav-slider {
  background-color: var(--bui-accent) !important;
}

${S} .search-conditions,
${S} .search-layout .search-conditions,
${S} .search-header .search-conditions,
${S} .conditions-order,
${S} .search-layout .conditions-order,
${S} .search-header .conditions-order,
${S} .more-conditions,
${S} .search-layout .more-conditions,
${S} .search-header .more-conditions {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 10px 20px !important;
  margin-bottom: 16px !important;
  box-sizing: border-box !important;
}

${S} .search-conditions .conditions-order,
${S} .search-layout .search-conditions .conditions-order,
${S} .search-header .search-conditions .conditions-order,
${S} .search-conditions .more-conditions,
${S} .search-layout .search-conditions .more-conditions,
${S} .search-header .search-conditions .more-conditions {
  background: transparent !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  border: none !important;
  box-shadow: none !important;
  padding: 3px 0 !important;
  margin: 0 !important;
  width: 100% !important;
}

${S} .vui_button--tab {
  background: transparent !important;
  border-radius: 999px !important;
  color: var(--bui-text-2) !important;
  border: 1px solid transparent !important;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease !important;
}

${S} .vui_button--tab:hover {
  background: var(--bui-btn-secondary-bg) !important;
  color: var(--bui-text-1) !important;
}

${S} .vui_button--tab.vui_button--active,
${S} .vui_button--active {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  font-weight: 600 !important;
}

/* ===== 3. 4 / 5 / 6-COL FROSTED RESULT GRID ===== */
${S} [data-bui-search-grid="true"],
${S} .video-list {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 18px !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
}

@media (min-width: 1600px) {
  ${S} [data-bui-search-grid="true"],
  ${S} .video-list {
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  }
}

@media (min-width: 2160px) {
  ${S} [data-bui-search-grid="true"],
  ${S} .video-list {
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
    gap: 20px !important;
  }
}

@media (max-width: 1199px) {
  ${S} [data-bui-search-grid="true"],
  ${S} .video-list {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
}

@media (max-width: 820px) {
  ${S} [data-bui-search-grid="true"],
  ${S} .video-list {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 12px !important;
  }
}

@media (max-width: 540px) {
  ${S} [data-bui-search-grid="true"],
  ${S} .video-list {
    grid-template-columns: 1fr !important;
  }
}

${S} [data-bui-search-grid="true"] > *,
${S} .video-list > * {
  width: auto !important;
  max-width: none !important;
  flex: none !important;
  margin: 0 !important;
  padding: 0 !important;
}

${S} .bili-video-card__skeleton.hide,
${S} .bili-video-card:has(.bili-video-card__wrap, .bili-video-card__image, .bili-video-card__cover, .bili-video-card__info) .bili-video-card__skeleton {
  display: none !important;
}

${S} #i_cecream .bili-video-card,
${S} .search-layout .bili-video-card,
${S} .bili-video-card {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 8px !important;
  overflow: hidden !important;
  min-height: 0 !important;
  height: 100% !important;
  display: flex !important;
  flex-direction: column !important;
  box-sizing: border-box !important;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease !important;
  content-visibility: auto;
  contain-intrinsic-size: 0 268px;
}

${S} #i_cecream .bili-video-card:hover,
${S} .search-layout .bili-video-card:hover,
${S} .bili-video-card:hover {
  transform: translateY(-3px) !important;
  border-color: var(--bui-accent-border) !important;
}

${S} #i_cecream .bili-video-card .bili-video-card__wrap,
${S} .bili-video-card .bili-video-card__wrap,
${S} .bili-video-card .__scale-wrap:not(.bili-video-card__image):not(.bili-video-card__image *):not(.bili-video-card__image--wrap):not(.bili-video-card__image--wrap *):not(.bili-video-card__cover):not(.bili-video-card__cover *) {
  background: transparent !important;
  background-color: transparent !important;
  margin: 0 !important;
  padding: 0 !important;
  position: relative !important;
  top: auto !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  width: 100% !important;
  height: auto !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
  border: none !important;
  box-shadow: none !important;
}

${S} #i_cecream .bili-video-card .bili-video-card__info,
${S} .bili-video-card .bili-video-card__info {
  padding: 9px 4px 4px !important;
  margin: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
  background: transparent !important;
}

${S} #i_cecream .bili-video-card .bili-video-card__info--right,
${S} .bili-video-card .bili-video-card__info--right {
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
}

${S} .bili-video-card__image,
${S} .bili-video-card__image--wrap,
${S} .bili-video-card__cover:not(.bili-video-card__image *):not(.bili-video-card__image--wrap *) {
  border-radius: 11px !important;
  overflow: hidden !important;
  position: relative !important;
  flex-shrink: 0 !important;
}

${S} .bili-video-card__cover {
  border-radius: 11px !important;
  overflow: hidden !important;
}

${S} .bili-video-card__info--tit,
${S} .bili-video-card__info--tit a {
  color: var(--bui-text-1) !important;
  font-size: 13.5px !important;
  font-weight: 600 !important;
  line-height: 1.42 !important;
  height: auto !important;
}

${S} .bili-video-card__info--tit a:hover {
  color: var(--bui-accent) !important;
}

${S} .bili-video-card__info--bottom,
${S} .bili-video-card__info--author,
${S} .bili-video-card__info--date {
  color: var(--bui-text-3) !important;
  font-size: 12px !important;
}

${S} .bili-video-card__info--bottom {
  margin-top: auto !important;
  padding-top: 7px !important;
}

/* Dark-mode safe OKLCH keyword highlighting */
${S} em.keyword {
  color: var(--bui-accent) !important;
  font-style: normal !important;
  font-weight: 700 !important;
}

/* Non-video cards (Bangumi/Media, Users, Live) */
${S} #i_cecream .media-card,
${S} #i_cecream .b-user-info-card,
${S} #i_cecream .bili-live-card,
${S} .media-card,
${S} .b-user-info-card,
${S} .bili-live-card {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 16px !important;
  box-sizing: border-box !important;
  color: var(--bui-text-1) !important;
}

${S} .media-card-content-head-title,
${S} .b-user-info-card h2 {
  color: var(--bui-text-1) !important;
}

${S} .media-card :is([class*="desc"], [class*="info"], [class*="meta"]):not(a):not([class*="title"]),
${S} .b-user-info-card :is(p, [class*="desc"], [class*="stats"]),
${S} .search-nodata,
${S} .search-empty,
${S} .vui_empty {
  color: var(--bui-text-2) !important;
}

${S} #i_cecream :is(.media-card, .b-user-info-card) .bili-video-card,
${S} .search-layout :is(.media-card, .b-user-info-card) .bili-video-card,
${S} :is(.media-card, .b-user-info-card) .bili-video-card {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

/* Pagination Pills */
${S} .vui_pagenation--btns .vui_button {
  background: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  border-radius: 10px !important;
  color: var(--bui-text-1) !important;
}

${S} .vui_pagenation--btns .vui_button--active {
  background: var(--bui-accent) !important;
  border-color: var(--bui-accent) !important;
  color: var(--bui-accent-fg) !important;
}

/* Delegated hover inline preview overlay on Search video cards */
.bui-search-preview-video {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  z-index: 6 !important;
  pointer-events: none !important;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.bui-search-preview-video.is-playing {
  opacity: 1;
}

.bui-search-preview-bar {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  height: 3px !important;
  background: rgba(255, 255, 255, 0.22) !important;
  z-index: 7 !important;
  pointer-events: none !important;
}

.bui-search-preview-fill {
  height: 100% !important;
  width: 0%;
  background: var(--bui-accent) !important;
  transition: width 0.2s linear;
}
`.trim();
}
