export const SPACE_STYLE_ELEMENT_ID = 'bui-space-styles';
export const SPACE_INJECTED_DATE_ATTR = 'data-bui-space-injected-date';

const MASTERPIECE_SECTION_SELECTOR =
  '[class*="masterpiece"], [class*="representative"], .top-video, .rep-video';
const MASTERPIECE_HEADING_RE = /^代表作(?:\s*[·•(（]?\s*\d+\s*[)）]?)?$/;
const SPACE_DATE_TEXT_RE =
  /(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?|\b\d{1,2}-\d{1,2}\b|\d{1,2}月\d{1,2}日|\d+\s*(?:秒|分钟|小时|天|周|个月|年)前|刚刚|昨天|前天)/;
const CARD_DATE_SKIP_SELECTOR = `.bili-video-card__cover, .bili-video-card__image, .bili-video-card__image--wrap, a.cover, .bili-video-card__stats, [class*="duration"], .bili-video-card__title, .bili-video-card__info--tit, .bili-video-card__desc, [class*="desc"], a.title, h1, h2, h3, h4, [${SPACE_INJECTED_DATE_ATTR}]`;

const SPACE_TAG_ATTRS = [
  'data-bui-space-banner',
  'data-bui-space-hero',
  'data-bui-space-navbar',
  'data-bui-space-grid',
  'data-bui-space-btn',
] as const;

const SECONDARY_BTN_LABEL_RE =
  /^(视角|访客视角|视角切换|换肤|个性装扮|装扮|空间设置|发消息|充电|为TA充电|包月充电|已关注|互相关注|已互粉|悄悄关注|特别关注|更多)$/;
const VIEW_MODE_LABEL_RE = /^(视角|访客视角)\s*[：:]\s*\S+/;
const FOLLOWED_LABEL_RE = /^(≡\s*)?(已关注|互相关注|已互粉|悄悄关注|特别关注)(\s*\d[\d.,]*\s*[万亿]?)?$/;
const UNFOLLOWED_FOLLOW_RE = /^(\+?\s*关注)(\s*\d[\d.,]*\s*[万亿]?)?$/;
const CONTENT_EXCLUDE_SELECTOR =
  '.space-main, #page-index, #page-video, #page-fav, #page-series-index, [data-bui-space-navbar="true"], [data-bui-space-grid="true"], .bili-video-card, .bili-dyn-item, .nav-bar, #navigator';
const POPOVER_MENU_SELECTOR =
  '.vui_popover-content, [class*="popover-content"], [class*="dropdown-menu"], [role="menu"], ul';
const CORE_BTN_SELECTOR = 'button, a, [role="button"], .vui_button, .h-f-btn';

function isSecondaryButtonLabel(text: string): boolean {
  if (!text || text.length > 20) return false;
  return (
    SECONDARY_BTN_LABEL_RE.test(text) ||
    VIEW_MODE_LABEL_RE.test(text) ||
    FOLLOWED_LABEL_RE.test(text)
  );
}

