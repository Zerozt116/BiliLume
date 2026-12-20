export const SPACE_STYLE_ELEMENT_ID = 'bui-space-styles';

const SPACE_TAG_ATTRS = [
  'data-bui-space-banner',
  'data-bui-space-hero',
  'data-bui-space-navbar',
  'data-bui-space-grid',
  'data-bui-space-btn',
] as const;

const SECONDARY_BTN_LABEL_RE =
  /^(视角|访客视角|视角切换|换肤|个性装扮|装扮|空间设置|发消息|已关注|互相关注|特别关注|更多)$/;
const VIEW_MODE_LABEL_RE = /^(视角|访客视角)\s*[：:]\s*\S+/;
const PRIMARY_BTN_LABEL_RE = /^(\+?\s*关注|充电|为TA充电)$/;
const CONTENT_EXCLUDE_SELECTOR =
  '.space-main, #page-index, #page-video, #page-fav, #page-series-index, [data-bui-space-navbar="true"], [data-bui-space-grid="true"], .bili-video-card, .bili-dyn-item, .nav-bar, #navigator';

function isSecondaryButtonLabel(text: string): boolean {
  if (!text || text.length > 16) return false;
  return SECONDARY_BTN_LABEL_RE.test(text) || VIEW_MODE_LABEL_RE.test(text);
}

function countControlChildren(el: HTMLElement): number {
  let count = 0;
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toUpperCase();
    if (tag === 'DIV' || tag === 'BUTTON' || tag === 'A') count++;
  }
  return count;
}

function isUnsafeButtonContainer(el: HTMLElement, root: HTMLElement): boolean {
  if (el === root || el.id === 'app' || el.tagName === 'BODY' || el.tagName === 'HTML') return true;
  if (
    el.dataset.buiSpaceHero === 'true' ||
    el.dataset.buiSpaceNavbar === 'true' ||
    el.dataset.buiSpaceBanner === 'true'
  ) {
    return true;
  }
  if (el.querySelector('.bili-avatar, .h-avatar, .nav-bar, #navigator, .space-main')) return true;
  return false;
}

function unwrapSingleVisualButton(el: HTMLElement): HTMLElement {
  let target = el;
  for (let depth = 0; depth < 2; depth++) {
    if (
      target.tagName !== 'BUTTON' &&
      target.tagName !== 'A' &&
      target.children.length === 1 &&
      target.firstElementChild instanceof HTMLElement
    ) {
      const child = target.firstElementChild;
      if (child.tagName === 'SVG' || child.tagName === 'svg' || child.tagName === 'SPAN' || child.tagName === 'I') {
        break;
      }
      target = child;
    } else {
      break;
    }
  }
  return target;
}