function getCleanButtonLabel(el: HTMLElement): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      const t = node.textContent ?? '';
      if (t) parts.push(t);
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'style' || tag === 'script') return;
    if (node.matches(POPOVER_MENU_SELECTOR)) return;
    for (const child of Array.from(node.childNodes)) {
      walk(child);
    }
  };
  walk(el);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function getNonMenuElementChildren(el: HTMLElement): HTMLElement[] {
  const result: HTMLElement[] = [];
  for (const child of Array.from(el.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName.toUpperCase();
    if (tag === 'STYLE' || tag === 'SCRIPT') continue;
    if (child.matches(POPOVER_MENU_SELECTOR)) continue;
    result.push(child);
  }
  return result;
}

function resolveVisualButton(el: HTMLElement): HTMLElement {
  const allInteractive = Array.from(el.querySelectorAll<HTMLElement>(CORE_BTN_SELECTOR)).filter(
    (cand) => !cand.closest(POPOVER_MENU_SELECTOR),
  );
  const leafInteractive = allInteractive.filter(
    (cand) => !allInteractive.some((other) => other !== cand && cand.contains(other)),
  );
  if (leafInteractive.length === 1 && leafInteractive[0]) {
    return leafInteractive[0];
  }
  if (el.matches(CORE_BTN_SELECTOR)) {
    return el;
  }
  return unwrapSingleVisualButton(el);
}

function countControlChildren(el: HTMLElement): number {
  let count = 0;
  for (const child of getNonMenuElementChildren(el)) {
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
  for (let depth = 0; depth < 5; depth++) {
    const ttag = target.tagName.toUpperCase();
    if (
      ttag === 'BUTTON' ||
      ttag === 'A' ||
      target.classList.contains('vui_button') ||
      target.classList.contains('h-f-btn')
    ) {
      break;
    }
    const kids = getNonMenuElementChildren(target);
    if (kids.length !== 1 || !kids[0]) break;
    const child = kids[0];
    const ctag = child.tagName.toUpperCase();
    if (
      ctag === 'SVG' ||
      ctag === 'SPAN' ||
      ctag === 'I' ||
      ctag === 'IMG' ||
      ctag === 'EM' ||
      ctag === 'STRONG'
    ) {
      break;
    }
    target = child;
  }
  return target;
}

function tagSpaceHeaderButtons(root: HTMLElement): void {
  const nextBtnStates = new Map<HTMLElement, 'primary' | 'secondary'>();

  const hasAncestorTag = (el: HTMLElement): boolean => {
    let cur = el.parentElement;
    while (cur) {
      if (nextBtnStates.has(cur)) return true;
      cur = cur.parentElement;
    }
    return false;
  };

  const hasSelfOrDescendantTag = (el: HTMLElement): boolean => {
    if (nextBtnStates.has(el)) return true;
    for (const tagged of nextBtnStates.keys()) {
      if (el.contains(tagged)) return true;
    }
    return false;
  };

  const clearDescendantMapTags = (el: HTMLElement): void => {
    for (const existing of Array.from(nextBtnStates.keys())) {
      if (existing !== el && el.contains(existing)) {
        nextBtnStates.delete(existing);
      }
    }
  };

  // 1. Label-based tagging across top-header subtrees only (skipping main content & navbar subtrees)
  const nodes: HTMLElement[] = [];
  const collectHeaderNodes = (container: HTMLElement) => {
    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.matches(CONTENT_EXCLUDE_SELECTOR) || child.matches(POPOVER_MENU_SELECTOR)) continue;
      const tag = child.tagName.toUpperCase();
      if (tag === 'BUTTON' || tag === 'A' || tag === 'DIV' || tag === 'SPAN') {
        nodes.push(child);
      }
      collectHeaderNodes(child);
    }
  };
  collectHeaderNodes(root);
  for (const node of nodes) {
    if (isUnsafeButtonContainer(node, root)) continue;
    if (node.closest(CONTENT_EXCLUDE_SELECTOR)) continue;
    if (node.closest(POPOVER_MENU_SELECTOR)) continue;
    // Only evaluate elements without nested block/button children so toolbars are never tagged
    if (node.querySelector('button, a, div')) continue;

    const text = getCleanButtonLabel(node);
    const isSec = isSecondaryButtonLabel(text);
    const isPrim = !isSec && UNFOLLOWED_FOLLOW_RE.test(text);
    if (!isSec && !isPrim) continue;

    // Never tag an inner <span> inside an enclosing semantic button control
    const semanticBtn = node.closest<HTMLElement>(CORE_BTN_SELECTOR);
    let pill: HTMLElement = node;
    if (
      semanticBtn &&
      !isUnsafeButtonContainer(semanticBtn, root) &&
      !semanticBtn.closest(CONTENT_EXCLUDE_SELECTOR) &&
      !semanticBtn.closest(POPOVER_MENU_SELECTOR)
    ) {
      pill = resolveVisualButton(semanticBtn);
    } else {
      while (
        pill.parentElement &&
        !isUnsafeButtonContainer(pill.parentElement, root) &&
        !pill.parentElement.closest(CONTENT_EXCLUDE_SELECTOR) &&
        getCleanButtonLabel(pill.parentElement) === text
      ) {
        const parent = pill.parentElement;
        // Stop before multi-button toolbars (e.g. [视角：我自己 ∨] + icon-only [👕])
        if (countControlChildren(parent) >= 2) break;
        // Stop before 1-child popover wrappers once we already reached a div/button/a pill box
        if (
          getNonMenuElementChildren(parent).length === 1 &&
          (pill.tagName === 'DIV' || pill.tagName === 'BUTTON' || pill.tagName === 'A')
        ) {
          break;
        }
        pill = parent;
      }
      pill = resolveVisualButton(pill);
    }

    const pillText = getCleanButtonLabel(pill);
    const pillCls = String(pill.className || '');
    const pillIsFollowed =
      FOLLOWED_LABEL_RE.test(pillText) ||
      /\b(h-unfollow|is-followed|followed|following)\b/.test(pillCls);
    const pillIsPrimary =
      !pillIsFollowed &&
      (UNFOLLOWED_FOLLOW_RE.test(pillText) || /\b(h-follow|not-follow)\b/.test(pillCls));

    if (!nextBtnStates.has(pill) && !hasAncestorTag(pill)) {
      nextBtnStates.set(pill, pillIsPrimary ? 'primary' : 'secondary');
      clearDescendantMapTags(pill);
    }
  }

  // 2. Action-row sibling tagging (catches icon-only T-shirt [👕] next to 视角：我自己 AND "..." next to 发消息)
  const anchorSeeds = new Set<HTMLElement>();
  root
    .querySelectorAll<HTMLElement>('a[href*="message.bilibili.com"], .upinfo-btn-panel, .h-action')
    .forEach((el) => {
      if (!el.closest(CONTENT_EXCLUDE_SELECTOR)) anchorSeeds.add(el);
    });
  for (const el of nextBtnStates.keys()) {
    if (!el.closest(CONTENT_EXCLUDE_SELECTOR)) anchorSeeds.add(el);
  }

  for (const seed of anchorSeeds) {
    let row: HTMLElement | null =
      seed.classList.contains('upinfo-btn-panel') || seed.classList.contains('h-action')
        ? seed
        : seed.parentElement;

    while (
      row &&
      getNonMenuElementChildren(row).length <= 1 &&
      !isUnsafeButtonContainer(row, root)
    ) {
      row = row.parentElement;
    }
    if (!row || isUnsafeButtonContainer(row, root)) continue;
    if (row.closest(CONTENT_EXCLUDE_SELECTOR)) continue;
    const controls = getNonMenuElementChildren(row);
    if (controls.length < 2 || controls.length > 6) continue;

    const rowText = getCleanButtonLabel(row);
    if (!/(关注|发消息|充电|视角|换肤)/.test(rowText)) continue;

    for (const rawChild of controls) {
      if (isUnsafeButtonContainer(rawChild, root)) continue;
      if (hasSelfOrDescendantTag(rawChild)) {
        continue;
      }
      const btn = resolveVisualButton(rawChild);
      if (hasAncestorTag(btn) && !nextBtnStates.has(btn)) continue;

      const btnText = getCleanButtonLabel(btn);
      const cls = String(btn.className || '');
      const isFollowed =
        FOLLOWED_LABEL_RE.test(btnText) ||
        /\b(h-unfollow|is-followed|followed|following)\b/.test(cls);
      const isPrimary =
        !isFollowed && (UNFOLLOWED_FOLLOW_RE.test(btnText) || /\b(h-follow|not-follow)\b/.test(cls));

      if (isPrimary) {
        nextBtnStates.set(btn, 'primary');
        clearDescendantMapTags(btn);
      } else if (
        isFollowed ||
        isSecondaryButtonLabel(btnText) ||
        btnText.length <= 20 ||
        btn.querySelector('svg, i')
      ) {
        nextBtnStates.set(btn, 'secondary');
        clearDescendantMapTags(btn);
      }
    }
  }

  // Diff-sync data-bui-space-btn so unchanged header buttons are not mutated
  root.querySelectorAll<HTMLElement>('[data-bui-space-btn]').forEach((el) => {
    if (!el.closest(CONTENT_EXCLUDE_SELECTOR) && !nextBtnStates.has(el)) {
      el.removeAttribute('data-bui-space-btn');
    }
  });
  for (const [el, kind] of nextBtnStates) {
    if (el.dataset.buiSpaceBtn !== kind) {
      el.dataset.buiSpaceBtn = kind;
    }
  }
}