function tagSpaceHeaderButtons(root: HTMLElement): void {
  // 1. Label-based tagging across all Space top-header elements (excluding main content & navbar)
  const nodes = root.querySelectorAll<HTMLElement>('button, a, div, span');
  for (const node of nodes) {
    if (isUnsafeButtonContainer(node, root)) continue;
    if (node.closest(CONTENT_EXCLUDE_SELECTOR)) continue;
    // Only evaluate elements without nested block/button children so toolbars are never tagged
    if (node.querySelector('button, a, div')) continue;

    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!isSecondaryButtonLabel(text)) continue;

    let pill = node;
    while (
      pill.parentElement &&
      !isUnsafeButtonContainer(pill.parentElement, root) &&
      !pill.parentElement.closest(CONTENT_EXCLUDE_SELECTOR) &&
      (pill.parentElement.textContent ?? '').replace(/\s+/g, ' ').trim() === text
    ) {
      const parent = pill.parentElement;
      // Stop before multi-button toolbars (e.g. [视角：我自己 ∨] + icon-only [👕])
      if (countControlChildren(parent) >= 2) break;
      // Stop before 1-child popover wrappers once we already reached a div/button/a pill box
      if (
        parent.children.length === 1 &&
        (pill.tagName === 'DIV' || pill.tagName === 'BUTTON' || pill.tagName === 'A')
      ) {
        break;
      }
      pill = parent;
    }

    if (!pill.closest('[data-bui-space-btn]')) {
      pill.dataset.buiSpaceBtn = 'secondary';
    }
  }

  // 2. Action-row sibling tagging (catches icon-only T-shirt [👕] next to 视角：我自己 AND "..." next to 发消息)
  const anchorSeeds = new Set<HTMLElement>();
  root
    .querySelectorAll<HTMLElement>(
      'a[href*="message.bilibili.com"], [data-bui-space-btn="secondary"], .upinfo-btn-panel, .h-action',
    )
    .forEach((el) => {
      if (!el.closest(CONTENT_EXCLUDE_SELECTOR)) anchorSeeds.add(el);
    });

  for (const seed of anchorSeeds) {
    let row: HTMLElement | null =
      seed.classList.contains('upinfo-btn-panel') || seed.classList.contains('h-action')
        ? seed
        : seed.parentElement;

    while (row && row.children.length === 1 && !isUnsafeButtonContainer(row, root)) {
      row = row.parentElement;
    }
    if (!row || isUnsafeButtonContainer(row, root)) continue;
    if (row.closest(CONTENT_EXCLUDE_SELECTOR)) continue;
    if (row.children.length < 2 || row.children.length > 6) continue;

    const rowText = (row.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!/(关注|发消息|充电|视角|换肤)/.test(rowText)) continue;

    for (const rawChild of Array.from(row.children)) {
      if (!(rawChild instanceof HTMLElement)) continue;
      if (isUnsafeButtonContainer(rawChild, root)) continue;
      const btn = unwrapSingleVisualButton(rawChild);
      if (btn.closest('[data-bui-space-btn]') && !btn.dataset.buiSpaceBtn) continue;

      const btnText = (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
      const cls = btn.className || '';
      const isPrimary =
        (PRIMARY_BTN_LABEL_RE.test(btnText) ||
          /h-follow|vui_button--primary|vui_button--pink|vui_button--blue/.test(String(cls))) &&
        !/(已关注|互相关注|特别关注)/.test(btnText);

      if (isPrimary) {
        btn.dataset.buiSpaceBtn = 'primary';
      } else if (btnText.length <= 16 || btn.querySelector('svg, i')) {
        btn.dataset.buiSpaceBtn = 'secondary';
      }
    }
  }
}

export function extractBvidFromUrl(href: string): string | null {
  if (!href) return null;
  const match = href.match(/\/video\/(BV[0-9A-Za-z]+)/);
  return match?.[1] ?? null;
}

/**
 * Non-invasively tags Bilibili Space DOM containers (both new VUI Space and legacy Space)
 * with semantic data-bui-space-* attributes. Never moves, clones, or reparents Vue nodes.
 */