export function extractBvidFromUrl(href: string): string | null {
  if (!href) return null;
  const match = href.match(/\/video\/(BV[0-9A-Za-z]+)/);
  return match?.[1] ?? null;
}

export function formatSpaceCardDate(pubdateSec: number, nowMs = Date.now()): string {
  if (!Number.isFinite(pubdateSec) || pubdateSec <= 0) return '';
  const diffSec = Math.floor((nowMs - pubdateSec * 1000) / 1000);
  if (diffSec >= 0 && diffSec < 60) return '刚刚';
  if (diffSec >= 0 && diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec >= 0 && diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;

  const date = new Date(pubdateSec * 1000);
  const nowDate = new Date(nowMs);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  if (date.getFullYear() === nowDate.getFullYear()) {
    return `${mm}-${dd}`;
  }
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export function extractExistingCardDateText(card: HTMLElement): string | null {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      const text = (node.textContent ?? '').trim();
      if (text) parts.push(text);
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'style' || tag === 'script') return;
    if (node.matches(CARD_DATE_SKIP_SELECTOR)) return;
    if (node instanceof HTMLElement && node.style.display === 'none') return;
    for (const child of Array.from(node.childNodes)) {
      walk(child);
    }
  };
  walk(card);
  const combined = parts.join(' ');
  const match = combined.match(SPACE_DATE_TEXT_RE);
  return match?.[1] ?? null;
}

export function findSpaceMasterpieceCards(
  doc: Document = document,
): Array<{ card: HTMLElement; bvid: string }> {
  const root = doc.getElementById('app') ?? doc.body;
  if (!root) return [];

  const sectionSet = new Set<HTMLElement>();
  const STOP_BOUNDARY_SELECTOR = '.space-main, #page-index, .wrapper, .s-space, #app, body, html';

  for (const el of Array.from(root.querySelectorAll<HTMLElement>(MASTERPIECE_SECTION_SELECTOR))) {
    if (el.querySelector('a[href*="/video/BV"]')) {
      sectionSet.add(el);
    }
  }

  const scanRoot =
    root.querySelector<HTMLElement>('.space-main, #page-index, main') ?? root;
  for (const el of Array.from(scanRoot.querySelectorAll<HTMLElement>('h1, h2, h3, h4, span, div'))) {
    if (el.childElementCount > 3) continue;
    const rawText = el.textContent ?? '';
    if (rawText.length === 0 || rawText.length > 32) continue;
    const label = rawText.replace(/\s+/g, ' ').trim();
    if (!MASTERPIECE_HEADING_RE.test(label)) continue;
    if (el.childElementCount > 0 && el.querySelector('div, section, ul, main')) continue;

    let cur: HTMLElement | null = el;
    while (cur && cur !== root && !cur.matches(STOP_BOUNDARY_SELECTOR)) {
      if (cur.querySelector('a[href*="/video/BV"]')) {
        sectionSet.add(cur);
        break;
      }
      const parent: HTMLElement | null = cur.parentElement;
      if (!parent || parent.matches(STOP_BOUNDARY_SELECTOR)) {
        const next = cur.nextElementSibling;
        if (next instanceof HTMLElement && next.querySelector('a[href*="/video/BV"]')) {
          sectionSet.add(next);
        }
        break;
      }
      cur = parent;
    }
  }

  const seenCards = new Set<HTMLElement>();
  const results: Array<{ card: HTMLElement; bvid: string }> = [];

  for (const section of sectionSet) {
    const anchors = Array.from(section.querySelectorAll<HTMLAnchorElement>('a[href*="/video/BV"]'));
    for (const anchor of anchors) {
      const bvid = extractBvidFromUrl(anchor.getAttribute('href') ?? '');
      if (!bvid) continue;
      const card =
        anchor.closest<HTMLElement>('.bili-video-card, .small-item') ??
        anchor.closest<HTMLElement>(MASTERPIECE_SECTION_SELECTOR) ??
        anchor.parentElement;
      if (!card || seenCards.has(card)) continue;
      seenCards.add(card);
      results.push({ card, bvid });
    }
  }

  return results;
}

export function lookupSamePageDateByBvid(
  doc: Document,
  bvid: string,
  excludeCard: HTMLElement,
): string | null {
  if (!bvid) return null;
  const candidates = doc.querySelectorAll<HTMLElement>('.bili-video-card, .small-item');
  for (const other of Array.from(candidates)) {
    if (other === excludeCard || other.contains(excludeCard) || excludeCard.contains(other)) {
      continue;
    }
    const anchor = other.querySelector<HTMLAnchorElement>('a[href*="/video/BV"]');
    const otherBvid = anchor ? extractBvidFromUrl(anchor.getAttribute('href') ?? '') : null;
    if (otherBvid !== bvid) continue;
    const found = extractExistingCardDateText(other);
    if (found) return found;
  }
  return null;
}