export function tagSpaceDomStructure(doc: Document): void {
  const root = doc.getElementById('app') ?? doc.body;
  if (!root) return;

  // 1. Oversized top decorative banner
  const bannerCandidates = root.querySelectorAll<HTMLElement>(
    '.top-img, .header-banner, [class*="space-banner"], [class*="header-img"], .h-inner',
  );
  for (const el of bannerCandidates) {
    if (el.dataset.buiSpaceBanner !== 'true') {
      el.dataset.buiSpaceBanner = 'true';
    }
  }

  // 2. Profile Hero Card (new VUI .upinfo / legacy .h / structural ancestor walk from avatar)
  let hero = root.querySelector<HTMLElement>(
    '.upinfo, [class*="upinfo-wrapper"], [class*="header-upinfo"], .h',
  );
  if (!hero) {
    const avatar = root.querySelector<HTMLElement>('.bili-avatar, .h-avatar');
    let cur = avatar?.parentElement ?? null;
    while (cur && cur !== root && cur !== doc.body && cur !== doc.documentElement) {
      if (
        cur.querySelector('.nav-bar, #navigator, .vui_tabs, .space-main, .bili-video-card')
      ) {
        break;
      }
      hero = cur;
      cur = cur.parentElement;
    }
  }
  if (hero && hero.dataset.buiSpaceHero !== 'true') {
    hero.dataset.buiSpaceHero = 'true';
  }

  // 2b. Tag header utility & UP action buttons (视角：我自己 / T-shirt 换肤 / 发消息 / 更多 ...)
  tagSpaceHeaderButtons(root);

  // 3. Space Navigation & Stats Bar (new .nav-bar / .vui_tabs / legacy #navigator)
  const navbar =
    root.querySelector<HTMLElement>('.nav-bar, #navigator, [class*="space-nav"]') ??
    root.querySelector<HTMLElement>('.vui_tabs')?.closest<HTMLElement>('nav, header, div');
  if (navbar && navbar.dataset.buiSpaceNavbar !== 'true') {
    navbar.dataset.buiSpaceNavbar = 'true';
  }

  // 4. Video Grids (any parent container holding >= 2 .bili-video-card or .small-item cards)
  const cardEls = root.querySelectorAll<HTMLElement>('.bili-video-card, .small-item');
  const parentCounts = new Map<HTMLElement, number>();
  for (const card of cardEls) {
    const parent = card.parentElement;
    if (!parent) continue;
    parentCounts.set(parent, (parentCounts.get(parent) ?? 0) + 1);
  }
  for (const [parent, count] of parentCounts.entries()) {
    if (count >= 2 && parent.dataset.buiSpaceGrid !== 'true') {
      parent.dataset.buiSpaceGrid = 'true';
    }
  }
}

export function untagSpaceDomStructure(doc: Document): void {
  doc.documentElement.removeAttribute('data-bui-space-native');
  doc.getElementById(SPACE_STYLE_ELEMENT_ID)?.remove();

  for (const attr of SPACE_TAG_ATTRS) {
    doc.querySelectorAll(`[${attr}]`).forEach((el) => {
      el.removeAttribute(attr);
    });
  }
}

/**
 * Generates scoped CSS for space.bilibili.com compact frosted-glass layout,
 * sticky 68px navbar offset, 4/5-column video grid, and dark-mode modal/popover fixes.
 */