export function applySpaceCardInjectedDate(
  card: HTMLElement,
  bvid: string,
  dateText: string,
): void {
  if (!dateText) return;
  const existingNative = extractExistingCardDateText(card);
  const existingInjected = card.querySelector<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}="true"]`);
  if (existingNative) {
    existingInjected?.remove();
    return;
  }
  if (existingInjected) {
    if (existingInjected.dataset.buiBvid !== bvid) {
      existingInjected.dataset.buiBvid = bvid;
    }
    if (existingInjected.textContent !== dateText) {
      existingInjected.textContent = dateText;
    }
    return;
  }

  const host =
    card.querySelector<HTMLElement>(
      '.bili-video-card__info--right, .bili-video-card__details, .bili-video-card__info, .bili-video-card__wrap, [class*="info"], [class*="content"]',
    ) ?? card;
  const dateEl = card.ownerDocument.createElement('div');
  dateEl.className = 'bui-space-card-date';
  dateEl.setAttribute(SPACE_INJECTED_DATE_ATTR, 'true');
  dateEl.dataset.buiBvid = bvid;
  dateEl.textContent = dateText;
  host.appendChild(dateEl);
}

export function removeSpaceInjectedDates(doc: Document = document): void {
  doc.querySelectorAll(`[${SPACE_INJECTED_DATE_ATTR}]`).forEach((el) => {
    el.remove();
  });
}

export interface SpaceMasterpieceDateHydratorOptions {
  fetchPubdate: (bvid: string) => Promise<number | null>;
  isActive?: () => boolean;
  now?: () => number;
  maxCacheEntries?: number;
  negativeTtlMs?: number;
}

/**
 * Hydrates missing publish dates on UP Space Representative Works (代表作) cards
 * with SPA VDOM node-recycling cleanup, in-flight stale BVID guards, bounded LRU cache,
 * and negative caching on failed lookups.
 */
export function createSpaceMasterpieceDateHydrator(
  options: SpaceMasterpieceDateHydratorOptions,
) {
  const now = options.now ?? (() => Date.now());
  const maxCacheEntries = options.maxCacheEntries ?? 300;
  const negativeTtlMs = options.negativeTtlMs ?? 300_000;
  const pubdateCache = new Map<string, string>();
  const failedUntil = new Map<string, number>();
  const inFlight = new Set<string>();

  function getCachedDate(bvid: string): string | undefined {
    const hit = pubdateCache.get(bvid);
    if (hit !== undefined) {
      pubdateCache.delete(bvid);
      pubdateCache.set(bvid, hit);
    }
    return hit;
  }

  function setCachedDate(bvid: string, formatted: string): void {
    failedUntil.delete(bvid);
    if (pubdateCache.has(bvid)) {
      pubdateCache.delete(bvid);
    } else if (pubdateCache.size >= maxCacheEntries) {
      const oldest = pubdateCache.keys().next().value;
      if (oldest !== undefined) pubdateCache.delete(oldest);
    }
    pubdateCache.set(bvid, formatted);
  }

  function cardStillMatchesBvid(card: HTMLElement, bvid: string): boolean {
    if (!card.isConnected) return false;
    const anchors = card.querySelectorAll<HTMLAnchorElement>('a[href*="/video/BV"]');
    for (const anchor of Array.from(anchors)) {
      if (extractBvidFromUrl(anchor.getAttribute('href') ?? '') === bvid) {
        return true;
      }
    }
    return false;
  }

  function sync(doc: Document = document): void {
    if (options.isActive && !options.isActive()) return;
    const targets = findSpaceMasterpieceCards(doc);
    const targetMap = new Map<HTMLElement, string>();
    for (const { card, bvid } of targets) {
      targetMap.set(card, bvid);
    }

    // Remove stale injected dates when Vue recycles card DOM nodes across UP SPA transitions
    doc.querySelectorAll<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}]`).forEach((injectedEl) => {
      let ownerCard: HTMLElement | null = injectedEl.parentElement;
      while (ownerCard && !targetMap.has(ownerCard)) {
        ownerCard = ownerCard.parentElement;
      }
      const expectedBvid = ownerCard ? targetMap.get(ownerCard) : undefined;
      if (!expectedBvid || injectedEl.dataset.buiBvid !== expectedBvid) {
        injectedEl.remove();
      }
    });

    const currentMs = now();
    for (const { card, bvid } of targets) {
      const existingNative = extractExistingCardDateText(card);
      if (existingNative) {
        card.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)?.remove();
        setCachedDate(bvid, existingNative);
        continue;
      }

      const cached = getCachedDate(bvid) ?? lookupSamePageDateByBvid(doc, bvid, card);
      if (cached) {
        setCachedDate(bvid, cached);
        applySpaceCardInjectedDate(card, bvid, cached);
        continue;
      }

      const failExp = failedUntil.get(bvid);
      if (failExp !== undefined && failExp > currentMs) {
        continue;
      }
      if (inFlight.has(bvid)) continue;

      inFlight.add(bvid);
      void options
        .fetchPubdate(bvid)
        .then((pubdate) => {
          const formatted = pubdate && pubdate > 0 ? formatSpaceCardDate(pubdate, now()) : '';
          if (formatted) {
            setCachedDate(bvid, formatted);
            if ((!options.isActive || options.isActive()) && cardStillMatchesBvid(card, bvid)) {
              applySpaceCardInjectedDate(card, bvid, formatted);
            }
          } else {
            failedUntil.set(bvid, now() + negativeTtlMs);
          }
        })
        .catch(() => {
          failedUntil.set(bvid, now() + negativeTtlMs);
        })
        .finally(() => {
          inFlight.delete(bvid);
        });
    }
  }

  return { sync };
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

  // 4. Video Grids (supports direct card lists, 1-child cell wrappers, and single-video lists)
  const KNOWN_GRID_SELECTOR = '.video-list, .cube-list, .fav-video-list, .submit-video-list';
  const cardEls = root.querySelectorAll<HTMLElement>('.bili-video-card, .small-item');
  const parentCounts = new Map<HTMLElement, number>();
  for (const card of cardEls) {
    const cell = card.parentElement;
    if (!cell) continue;
    const grid =
      cell.parentElement && cell.children.length === 1 && !cell.matches(KNOWN_GRID_SELECTOR)
        ? cell.parentElement
        : cell;
    parentCounts.set(grid, (parentCounts.get(grid) ?? 0) + 1);
  }
  for (const [grid, count] of parentCounts.entries()) {
    const isSingleHorizontalMasterpiece =
      count === 1 && Boolean(grid.closest(MASTERPIECE_SECTION_SELECTOR));
    if (
      !isSingleHorizontalMasterpiece &&
      (count >= 2 || grid.matches(KNOWN_GRID_SELECTOR)) &&
      grid.dataset.buiSpaceGrid !== 'true'
    ) {
      grid.dataset.buiSpaceGrid = 'true';
    }
  }
}

export function untagSpaceDomStructure(doc: Document): void {
  const ownedPeek = doc.documentElement.hasAttribute('data-bui-space-native');
  doc.documentElement.removeAttribute('data-bui-space-native');
  if (ownedPeek) {
    doc.documentElement.removeAttribute('data-bui-native-peek');
  }
  doc.getElementById(SPACE_STYLE_ELEMENT_ID)?.remove();
  removeSpaceInjectedDates(doc);

  for (const attr of SPACE_TAG_ATTRS) {
    doc.querySelectorAll(`[${attr}]`).forEach((el) => {
      el.removeAttribute(attr);
    });
  }
}