export function buildSpaceStyleCss(): string {
  const S = 'html[data-bui-active="true"][data-bui-page="space"]:not([data-bui-space-native="true"])';

  return `
/* ===== GLOBAL SPACE CANVAS & WIDTH ALIGNMENT ===== */
${S},
${S} body {
  overflow-x: clip !important;
  overflow-y: auto !important;
}

${S} #app,
${S} .s-space,
${S} .space-main,
${S} .space-theme,
${S} .wrapper {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1) !important;
}

${S} .space-main,
${S} .wrapper,
${S} #page-index,
${S} #page-video,
${S} #page-fav,
${S} #page-series-index {
  width: 100% !important;
  max-width: 1480px !important;
  margin-left: auto !important;
  margin-right: auto !important;
  padding-left: 20px !important;
  padding-right: 20px !important;
  box-sizing: border-box !important;
}

@media (min-width: 1720px) {
  ${S} .space-main,
  ${S} .wrapper,
  ${S} [data-bui-space-hero="true"],
  ${S} [data-bui-space-navbar="true"] {
    max-width: 1740px !important;
  }
}

/* ===== 1. COMPACT HORIZONTAL FROSTED PROFILE HERO CARD ===== */
${S} [data-bui-space-banner="true"] {
  height: auto !important;
  min-height: 0 !important;
  max-height: 112px !important;
  overflow: visible !important;
  border-radius: 18px !important;
  background-image: none !important;
  background: transparent !important;
}

${S} [data-bui-space-hero="true"] {
  position: relative !important;
  width: calc(100% - 40px) !important;
  max-width: 1440px !important;
  margin: 12px auto 12px !important;
  padding: 16px 22px !important;
  min-height: 0 !important;
  height: auto !important;
  border-radius: 18px !important;
  background: var(--bui-glass-bg) !important;
  background-image: none !important;
  backdrop-filter: blur(var(--bui-glass-blur)) !important;
  -webkit-backdrop-filter: blur(var(--bui-glass-blur)) !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  color: var(--bui-text-1) !important;
  box-sizing: border-box !important;
}

${S} [data-bui-space-hero="true"] .h-gradient {
  display: none !important;
}

${S} [data-bui-space-hero="true"] .h-user,
${S} [data-bui-space-hero="true"] .upinfo-main,
${S} [data-bui-space-hero="true"] .upinfo-detail {
  position: static !important;
  color: var(--bui-text-1) !important;
}

${S} [data-bui-space-hero="true"] #h-name,
${S} [data-bui-space-hero="true"] .nickname,
${S} [data-bui-space-hero="true"] [class*="nick"],
${S} [data-bui-space-hero="true"] [class*="uname"] {
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  text-shadow: none !important;
}

/* Override Bilibili's hardcoded white banner-overlay text on personal bio / signature & editable inputs */
${S} #h-sign,
${S} .h-sign,
${S} input#h-sign,
${S} [data-bui-space-hero="true"] input,
${S} [data-bui-space-hero="true"] textarea,
${S} [data-bui-space-hero="true"] [class*="sign"],
${S} [data-bui-space-hero="true"] [class*="sign"] *,
${S} [data-bui-space-hero="true"] [class*="desc"],
${S} [data-bui-space-hero="true"] [class*="desc"] *,
${S} [data-bui-space-hero="true"] .pure-text,
${S} [data-bui-space-hero="true"] [class*="bio"],
${S} [data-bui-space-hero="true"] [class*="intro"],
${S} [class*="upinfo"] [class*="sign"],
${S} [class*="upinfo"] [class*="sign"] *,
${S} [class*="upinfo"] [class*="desc"],
${S} [class*="upinfo"] [class*="desc"] *,
${S} [class*="header"] [class*="sign"],
${S} [class*="header"] [class*="sign"] *,
${S} [class*="header"] [class*="desc"],
${S} [class*="header"] [class*="desc"] * {
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  text-shadow: none !important;
}

${S} #h-sign::placeholder,
${S} [data-bui-space-hero="true"] input::placeholder,
${S} [data-bui-space-hero="true"] textarea::placeholder {
  color: var(--bui-text-3) !important;
  -webkit-text-fill-color: var(--bui-text-3) !important;
  opacity: 1 !important;
}

${S} #h-sign:hover,
${S} #h-sign:focus,
${S} [data-bui-space-hero="true"] input:hover,
${S} [data-bui-space-hero="true"] input:focus {
  background: rgba(128, 128, 128, 0.1) !important;
  border-color: var(--bui-accent-border) !important;
  border-radius: 8px !important;
}

/* High-contrast secondary / ghost action buttons ("视角：我自己", 换肤图标, "发消息", "已关注", "更多 ...") */
${S} [data-bui-space-btn="secondary"],
${S} a[href*="message.bilibili.com"],
${S} .h-message,
${S} .h-unfollow,
${S} .h-f-btn:not(.h-follow):not([class*="charge"]),
${S} [data-bui-space-hero="true"] .vui_button:not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue),
${S} [data-bui-space-hero="true"] [class*="message-btn"],
${S} [data-bui-space-hero="true"] [class*="msg-btn"],
${S} [data-bui-space-hero="true"] [class*="followed"],
${S} [data-bui-space-hero="true"] [class*="more-btn"],
${S} [data-bui-space-hero="true"] [class*="more_btn"],
${S} [data-bui-space-hero="true"] button:not([class*="primary"]):not([class*="pink"]):not([class*="blue"]):not([class*="charge"]):not([class*="follow"]),
${S} [class*="upinfo"] .vui_button:not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue) {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  background-image: none !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  text-shadow: none !important;
  opacity: 1 !important;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease !important;
}

${S} [data-bui-space-btn="secondary"] *,
${S} a[href*="message.bilibili.com"] *,
${S} .h-message *,
${S} .h-unfollow *,
${S} [data-bui-space-hero="true"] .vui_button:not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue) *,
${S} [data-bui-space-hero="true"] [class*="message-btn"] *,
${S} [data-bui-space-hero="true"] [class*="msg-btn"] *,
${S} [data-bui-space-hero="true"] [class*="followed"] * {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  text-shadow: none !important;
}

/* Stroke-safe & fill-safe SVG overrides (preserves hollow outline T-shirt & chevron icons) */
${S} [data-bui-space-btn="secondary"] svg,
${S} a[href*="message.bilibili.com"] svg,
${S} [data-bui-space-hero="true"] [class*="more"] svg {
  color: currentColor !important;
  opacity: 1 !important;
}

${S} [data-bui-space-btn="secondary"] svg [fill]:not([fill="none"]),
${S} [data-bui-space-btn="secondary"] svg:not([fill="none"]) path:not([fill="none"]):not([stroke]),
${S} [data-bui-space-btn="secondary"] svg:not([fill="none"]) circle:not([fill="none"]):not([stroke]),
${S} a[href*="message.bilibili.com"] svg [fill]:not([fill="none"]),
${S} [data-bui-space-hero="true"] [class*="more"] svg [fill]:not([fill="none"]) {
  fill: currentColor !important;
}

${S} [data-bui-space-btn="secondary"] svg [stroke]:not([stroke="none"]),
${S} [data-bui-space-btn="secondary"] svg[fill="none"] path:not([stroke="none"]),
${S} [data-bui-space-btn="secondary"] svg[fill="none"] polyline,
${S} [data-bui-space-btn="secondary"] svg[fill="none"] line,
${S} a[href*="message.bilibili.com"] svg [stroke]:not([stroke="none"]) {
  stroke: currentColor !important;
}

${S} [data-bui-space-btn="secondary"]:hover,
${S} a[href*="message.bilibili.com"]:hover,
${S} .h-message:hover,
${S} .h-unfollow:hover,
${S} .h-f-btn:not(.h-follow):not([class*="charge"]):hover,
${S} [data-bui-space-hero="true"] .vui_button:not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue):hover,
${S} [data-bui-space-hero="true"] [class*="message-btn"]:hover,
${S} [data-bui-space-hero="true"] [class*="msg-btn"]:hover,
${S} [data-bui-space-hero="true"] [class*="followed"]:hover {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

/* Primary follow button synced with user's custom theme color */
${S} [data-bui-space-btn="primary"],
${S} .h-follow,
${S} [data-bui-space-hero="true"] .vui_button--primary,
${S} [data-bui-space-hero="true"] .vui_button--pink,
${S} [data-bui-space-hero="true"] .vui_button--blue {
  background: var(--bui-accent) !important;
  border-color: var(--bui-accent) !important;
  color: var(--bui-accent-fg) !important;
  -webkit-text-fill-color: var(--bui-accent-fg) !important;
}

${S} [data-bui-space-hero="true"] [class*="verify"],
${S} [data-bui-space-hero="true"] [class*="official"],
${S} [data-bui-space-hero="true"] [class*="ip"],
${S} [data-bui-space-hero="true"] [class*="uid"] {
  color: var(--bui-text-2) !important;
  text-shadow: none !important;
}

/* ===== 2. STICKY CAPSULE SPACE NAVBAR (OFFSET BELOW TOP CAPSULE) ===== */
${S} [data-bui-space-navbar="true"] {
  position: sticky !important;
  top: 68px !important;
  z-index: 40 !important;
  width: calc(100% - 40px) !important;
  max-width: 1440px !important;
  margin: 0 auto 16px !important;
  padding: 6px 16px !important;
  border-radius: 999px !important;
  background: var(--bui-glass-bg-elevated) !important;
  backdrop-filter: blur(var(--bui-glass-blur)) !important;
  -webkit-backdrop-filter: blur(var(--bui-glass-blur)) !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  box-sizing: border-box !important;
}

${S} [data-bui-space-navbar="true"] .n-inner,
${S} [data-bui-space-navbar="true"] .vui_tabs {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

${S} [data-bui-space-navbar="true"] a,
${S} [data-bui-space-navbar="true"] .nav-tab__item,
${S} [data-bui-space-navbar="true"] .vui_tabs--nav-item {
  color: var(--bui-text-2) !important;
}

${S} [data-bui-space-navbar="true"] .active,
${S} [data-bui-space-navbar="true"] .vui_tabs--nav-item-active {
  color: var(--bui-accent) !important;
}

${S} [data-bui-space-navbar="true"] .n-cursor,
${S} [data-bui-space-navbar="true"] .vui_tabs--nav-slider {
  background-color: var(--bui-accent) !important;
}

/* ===== 3. FIRST-SCREEN 4/5-COLUMN FROSTED VIDEO GRID ===== */
${S} [data-bui-space-grid="true"] {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 18px !important;
  width: 100% !important;
  padding: 4px 0 24px !important;
}

@media (min-width: 1720px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  }
}

@media (max-width: 1180px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
}

@media (max-width: 820px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 12px !important;
  }
}

${S} [data-bui-space-grid="true"] > .bili-video-card,
${S} [data-bui-space-grid="true"] > .small-item {
  width: 100% !important;
  margin: 0 !important;
  padding: 8px !important;
  border-radius: 16px !important;
  background: var(--bui-glass-bg) !important;
  backdrop-filter: blur(var(--bui-glass-blur)) !important;
  -webkit-backdrop-filter: blur(var(--bui-glass-blur)) !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  box-sizing: border-box !important;
  content-visibility: auto;
  contain-intrinsic-size: 0 250px;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease !important;
}

${S} [data-bui-space-grid="true"] > .bili-video-card:hover,
${S} [data-bui-space-grid="true"] > .small-item:hover {
  transform: translateY(-3px) !important;
  border-color: var(--bui-accent-border) !important;
}

${S} .bili-video-card__cover,
${S} .bili-video-card__image,
${S} .small-item .cover {
  border-radius: 11px !important;
  overflow: hidden !important;
  position: relative !important;
}

${S} .bili-video-card__title a,
${S} .small-item .title {
  color: var(--bui-text-1) !important;
}

${S} .bili-video-card__title a:hover,
${S} .small-item .title:hover {
  color: var(--bui-accent) !important;
}

${S} .bili-video-card__subtitle,
${S} .bili-video-card__stats,
${S} .small-item .meta {
  color: var(--bui-text-3) !important;
}

/* Space content panels & sidebars */
${S} .col-1,
${S} .col-2 .section,
${S} .space-section,
${S} .fav-sidenav,
${S} .fav-main,
${S} .bili-dyn-item {
  background: var(--bui-glass-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
}

/* ===== 4. DARK-MODE & FROSTED GLASS FIX FOR SECONDARY MODALS & POPOVERS ===== */
html[data-bui-active="true"][data-bui-page="space"] .vui_dialog,
html[data-bui-active="true"][data-bui-page="space"] .bili-modal,
html[data-bui-active="true"][data-bui-page="space"] .relation-modal,
html[data-bui-active="true"][data-bui-page="space"] .fav-dialog,
html[data-bui-active="true"][data-bui-page="space"] .vui_popover,
html[data-bui-active="true"][data-bui-page="space"] [role="dialog"] {
  background: var(--bui-glass-bg-elevated) !important;
  backdrop-filter: blur(var(--bui-glass-blur)) !important;
  -webkit-backdrop-filter: blur(var(--bui-glass-blur)) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

html[data-bui-active="true"][data-bui-page="space"] .vui_dialog *,
html[data-bui-active="true"][data-bui-page="space"] .bili-modal *,
html[data-bui-active="true"][data-bui-page="space"] .relation-modal * {
  border-color: var(--bui-divider);
}

/* Hover inline preview overlay injected on Space video cards */
.bui-space-preview-video {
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

.bui-space-preview-video.is-playing {
  opacity: 1;
}

.bui-space-preview-bar {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  height: 3px !important;
  background: rgba(255, 255, 255, 0.22) !important;
  z-index: 7 !important;
  pointer-events: none !important;
}

.bui-space-preview-fill {
  height: 100% !important;
  width: 0%;
  background: var(--bui-accent) !important;
  transition: width 0.2s linear;
}
`.trim();
}