export function clearSpaceDomTags(doc: Document = document): void {
  removeSpaceInjectedDates(doc);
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
  max-width: var(--bui-container-max, 2560px) !important;
  margin-left: auto !important;
  margin-right: auto !important;
  padding-left: var(--bui-page-gutter, clamp(20px, 2.8vw, 56px)) !important;
  padding-right: var(--bui-page-gutter, clamp(20px, 2.8vw, 56px)) !important;
  box-sizing: border-box !important;
}

@media (max-width: 820px) {
  ${S} .space-main,
  ${S} .wrapper,
  ${S} #page-index,
  ${S} #page-video,
  ${S} #page-fav,
  ${S} #page-series-index {
    padding-left: 12px !important;
    padding-right: 12px !important;
  }
}

/* Prevent double horizontal gutter when Space containers nest inside .space-main or .wrapper */
${S} :is(.space-main, .wrapper) :is(.wrapper, #page-index, #page-video, #page-fav, #page-series-index) {
  max-width: none !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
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

${S} [data-bui-space-banner="true"] > :is(img, picture, video, canvas) {
  display: none !important;
}

${S} [data-bui-space-hero="true"] [data-bui-space-banner="true"] {
  max-height: none !important;
}

${S} [data-bui-space-banner="true"]:not([data-bui-space-hero="true"]):not([data-bui-space-hero="true"] *):has([data-bui-space-btn]) {
  position: relative !important;
  z-index: 6 !important;
  min-height: 44px !important;
}

${S} [data-bui-space-hero="true"]:is(:hover, :focus-within),
${S} [data-bui-space-banner="true"]:is(:hover, :focus-within) {
  z-index: 45 !important;
}

${S} :not(html):not(body):not(#app):not(.s-space):not(.space-main):not(.wrapper):has(> [data-bui-space-hero="true"], > [data-bui-space-navbar="true"]) {
  width: 100% !important;
  max-width: none !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
}

${S} [data-bui-space-hero="true"] {
  position: relative !important;
  width: calc(100% - 2 * var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))) !important;
  max-width: calc(
    var(--bui-container-max, 2560px) - 2 * var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))
  ) !important;
  margin: 12px auto 12px !important;
  padding: 16px 22px !important;
  min-height: 0 !important;
  height: auto !important;
  border-radius: 18px !important;
  background: var(--bui-glass-bg) !important;
  background-image: none !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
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
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} .h-message:not([data-bui-space-btn="primary"]),
${S} .h-unfollow:not([data-bui-space-btn="primary"]),
${S} .h-f-btn:not(.h-follow):not([class*="charge"]):not([data-bui-space-btn="primary"]),
${S} [data-bui-space-hero="true"] .vui_button:not([data-bui-space-btn="primary"]):not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue),
${S} [data-bui-space-hero="true"] [class*="message-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} [data-bui-space-hero="true"] [class*="msg-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} [data-bui-space-hero="true"] [class*="followed"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} [data-bui-space-hero="true"] [class*="more-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} [data-bui-space-hero="true"] [class*="more_btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])),
${S} [data-bui-space-hero="true"] button:not([data-bui-space-btn="primary"]):not([class*="primary"]):not([class*="pink"]):not([class*="blue"]):not([class*="charge"]):not([class*="follow"]),
${S} [class*="upinfo"] .vui_button:not([data-bui-space-btn="primary"]):not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue) {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  background-image: none !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  border-radius: 8px !important;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  text-shadow: none !important;
  opacity: 1 !important;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease !important;
}

${S} [data-bui-space-btn="secondary"] *,
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) *,
${S} .h-message:not([data-bui-space-btn="primary"]) *,
${S} .h-unfollow:not([data-bui-space-btn="primary"]) *,
${S} [data-bui-space-hero="true"] .vui_button:not([data-bui-space-btn="primary"]):not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue) *,
${S} [data-bui-space-hero="true"] [class*="message-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) *,
${S} [data-bui-space-hero="true"] [class*="msg-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) *,
${S} [data-bui-space-hero="true"] [class*="followed"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) * {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  text-shadow: none !important;
}

/* Prevent inner wrapper divs/spans/buttons from painting clashing boxes inside Space buttons */
${S} [data-bui-space-btn="primary"] :is(div, span, button, a):not(.vui_popover-content, .vui_popover-content *, [class*="popover-content"], [class*="popover-content"] *, [class*="dropdown"], [class*="dropdown"] *, [role="menu"], [role="menu"] *),
${S} [data-bui-space-btn="secondary"] :is(div, span, button, a):not(.vui_popover-content, .vui_popover-content *, [class*="popover-content"], [class*="popover-content"] *, [class*="dropdown"], [class*="dropdown"] *, [role="menu"], [role="menu"] *) {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  border: none !important;
  box-shadow: none !important;
}

/* Stroke-safe & fill-safe SVG overrides (preserves hollow outline T-shirt, plus & chevron icons) */
${S} [data-bui-space-btn="secondary"] svg,
${S} [data-bui-space-btn="primary"] svg,
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) svg,
${S} [data-bui-space-hero="true"] [class*="more"] svg {
  color: currentColor !important;
  opacity: 1 !important;
}

${S} [data-bui-space-btn="secondary"] svg [fill]:not([fill="none"]),
${S} [data-bui-space-btn="secondary"] svg:not([fill="none"]) path:not([fill="none"]):not([stroke]),
${S} [data-bui-space-btn="secondary"] svg:not([fill="none"]) circle:not([fill="none"]):not([stroke]),
${S} [data-bui-space-btn="primary"] svg [fill]:not([fill="none"]),
${S} [data-bui-space-btn="primary"] svg:not([fill="none"]) path:not([fill="none"]):not([stroke]),
${S} [data-bui-space-btn="primary"] svg:not([fill="none"]) circle:not([fill="none"]):not([stroke]),
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) svg [fill]:not([fill="none"]),
${S} [data-bui-space-hero="true"] [class*="more"] svg [fill]:not([fill="none"]) {
  fill: currentColor !important;
}

${S} [data-bui-space-btn="secondary"] svg [stroke]:not([stroke="none"]),
${S} [data-bui-space-btn="secondary"] svg[fill="none"] path:not([stroke="none"]),
${S} [data-bui-space-btn="secondary"] svg[fill="none"] polyline,
${S} [data-bui-space-btn="secondary"] svg[fill="none"] line,
${S} [data-bui-space-btn="primary"] svg [stroke]:not([stroke="none"]),
${S} [data-bui-space-btn="primary"] svg[fill="none"] path:not([stroke="none"]),
${S} [data-bui-space-btn="primary"] svg[fill="none"] polyline,
${S} [data-bui-space-btn="primary"] svg[fill="none"] line,
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])) svg [stroke]:not([stroke="none"]) {
  stroke: currentColor !important;
}

${S} [data-bui-space-btn="secondary"]:hover,
${S} a[href*="message.bilibili.com"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])):hover,
${S} .h-message:not([data-bui-space-btn="primary"]):hover,
${S} .h-unfollow:not([data-bui-space-btn="primary"]):hover,
${S} .h-f-btn:not(.h-follow):not([class*="charge"]):not([data-bui-space-btn="primary"]):hover,
${S} [data-bui-space-hero="true"] .vui_button:not([data-bui-space-btn="primary"]):not(.vui_button--primary):not(.vui_button--pink):not(.vui_button--blue):hover,
${S} [data-bui-space-hero="true"] [class*="message-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])):hover,
${S} [data-bui-space-hero="true"] [class*="msg-btn"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])):hover,
${S} [data-bui-space-hero="true"] [class*="followed"]:not([data-bui-space-btn="primary"]):not(:has(button, .vui_button, [data-bui-space-btn])):hover {
  background: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

/* Primary follow button synced with user's custom theme color */
${S} [data-bui-space-btn="primary"],
${S} [data-bui-space-hero="true"] [data-bui-space-btn="primary"],
${S} .h-follow:not([data-bui-space-btn="secondary"]),
${S} [data-bui-space-hero="true"] .follow-btn.not-follow:not([data-bui-space-btn="secondary"]),
${S} [data-bui-space-hero="true"] .vui_button--primary:not([data-bui-space-btn="secondary"]),
${S} [data-bui-space-hero="true"] .vui_button--pink:not([data-bui-space-btn="secondary"]),
${S} [data-bui-space-hero="true"] .vui_button--blue:not([data-bui-space-btn="secondary"]) {
  background: var(--bui-accent) !important;
  background-color: var(--bui-accent) !important;
  background-image: none !important;
  border: 1px solid var(--bui-accent) !important;
  border-radius: 8px !important;
  box-shadow: 0 3px 12px var(--bui-accent-glow) !important;
  color: var(--bui-accent-fg) !important;
  -webkit-text-fill-color: var(--bui-accent-fg) !important;
  text-shadow: none !important;
  opacity: 1 !important;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease !important;
}

${S} [data-bui-space-btn="primary"] *,
${S} [data-bui-space-hero="true"] [data-bui-space-btn="primary"] * {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  text-shadow: none !important;
}

${S} [data-bui-space-btn="primary"]:hover,
${S} [data-bui-space-hero="true"] [data-bui-space-btn="primary"]:hover,
${S} .h-follow:not([data-bui-space-btn="secondary"]):hover {
  background: var(--bui-accent-hover) !important;
  background-color: var(--bui-accent-hover) !important;
  border-color: var(--bui-accent-hover) !important;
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
  width: calc(100% - 2 * var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))) !important;
  max-width: calc(
    var(--bui-container-max, 2560px) - 2 * var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))
  ) !important;
  margin: 0 auto 16px !important;
  padding: 6px 16px !important;
  border-radius: 999px !important;
  background: var(--bui-glass-bg-elevated) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  box-sizing: border-box !important;
}

@media (max-width: 820px) {
  ${S} [data-bui-space-hero="true"],
  ${S} [data-bui-space-navbar="true"] {
    width: calc(100% - 24px) !important;
  }
  ${S} [data-bui-space-navbar="true"] {
    border-radius: 16px !important;
  }
}

${S} :is(.space-main, .wrapper) :is([data-bui-space-hero="true"], [data-bui-space-navbar="true"]) {
  width: 100% !important;
  max-width: none !important;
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

${S} [data-bui-space-navbar="true"] .n-statistics .n-data-v,
${S} [data-bui-space-navbar="true"] [class*="statistics"] [class*="num"],
${S} [data-bui-space-navbar="true"] [class*="statistics"] [class*="val"] {
  color: var(--bui-text-1) !important;
}

${S} [data-bui-space-navbar="true"] .n-statistics .n-data-k,
${S} [data-bui-space-navbar="true"] [class*="statistics"] [class*="name"],
${S} [data-bui-space-navbar="true"] [class*="statistics"] [class*="label"] {
  color: var(--bui-text-3) !important;
}

${S} .section-title,
${S} .sub-title,
${S} [class*="section-title"] {
  color: var(--bui-text-1) !important;
}

/* ===== 3. FIRST-SCREEN 4/5-COLUMN FROSTED VIDEO GRID ===== */
${S} [data-bui-space-grid="true"] {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 18px !important;
  width: 100% !important;
  height: auto !important;
  max-height: none !important;
  overflow: visible !important;
  padding: 4px 0 24px !important;
}

${S} .space-main :has(> [data-bui-space-grid="true"]) {
  height: auto !important;
  max-height: none !important;
  overflow: visible !important;
}

@media (min-width: 1600px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  }
}

@media (min-width: 2160px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
    gap: 20px !important;
  }
}

@media (max-width: 1199px) {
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

@media (max-width: 540px) {
  ${S} [data-bui-space-grid="true"] {
    grid-template-columns: 1fr !important;
  }
}

${S} [data-bui-space-grid="true"] > * {
  width: 100% !important;
  height: auto !important;
  max-height: none !important;
  margin: 0 !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
}

${S} [data-bui-space-grid="true"] .bili-video-card__skeleton.hide,
${S} [data-bui-space-grid="true"] .bili-video-card:has(.bili-video-card__wrap, .bili-video-card__image, .bili-video-card__cover, .bili-video-card__info) .bili-video-card__skeleton {
  display: none !important;
}

${S} [data-bui-space-grid="true"] > .bili-video-card,
${S} [data-bui-space-grid="true"] > .small-item,
${S} [data-bui-space-grid="true"] :is(.bili-video-card, .small-item) {
  width: 100% !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 8px !important;
  display: flex !important;
  flex-direction: column !important;
  border-radius: 16px !important;
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  box-sizing: border-box !important;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease !important;
}

${S} [data-bui-space-grid="true"] .bili-video-card .bili-video-card__wrap,
${S} [data-bui-space-grid="true"] .bili-video-card .__scale-wrap:not(.bili-video-card__image):not(.bili-video-card__image *):not(.bili-video-card__image--wrap):not(.bili-video-card__image--wrap *):not(.bili-video-card__cover):not(.bili-video-card__cover *) {
  position: relative !important;
  top: auto !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  width: 100% !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

${S} [data-bui-space-grid="true"] .bili-video-card :is(.bili-video-card__info, .bili-video-card__details) {
  padding: 8px 4px 2px !important;
  margin: 0 !important;
  height: auto !important;
  max-height: none !important;
  overflow: visible !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 !important;
  background: transparent !important;
}

${S} [data-bui-space-grid="true"] > .bili-video-card:hover,
${S} [data-bui-space-grid="true"] > .small-item:hover,
${S} [data-bui-space-grid="true"] :is(.bili-video-card, .small-item):hover {
  transform: translateY(-3px) !important;
  border-color: var(--bui-accent-border) !important;
}

${S} .bili-video-card__image,
${S} .bili-video-card__image--wrap,
${S} .bili-video-card__cover:not(.bili-video-card__image *):not(.bili-video-card__image--wrap *),
${S} .small-item .cover {
  border-radius: 11px !important;
  overflow: hidden !important;
  position: relative !important;
  flex-shrink: 0 !important;
}

${S} .bili-video-card__cover {
  border-radius: 11px !important;
  overflow: hidden !important;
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
${S} .bili-video-card__subtitle *,
${S} .bili-video-card__info--bottom,
${S} .bili-video-card__info--date,
${S} .small-item .meta,
${S} .bui-space-card-date {
  color: var(--bui-text-3) !important;
  font-size: 12px !important;
  line-height: 18px !important;
  visibility: visible !important;
  opacity: 1 !important;
}

${S} .bui-space-card-date {
  display: block !important;
  margin-top: 6px !important;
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
${S} .vui_dialog,
${S} .bili-modal,
${S} .relation-modal,
${S} .fav-dialog,
${S} .vui_popover-content,
${S} [role="dialog"] {
  background: var(--bui-glass-bg-elevated) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} .vui_dialog *,
${S} .bili-modal *,
${S} .relation-modal * {
  border-color: var(--bui-divider);
}

${S} :is([data-bui-space-hero="true"], [data-bui-space-navbar="true"], [data-bui-space-grid="true"] :is(.bili-video-card, .small-item)) .vui_popover-content {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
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
