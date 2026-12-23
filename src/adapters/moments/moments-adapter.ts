import {
  injectCommentsShadowStyles,
  removeCommentsShadowStyles,
} from '../../utils/comments-shadow';

export const MOMENTS_STYLE_ELEMENT_ID = 'bui-moments-styles';
export const MOMENTS_COMMENTS_SHADOW_ATTR = 'data-bui-moments-comments-shadow';
export const MOMENTS_READY_ATTR = 'data-bui-moments-ready';
export const MOMENTS_HYDRATED_SELECTOR =
  '.bili-dyn-publishing, .bili-dyn-item, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-dyn-empty, .bili-dyn-list-no-more';

const VIDEO_DYNAMIC_SELECTOR =
  '.bili-dyn-card-video, .bili-dyn-card-pgc, a[href*="/video/"], a[href*="/bangumi/play/"]';
const AD_DYNAMIC_SELECTOR =
  '.bili-dyn-ads, [class*="dyn-ad"], a[href*="cm.bilibili.com"], .bili-dyn-item__ornament--ad';
const EXPLICIT_FLOATING_POPOVER_SELECTOR =
  '[data-bui-moments-popover="true"], .vui_popover-content, .bili-emoji-picker, .bili-dyn-emoji, .bili-dyn-publishing__emoji, .emoji-panel, .emoji-box, .bili-at-popup, .bili-dyn-at-panel, [role="menu"], [role="listbox"], [role="dialog"]';
const POTENTIAL_POPOVER_CANDIDATE_SELECTOR =
  '.bili-topic-search__panel, .bili-topic-search__popover, .bili-topic-search__popup, .bili-topic-search__dropdown, .bili-topic-search__menu, .bili-topic-search__list, .bili-dyn-topic-panel, .bili-topic-selector__panel, [class*="topic-panel"], .bili-at-popup, .bili-dyn-at-panel, .bili-emoji-picker, .emoji-panel, .emoji-box, .bili-dyn-more__menu';
const PANEL_ONLY_POPOVER_SELECTOR =
  '.bili-topic-search__panel, .bili-topic-search__list, .bili-topic-search__menu, .bili-topic-search__dropdown, .bili-dyn-topic-panel, .bili-topic-selector__panel';
const COMPOSER_BODY_EXCLUDE_SELECTOR =
  '.bili-rich-textarea, [contenteditable], .bili-dyn-publishing__title, .bili-dyn-publishing__input, .bili-dyn-publishing__footer, .bili-dyn-publishing__tools';
const COMPOSER_ROW_STOP_SELECTOR =
  '.bili-dyn-publishing, .bili-dyn-publishing__bd, .bili-dyn-publishing__content, .bili-dyn-publishing__editor, .bili-dyn-publishing__footer';
const EXPAND_LABEL_RE = /^(?:展开|收起|全文)$/;
const PUBLISH_LABEL_RE = /^(?:发布|定时发布|发布中\.{0,3})$/;
const BACKTOP_LABEL_RE = /^(?:顶部|回顶部|返回顶部)$/;
const CLOSE_GLYPH_RE = /^[×x✕✖]$/i;
const NATIVE_BACKTOP_SELECTOR =
  '.bili-backtop, .back-top, .bili-dyn-backtop, .bili-dyn-sidebar, .dyn-sidebar, .bili-sidebar, [class*="backtop"], [class*="back-top"]';
const BACKTOP_MAIN_GUARD_SELECTOR =
  '.bili-dyn-home--member > main, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-dyn-item, .bili-dyn-publishing, .bili-modal, [role="dialog"]';
const BACKTOP_STOP_SELF_SELECTOR =
  '.bili-dyn-item, .bili-dyn-publishing, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-dyn-home--member, main';

export function isMomentsDetailRoute(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.hostname !== 't.bilibili.com') return false;
    return /^\/(?:\d+|opus\/\d+)/.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isElementHidden(el: HTMLElement, stopAt?: HTMLElement | null): boolean {
  const win = el.ownerDocument?.defaultView;
  let cur: HTMLElement | null = el;
  while (cur) {
    if (cur.hidden || cur.style.display === 'none' || cur.style.visibility === 'hidden') {
      return true;
    }
    if (win) {
      const style = win.getComputedStyle(cur);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return true;
      }
    }
    if (cur === stopAt) break;
    cur = cur.parentElement;
  }
  return false;
}

function isFloatingPopoverNode(el: HTMLElement, composer?: HTMLElement): boolean {
  if (el.matches(EXPLICIT_FLOATING_POPOVER_SELECTOR)) return true;
  const win = el.ownerDocument?.defaultView;
  if (win) {
    const style = win.getComputedStyle(el);
    if (style.position === 'absolute' || style.position === 'fixed') {
      if (style.display === 'none' || style.visibility === 'hidden') return true;
      const rect = el.getBoundingClientRect();
      if (rect.height >= 56 && rect.width >= 88) return true;
    }
  }
  if (el.matches(PANEL_ONLY_POPOVER_SELECTOR)) {
    if (isElementHidden(el, composer ?? el.ownerDocument?.body)) return true;
    const composerWidth = composer ? composer.getBoundingClientRect().width : 0;
    if (composerWidth === 0 && !(el.textContent ?? '').includes('选择话题')) {
      return true;
    }
  }
  return false;
}

function isInsideFloatingPopover(el: HTMLElement, composer: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== composer) {
    if (isFloatingPopoverNode(cur, composer)) return true;
    cur = cur.parentElement;
  }
  return false;
}

function getNonPopoverElementChildren(el: HTMLElement, composer?: HTMLElement): HTMLElement[] {
  return Array.from(el.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      !isFloatingPopoverNode(child, composer) &&
      !isElementHidden(child, el),
  );
}

function resolveComposerPill(el: HTMLElement, composer?: HTMLElement): HTMLElement {
  let target = el;
  for (let depth = 0; depth < 4; depth++) {
    const hasDirectText = Array.from(target.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && Boolean((n.nodeValue ?? '').trim()),
    );
    if (hasDirectText) break;
    const children = getNonPopoverElementChildren(target, composer);
    if (children.length !== 1) break;
    const child = children[0];
    if (!child) break;
    const tag = child.tagName.toUpperCase();
    if (tag === 'SVG' || tag === 'I' || tag === 'IMG' || tag === 'SPAN') break;
    if (tag !== 'DIV' && tag !== 'BUTTON' && tag !== 'A') break;
    target = child;
  }
  return target;
}

function getNonPopoverText(el: HTMLElement, composer?: HTMLElement): string {
  let out = '';
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.nodeValue ?? '';
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node !== el && (isFloatingPopoverNode(node, composer) || isElementHidden(node, el))) return;
    for (const child of Array.from(node.childNodes)) {
      walk(child);
    }
  };
  walk(el);
  return out.replace(/\s+/g, '');
}

function isNonEmptyPillPart(el: HTMLElement, composer?: HTMLElement): boolean {
  if (getNonPopoverText(el, composer).length > 0) return true;
  if (el.matches('svg, img, input, i[class]')) return true;
  return Boolean(el.querySelector('svg, img, input, i[class]'));
}

function isPillAccessorySibling(el: HTMLElement, composer?: HTMLElement): boolean {
  if (!isNonEmptyPillPart(el, composer)) return false;
  const text = getNonPopoverText(el, composer);
  return text.length === 0 || text === '#' || CLOSE_GLYPH_RE.test(text);
}

function liftToPillContainer(
  node: HTMLElement,
  composer: HTMLElement,
  composerWidth: number,
): HTMLElement {
  const cleanText = getNonPopoverText(node, composer);
  let cur: HTMLElement = node;
  while (cur.parentElement && cur.parentElement !== composer) {
    const parent = cur.parentElement;
    if (parent.matches(COMPOSER_ROW_STOP_SELECTOR) || isFloatingPopoverNode(parent, composer)) {
      break;
    }
    if (composerWidth > 0) {
      const parentWidth = parent.getBoundingClientRect().width;
      if (parentWidth > composerWidth * 0.65) break;
    }
    const siblings = getNonPopoverElementChildren(parent, composer);
    const otherSiblingsValid = siblings.every(
      (sib) => sib === cur || isPillAccessorySibling(sib, composer),
    );
    if (!otherSiblingsValid) break;

    const curTag = cur.tagName.toUpperCase();
    const isBox = curTag === 'DIV' || curTag === 'BUTTON' || curTag === 'A';
    if (isBox && siblings.length <= 1 && !parent.classList.contains('bili-topic-search')) break;

    const parentText = getNonPopoverText(parent, composer);
    if (cleanText.length > 0 && parentText !== cleanText && !parentText.includes(cleanText)) {
      break;
    }
    if (parentText.length > Math.max(cleanText.length, 4) + 4) break;
    cur = parent;
  }
  return resolveComposerPill(cur, composer);
}

function shouldPreserveNativePillGeometry(pill: HTMLElement, composer: HTMLElement): boolean {
  if (pill.matches('.bili-topic-search, [class*="topic-search"]')) return true;
  const win = pill.ownerDocument?.defaultView;
  if (!win) return false;

  const walk = (parent: HTMLElement): boolean => {
    for (const child of Array.from(parent.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (isFloatingPopoverNode(child, composer) || isElementHidden(child, pill)) continue;
      if (win.getComputedStyle(child).position === 'absolute') return true;
      if (walk(child)) return true;
    }
    return false;
  };
  return walk(pill);
}

function tagMomentsOpenPopovers(doc: Document): void {
  const win = doc.defaultView;
  const openPopovers = new Set<HTMLElement>();
  if (win) {
    const candidates = doc.querySelectorAll<HTMLElement>(POTENTIAL_POPOVER_CANDIDATE_SELECTOR);
    for (const el of Array.from(candidates)) {
      if (el.hidden || el.style.display === 'none' || el.style.visibility === 'hidden') continue;
      const style = win.getComputedStyle(el);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        Number.parseFloat(style.opacity || '1') <= 0.05
      ) {
        continue;
      }
      if (style.position !== 'absolute' && style.position !== 'fixed') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width >= 88 && rect.height >= 40) {
        openPopovers.add(el);
      }
    }
  }
  syncBooleanDataAttr(doc, 'data-bui-moments-popover', openPopovers);
}

function syncBooleanDataAttr(
  root: ParentNode,
  attrName: string,
  nextTargets: Set<HTMLElement>,
): void {
  root.querySelectorAll<HTMLElement>(`[${attrName}]`).forEach((el) => {
    if (!nextTargets.has(el)) {
      el.removeAttribute(attrName);
    }
  });
  for (const el of nextTargets) {
    if (el.getAttribute(attrName) !== 'true') {
      el.setAttribute(attrName, 'true');
    }
  }
}

/**
 * Resolves exact visual "# 选择话题" trigger pill and "发布" submit button inside
 * .bili-dyn-publishing regardless of Bilibili's minified/BEM wrapper nesting,
 * while ignoring empty placeholder containers like <div class="bili-dyn-publishing__topic"></div>.
 */
function tagMomentsComposerControls(doc: Document): void {
  const composers = doc.querySelectorAll<HTMLElement>('.bili-dyn-publishing');
  for (const composer of Array.from(composers)) {
    const composerWidth = composer.getBoundingClientRect().width;
    const taggedPills = new Set<HTMLElement>();
    const taggedRows = new Set<HTMLElement>();

    const registerPill = (pill: HTMLElement): void => {
      if (!isNonEmptyPillPart(pill, composer)) return;
      for (const existing of taggedPills) {
        if (existing === pill || existing.contains(pill)) return;
      }
      for (const existing of Array.from(taggedPills)) {
        if (pill.contains(existing)) {
          taggedPills.delete(existing);
        }
      }
      taggedPills.add(pill);
    };

    // 1A. Treat visible compact .bili-topic-search as an atomic pill unit (never split its internal icon/input children)
    const topicSearches = composer.querySelectorAll<HTMLElement>('.bili-topic-search');
    for (const ts of Array.from(topicSearches)) {
      if (isElementHidden(ts, composer) || ts.closest(COMPOSER_BODY_EXCLUDE_SELECTOR)) continue;
      if (isInsideFloatingPopover(ts, composer)) continue;
      const rect = ts.getBoundingClientRect();
      if (composerWidth > 0 && rect.height > 56) {
        continue;
      }
      registerPill(ts);
    }

    // 1B. Discover other topic launchers / selected topic chips ("#话题 ×") via Text nodes (supports bare text next to icon <div>)
    const walker = doc.createTreeWalker(composer, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    while (textNode) {
      const nodeText = (textNode.nodeValue ?? '').replace(/\s+/g, '');
      const el = textNode.parentElement;
      textNode = walker.nextNode();
      if (!nodeText || nodeText.length > 40 || CLOSE_GLYPH_RE.test(nodeText) || nodeText === '#') {
        continue;
      }
      if (!el || el === composer) continue;
      if (el.closest(COMPOSER_BODY_EXCLUDE_SELECTOR)) continue;
      if (isElementHidden(el, composer) || isInsideFloatingPopover(el, composer)) continue;
      let alreadyCovered = false;
      for (const existing of taggedPills) {
        if (existing === el || existing.contains(el)) {
          alreadyCovered = true;
          break;
        }
      }
      if (alreadyCovered) continue;
      if (el.matches('[class*="close"], [class*="clear"], [class*="del"]')) continue;

      const cleanText = getNonPopoverText(el, composer);
      if (!cleanText || cleanText.length > 40 || CLOSE_GLYPH_RE.test(cleanText) || cleanText === '#') {
        continue;
      }
      const matchesTopicText =
        nodeText.includes('选择话题') ||
        /^#\S+/.test(nodeText) ||
        cleanText.includes('选择话题') ||
        /^#\S+/.test(cleanText);
      const insideTopicZone = Boolean(
        el.closest('.bili-dyn-publishing__topic, .bili-topic-selector, [class*="topic"]'),
      );
      if (!matchesTopicText && !insideTopicZone) continue;

      const pill = liftToPillContainer(el, composer, composerWidth);
      registerPill(pill);
    }

    // 1C. Support visible inline topic search <input> when not already covered by an atomic .bili-topic-search pill
    const topicInputs = composer.querySelectorAll<HTMLInputElement>(
      '.bili-dyn-publishing__topic input, .bili-topic-selector input',
    );
    for (const input of Array.from(topicInputs)) {
      if (['checkbox', 'radio', 'hidden', 'file'].includes(input.type)) continue;
      if (input.closest(COMPOSER_BODY_EXCLUDE_SELECTOR)) continue;
      if (isElementHidden(input, composer) || isInsideFloatingPopover(input, composer)) continue;
      let alreadyCovered = false;
      for (const existing of taggedPills) {
        if (existing.contains(input)) {
          alreadyCovered = true;
          break;
        }
      }
      if (alreadyCovered) continue;
      const pill = liftToPillContainer(input, composer, composerWidth);
      registerPill(pill);
    }

    for (const pill of taggedPills) {
      let ancestor = pill.parentElement;
      while (ancestor && ancestor !== composer) {
        if (!ancestor.matches(COMPOSER_ROW_STOP_SELECTOR) && !taggedPills.has(ancestor)) {
          taggedRows.add(ancestor);
        }
        ancestor = ancestor.parentElement;
      }
    }

    const nativeBoxPills = new Set<HTMLElement>();
    for (const pill of taggedPills) {
      if (shouldPreserveNativePillGeometry(pill, composer)) {
        nativeBoxPills.add(pill);
      }
    }

    syncBooleanDataAttr(composer, 'data-bui-moments-topic-pill', taggedPills);
    syncBooleanDataAttr(composer, 'data-bui-moments-topic-native-box', nativeBoxPills);
    syncBooleanDataAttr(composer, 'data-bui-moments-topic-row', taggedRows);

    // 2. "发布" / "定时发布" / "发布中..." submit button — diffed cleanly on Vue updates
    const nextPubBtns = new Set<HTMLElement>();
    const nextPubWraps = new Set<HTMLElement>();
    const PUB_CONTROL_SELECTOR =
      'button, [role="button"], .bili-button, [class*="pub"], [class*="submit"]';
    const PUB_BOX_CONTROL_SELECTOR =
      'button, [role="button"], .bili-button, div[class*="pub"], div[class*="submit"], a[class*="pub"], a[class*="submit"]';
    const candidates = composer.querySelectorAll<HTMLElement>(PUB_CONTROL_SELECTOR);
    for (const candidate of Array.from(candidates)) {
      if (isInsideFloatingPopover(candidate, composer)) continue;
      if (isElementHidden(candidate, composer)) continue;
      if (taggedRows.has(candidate) || taggedPills.has(candidate)) continue;
      if (candidate.closest('[data-bui-moments-topic-row], [data-bui-moments-topic-pill]')) {
        continue;
      }
      const text = (candidate.textContent ?? '').replace(/\s+/g, '');
      if (!PUBLISH_LABEL_RE.test(text)) continue;
      const btn = resolveComposerPill(candidate, composer);
      if (isElementHidden(btn, composer)) continue;
      if (!PUBLISH_LABEL_RE.test((btn.textContent ?? '').replace(/\s+/g, ''))) continue;
      if (!btn.matches('button, [role="button"]')) {
        const hasDeeperPubControl = Array.from(
          btn.querySelectorAll<HTMLElement>(PUB_BOX_CONTROL_SELECTOR),
        ).some(
          (desc) =>
            !isInsideFloatingPopover(desc, composer) &&
            !isElementHidden(desc, btn) &&
            PUBLISH_LABEL_RE.test((desc.textContent ?? '').replace(/\s+/g, '')),
        );
        if (hasDeeperPubControl) continue;
      }
      nextPubBtns.add(btn);
      if (candidate !== btn) {
        nextPubWraps.add(candidate);
      }
      break;
    }

    syncBooleanDataAttr(composer, 'data-bui-moments-pub-btn', nextPubBtns);
    syncBooleanDataAttr(composer, 'data-bui-moments-pub-wrap', nextPubWraps);

    const editorEl = composer.querySelector<HTMLElement>(
      '.bili-dyn-publishing__input, .bili-rich-textarea, [contenteditable="true"], [contenteditable=""], textarea',
    );
    const titleEl = composer.querySelector<HTMLElement>('.bili-dyn-publishing__title');
    const win = doc.defaultView;
    const nextFooterRows = new Set<HTMLElement>();
    for (const btn of nextPubBtns) {
      let footerRow = btn;
      while (footerRow.parentElement && footerRow.parentElement !== composer) {
        const parent = footerRow.parentElement;
        if (parent.matches('.bili-dyn-publishing__bd, .bili-dyn-publishing__content')) break;
        if (editorEl && parent.contains(editorEl)) break;
        if (titleEl && parent.contains(titleEl)) break;
        let containsTopic = false;
        for (const p of taggedPills) {
          if (parent.contains(p)) {
            containsTopic = true;
            break;
          }
        }
        if (containsTopic) break;
        for (const r of taggedRows) {
          if (parent.contains(r)) {
            containsTopic = true;
            break;
          }
        }
        if (containsTopic) break;
        footerRow = parent;
      }
      if (!win || win.getComputedStyle(footerRow).position !== 'absolute') {
        nextFooterRows.add(footerRow);
      }
      if (footerRow.parentElement && composerWidth > 0) {
        const footerRowRect = footerRow.getBoundingClientRect();
        for (const sib of Array.from(footerRow.parentElement.children)) {
          if (!(sib instanceof HTMLElement) || sib === footerRow) continue;
          if (editorEl && sib.contains(editorEl)) continue;
          if (taggedRows.has(sib) || taggedPills.has(sib)) continue;
          if (isElementHidden(sib, footerRow.parentElement)) continue;
          if (isFloatingPopoverNode(sib, composer)) continue;
          const sibRect = sib.getBoundingClientRect();
          const hasVerticalOverlap =
            Math.min(sibRect.bottom, footerRowRect.bottom) >
            Math.max(sibRect.top, footerRowRect.top);
          const isHorizontallySeparate =
            sibRect.right <= footerRowRect.left + 8 || sibRect.left >= footerRowRect.right - 8;
          if (
            sibRect.height > 0 &&
            hasVerticalOverlap &&
            isHorizontallySeparate &&
            Math.abs(sibRect.top - footerRowRect.top) <= 16
          ) {
            nextFooterRows.add(sib);
          }
        }
      }
    }

    syncBooleanDataAttr(composer, 'data-bui-moments-composer-footer', nextFooterRows);
  }
}

function tagNativeBacktopWidgets(doc: Document): void {
  const seeds = new Set<HTMLElement>();
  doc.querySelectorAll<HTMLElement>(NATIVE_BACKTOP_SELECTOR).forEach((el) => {
    if (!el.closest(BACKTOP_MAIN_GUARD_SELECTOR)) {
      seeds.add(el);
    }
  });

  // Bounded O(1) scan of non-stream direct children of body / #app / home / detail for classless "顶部" widgets
  const containers = [
    doc.body,
    doc.getElementById('app'),
    doc.querySelector<HTMLElement>('.bili-dyn-home--member'),
    doc.querySelector<HTMLElement>('.bili-dyn-detail'),
  ].filter((c): c is HTMLElement => Boolean(c));

  for (const container of containers) {
    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (
        child.matches(
          'main, aside, script, style, link, .bili-dyn-list, .bili-dyn-item, .bili-dyn-publishing, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-modal, [role="dialog"], [id^="bili-glass"]',
        )
      ) {
        continue;
      }
      if (
        child.querySelector(
          '.bili-dyn-item, .bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-detail, .opus-detail',
        )
      ) {
        continue;
      }
      const leaves = child.querySelectorAll<HTMLElement>('div, button, span');
      if (leaves.length > 24) continue;
      const checkNodes = leaves.length > 0 ? Array.from(leaves) : [child];
      for (const el of checkNodes) {
        if (el.querySelector('div, button, a')) continue;
        if (el.closest(BACKTOP_MAIN_GUARD_SELECTOR)) continue;
        const text = (el.textContent ?? '').replace(/\s+/g, '');
        if (BACKTOP_LABEL_RE.test(text)) {
          seeds.add(el);
          break;
        }
      }
    }
  }

  const nextBacktops = new Set<HTMLElement>();
  for (const seed of seeds) {
    if (seed.closest(BACKTOP_MAIN_GUARD_SELECTOR)) continue;
    let target = seed;
    let parent = target.parentElement;
    while (
      parent &&
      parent !== doc.body &&
      parent !== doc.documentElement &&
      parent.id !== 'app' &&
      parent.children.length === 1 &&
      !parent.matches(BACKTOP_STOP_SELF_SELECTOR) &&
      !parent.querySelector('.bili-dyn-item, .bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs')
    ) {
      target = parent;
      parent = target.parentElement;
    }
    if (!target.matches(BACKTOP_STOP_SELF_SELECTOR)) {
      nextBacktops.add(target);
    }
  }

  syncBooleanDataAttr(doc, 'data-bui-moments-backtop', nextBacktops);
}

const BG_SKIN_SELF_SKIP_SELECTOR =
  'main, aside, header, nav, footer, script, style, link, svg, canvas, iframe, .bili-dyn-home--member, .bili-dyn-list, .bili-dyn-item, .bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-modal, .vui_dialog, [role="dialog"], [data-bui-moments-popover="true"], [class*="mask"], [class*="modal"], [class*="dialog"], [class*="viewer"], [class*="preview"], [class*="pswp"]';
const BG_SKIN_DESCENDANT_SKIP_SELECTOR =
  'main, aside, button, a, input, textarea, [contenteditable], video, bili-comments, .bili-dyn-item, .bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-detail, .opus-detail, .bili-opus-view, .bili-modal, .vui_dialog, [role="dialog"]';
const BG_SKIN_CLASS_RE =
  /(?:^|[\s\-_])(?:bg|bgc|bg-img|bg-box|bg-wrap|bg-container|background|skin|theme-bg|home-bg|dyn-bg)(?:$|[\s\-_])/i;

function tagMomentsBackgroundSkins(doc: Document): void {
  const containers = new Set<HTMLElement>();
  const candidates: Array<HTMLElement | null | undefined> = [
    doc.body,
    doc.getElementById('app'),
    doc.querySelector<HTMLElement>('.bili-dyn-home--member')?.parentElement,
    doc.querySelector<HTMLElement>('.bili-dyn-home--member'),
    doc.querySelector<HTMLElement>('.bili-dyn-detail')?.parentElement,
    doc.querySelector<HTMLElement>('.opus-detail')?.parentElement,
  ];
  for (const c of candidates) {
    if (c instanceof HTMLElement) {
      containers.add(c);
    }
  }

  const win = doc.defaultView;
  const nextBgNodes = new Set<HTMLElement>();

  const inspectBgNode = (el: HTMLElement, depth: number): void => {
    if (
      el.id === 'bui-wallpaper-layer' ||
      el.id.startsWith('bili-glass') ||
      el.id.startsWith('bui-')
    ) {
      return;
    }
    if (el.matches(BG_SKIN_SELF_SKIP_SELECTOR)) return;
    if ((el.textContent ?? '').trim().length > 0) return;
    if (el.querySelector(BG_SKIN_DESCENDANT_SKIP_SELECTOR)) return;

    if (BG_SKIN_CLASS_RE.test(String(el.className || ''))) {
      nextBgNodes.add(el);
      return;
    }

    if (win) {
      const style = win.getComputedStyle(el);
      if (style.position === 'fixed' || style.position === 'absolute') {
        const z = Number.parseInt(style.zIndex, 10);
        const isLowZ = Number.isNaN(z) || z <= 10;
        const hasPaint =
          style.backgroundImage !== 'none' ||
          (style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
            style.backgroundColor !== 'transparent');
        if (isLowZ && hasPaint) {
          const rect = el.getBoundingClientRect();
          if (rect.width >= 300 && rect.height >= 200) {
            nextBgNodes.add(el);
            return;
          }
        }
      }
    }

    if (depth < 1 && el.children.length > 0 && el.children.length <= 6) {
      for (const nested of Array.from(el.children)) {
        if (nested instanceof HTMLElement) {
          inspectBgNode(nested, depth + 1);
        }
      }
    }
  };

  for (const container of containers) {
    for (const child of Array.from(container.children)) {
      if (child instanceof HTMLElement) {
        inspectBgNode(child, 0);
      }
    }
  }

  syncBooleanDataAttr(doc, 'data-bui-moments-bg', nextBgNodes);
}

/**
 * Non-invasively tags non-video & commercial ad dynamic items, resolves composer
 * topic/publish controls, expand toggles, native back-to-top widgets,
 * and injects transparent + notice-hiding CSS into open <bili-comments> ShadowRoots.
 */
export function tagMomentsDomStructure(
  doc: Document = document,
  options: { includeCommentsShadow?: boolean } = {},
): void {
  const { includeCommentsShadow = true } = options;

  const items = doc.querySelectorAll<HTMLElement>('.bili-dyn-list__item');
  for (const item of Array.from(items)) {
    const hasVideo = Boolean(item.querySelector(VIDEO_DYNAMIC_SELECTOR));
    if (hasVideo) {
      if (item.hasAttribute('data-bui-moments-nonvideo')) {
        item.removeAttribute('data-bui-moments-nonvideo');
      }
    } else if (item.dataset.buiMomentsNonvideo !== 'true') {
      item.dataset.buiMomentsNonvideo = 'true';
    }

    const hasAd = Boolean(item.querySelector(AD_DYNAMIC_SELECTOR));
    if (hasAd && !hasVideo) {
      if (item.dataset.buiMomentsAd !== 'true') {
        item.dataset.buiMomentsAd = 'true';
      }
    } else if (item.hasAttribute('data-bui-moments-ad')) {
      item.removeAttribute('data-bui-moments-ad');
    }
  }

  // Tag leaf "展开" / "收起" / "全文" toggles across both feed items and single-post detail pages (including icon-bearing spans)
  const postContainers = doc.querySelectorAll<HTMLElement>(
    '.bili-dyn-list__item, .bili-dyn-detail .bili-dyn-item, .opus-detail, .bili-opus-view',
  );
  for (const post of Array.from(postContainers)) {
    const textNodes = post.querySelectorAll<HTMLElement>(
      '.bili-rich-text span, .bili-rich-text div, .bili-rich-text a, .bili-rich-text button, .dyn-card-opus__summary span, .dyn-card-opus__summary div, .dyn-card-opus__summary a, .dyn-card-opus__summary button, .bili-dyn-card-opus__summary span, .bili-dyn-card-opus__summary div, .bili-dyn-card-opus__summary a, .bili-dyn-card-opus__summary button',
    );
    for (const el of Array.from(textNodes)) {
      const hasNestedBlocks = Boolean(el.querySelector('div, span, p, a, button'));
      const text = hasNestedBlocks ? '' : (el.textContent ?? '').replace(/\s+/g, '');
      if (!hasNestedBlocks && EXPAND_LABEL_RE.test(text)) {
        if (el.dataset.buiMomentsExpand !== 'true') {
          el.dataset.buiMomentsExpand = 'true';
        }
      } else if (el.hasAttribute('data-bui-moments-expand')) {
        el.removeAttribute('data-bui-moments-expand');
      }
    }
  }

  tagMomentsOpenPopovers(doc);
  tagMomentsComposerControls(doc);
  tagNativeBacktopWidgets(doc);
  tagMomentsBackgroundSkins(doc);
  if (includeCommentsShadow) {
    injectCommentsShadowStyles(doc, MOMENTS_COMMENTS_SHADOW_ATTR);
  }
}

export function markMomentsReadyIfHydrated(doc: Document = document, force = false): boolean {
  if (doc.documentElement.dataset.buiMomentsNative === 'true') {
    return false;
  }
  if (!force && doc.querySelector(MOMENTS_HYDRATED_SELECTOR) === null) {
    return false;
  }
  tagMomentsDomStructure(doc, { includeCommentsShadow: false });
  if (doc.documentElement.dataset.buiMomentsReady !== 'true') {
    doc.documentElement.dataset.buiMomentsReady = 'true';
  }
  return true;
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

export function clearMomentsItemTags(doc: Document = document): void {
  const tagged = doc.querySelectorAll<HTMLElement>(
    '[data-bui-moments-nonvideo], [data-bui-moments-ad], [data-bui-moments-topic-pill], [data-bui-moments-topic-native-box], [data-bui-moments-topic-row], [data-bui-moments-pub-btn], [data-bui-moments-pub-wrap], [data-bui-moments-composer-footer], [data-bui-moments-expand], [data-bui-moments-backtop], [data-bui-moments-popover], [data-bui-moments-bg]',
  );
  for (const el of Array.from(tagged)) {
    el.removeAttribute('data-bui-moments-nonvideo');
    el.removeAttribute('data-bui-moments-ad');
    el.removeAttribute('data-bui-moments-topic-pill');
    el.removeAttribute('data-bui-moments-topic-native-box');
    el.removeAttribute('data-bui-moments-topic-row');
    el.removeAttribute('data-bui-moments-pub-btn');
    el.removeAttribute('data-bui-moments-pub-wrap');
    el.removeAttribute('data-bui-moments-composer-footer');
    el.removeAttribute('data-bui-moments-expand');
    el.removeAttribute('data-bui-moments-backtop');
    el.removeAttribute('data-bui-moments-popover');
    el.removeAttribute('data-bui-moments-bg');
  }
}

/**
 * Idempotently injects the scoped Moments stylesheet into document.head.
 */
export function ensureMomentsStyleInjected(doc: Document = document): void {
  let styleEl = doc.getElementById(MOMENTS_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = MOMENTS_STYLE_ELEMENT_ID;
    (doc.head || doc.documentElement).appendChild(styleEl);
  }
  const css = buildMomentsStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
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
  doc.documentElement.removeAttribute(MOMENTS_READY_ATTR);
  doc.getElementById(MOMENTS_STYLE_ELEMENT_ID)?.remove();

  clearMomentsItemTags(doc);
  removeMomentsCommentsShadowStyles(doc);
}

/**
 * Generates scoped CSS for Moments Page (t.bilibili.com/*).
 * Preserves 100% of native Vue VDOM nodes, UP quick-filter, tabs, and inline comments.
 */
export function buildMomentsStyleCss(): string {
  const S = 'html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"])';
  const S_DARK =
    'html[data-bui-active="true"][data-bui-theme="dark"][data-bui-page="moments"]:not([data-bui-moments-native="true"])';
  const PUB_SUBMIT_WRAP =
    ':is([data-bui-moments-pub-wrap="true"], .bili-dyn-publishing__submit, .bili-dyn-publishing__pub, .bili-dyn-publishing__footer__pub, .bili-dyn-publishing__action.submit, .bili-dyn-publishing__action.pub, .bili-dyn-publishing [class*="publishing__pub"], .bili-dyn-publishing [class*="footer__pub"], .bili-dyn-publishing button[class*="submit"], .bili-dyn-publishing .bili-button.primary, .bili-dyn-publishing .bili-button--primary)';
  const PUB_SUBMIT_BTN = `:is([data-bui-moments-pub-btn="true"], ${PUB_SUBMIT_WRAP}:not([data-bui-moments-pub-wrap="true"]):not(:has(button, .bili-button, [data-bui-moments-pub-btn="true"])))`;
  const TOOLBAR_BTN_EXCL =
    ':not([data-bui-moments-pub-btn="true"]):not([data-bui-moments-pub-wrap="true"]):not(.submit):not(.pub):not(.primary):not(.bili-button--primary):not([class*="submit"]):not([class*="footer__pub"]):not([class*="publishing__pub"])';
  const TOPIC_POPOVER_INNER =
    ':is([data-bui-moments-popover="true"], .vui_popover-content, .bili-emoji-picker, .bili-dyn-emoji, .bili-dyn-publishing__emoji, .emoji-panel, .emoji-box, .bili-at-popup, .bili-dyn-at-panel, [role="menu"], [role="listbox"], [role="dialog"])';
  const TOPIC_PILL_ALL =
    ':is([data-bui-moments-topic-pill="true"]:not(:empty), .bili-dyn-publishing .bili-topic-search:not(:empty):not([data-bui-moments-topic-row="true"]):not(:has([data-bui-moments-topic-pill="true"])), .bili-topic-selector:not(:empty):not([data-bui-moments-topic-row="true"]):not(:has(> div, > button, > a)):not(:has([data-bui-moments-topic-pill="true"])))';
  const TOPIC_PILL_FLEX_BOX = `${TOPIC_PILL_ALL}:not(.bili-topic-search):not([class*="topic-search"]):not([data-bui-moments-topic-native-box="true"])`;

  return `
/* ===== GLOBAL MOMENTS CANVAS & BACKGROUND CLEANUP ===== */
${S} {
  --bg1_float: var(--bui-popover-bg);
  --bg2_float: var(--bui-popover-subtle);
}

/* Pre-hydration opacity cloak (preserves real layout geometry while preventing native flash) */
${S}:not([data-bui-moments-ready="true"]) body > :not(bili-glass-shell):not(bili-glass-moments-overlay):not(#bui-wallpaper-layer):not(script):not(style) {
  opacity: 0 !important;
  pointer-events: none !important;
}

${S} #app,
${S} .international-home,
${S} .bili-dyn-home,
${S} .bili-dyn-home--member,
${S} .bili-dyn-detail,
${S} .opus-detail,
${S} .bili-opus-view,
${S} .dyn-home,
${S} .bili-dyn-list,
${S} body > div:not(#bui-wallpaper-layer):not([id^="bili-glass"]):not(.bili-modal):not(.vui_dialog):not([role="dialog"]):not([class*="viewer"]):not([class*="pswp"]):not([data-bui-moments-popover="true"]),
${S} #app > div:not(.bili-modal):not(.vui_dialog):not([role="dialog"]):not([class*="viewer"]):not([class*="pswp"]):not([data-bui-moments-popover="true"]),
${S} #app > section,
${S} body > :not(#bui-wallpaper-layer):has(.bili-dyn-home--member, .bili-dyn-detail, .opus-detail, .bili-opus-view),
${S} #app > :has(.bili-dyn-home--member, .bili-dyn-detail, .opus-detail, .bili-opus-view),
${S} #app > * > :has(.bili-dyn-home--member, .bili-dyn-detail, .opus-detail, .bili-opus-view) {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  color: var(--bui-text-1);
}

${S} #app::before,
${S} #app::after,
${S} .bili-dyn-home::before,
${S} .bili-dyn-home--member::before {
  background: none !important;
  background-color: transparent !important;
  background-image: none !important;
}

${S} body > :is(.bg, .bgc, .bg-img),
${S} #app :is(.bg, .bgc, .bg-img, .bili-dyn-home__bg, .bili-dyn-home--member__bg, .bili-dyn-bg, .opus-bg):not(main *):not(.bili-dyn-item *):not(.bili-dyn-publishing *):not(.bili-dyn-up-list *):not(.bili-dyn-list-tabs *):not(.bili-dyn-detail *):not(.opus-detail *):not(.bili-opus-view *):not(.bili-modal *):not(.vui_dialog *):not([role="dialog"] *),
${S} [data-bui-moments-bg="true"] {
  display: none !important;
}

/* ===== 1. HIDE LEFT & RIGHT DISTRACTION SIDEBARS & ADS ===== */
${S} .bili-dyn-home > aside,
${S} .bili-dyn-home--member > aside.left,
${S} .bili-dyn-home--member > aside.right,
${S} .bili-dyn-version-control,
${S} .bili-footer,
${S} .international-footer,
${S} .bili-dyn-search-trendings,
${S} .bili-dyn-banner,
${S} .bili-dyn-ads,
${S} .bili-dyn-live-users,
${S} .topic-panel:not(.bili-dyn-publishing *),
${S} .palette-button-wrap,
${S} .bili-dyn-sidebar,
${S} .dyn-sidebar,
${S} .bili-sidebar,
${S} [class*="dyn-sidebar"],
${S} .bili-backtop,
${S} .back-top,
${S} .bili-dyn-backtop,
${S} [class*="backtop"],
${S} [class*="back-top"],
${S} :not(html):not(body):not(#app):not(main):not([class*="dyn-home"]):not([class*="dyn-list"]):not([class*="dyn-detail"]):not([class*="opus"]):has(> :is(.bili-backtop, .back-top, .bili-dyn-backtop, [class*="backtop"], [class*="back-top"]):only-child),
${S} [data-bui-moments-backtop="true"],
${S} [data-bui-moments-ad="true"],
${S}[data-bui-moments-video-only="true"] [data-bui-moments-nonvideo="true"] {
  display: none !important;
}

/* ===== 2. CENTERED SINGLE-COLUMN IMMERSIVE STREAM (MAX-WIDTH 740PX) ===== */
${S} .bili-dyn-home:not(:has(.bili-dyn-home--member)) {
  max-width: 740px !important;
  margin: 0 auto !important;
}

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
${S} .bili-dyn-detail,
${S} .opus-detail,
${S} .bili-opus-view {
  width: 100% !important;
  max-width: 740px !important;
  margin: 0 auto !important;
  min-width: 0 !important;
}

@media (min-width: 1720px) {
  ${S} .bili-dyn-home--member,
  ${S} .bili-dyn-home--member > main,
  ${S} .bili-dyn-detail,
  ${S} .opus-detail,
  ${S} .bili-opus-view {
    max-width: 820px !important;
  }
}

@media (min-width: 2160px) {
  ${S} .bili-dyn-home--member,
  ${S} .bili-dyn-home--member > main,
  ${S} .bili-dyn-detail,
  ${S} .opus-detail,
  ${S} .bili-opus-view {
    max-width: 860px !important;
  }
}

/* ===== 3. COMPOSER, HORIZONTAL UP AVATAR STRIP & STICKY CATEGORY TABS ===== */
${S} .bili-dyn-publishing,
${S} .bili-dyn-up-list {
  position: relative !important;
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  margin-bottom: 14px !important;
  color: var(--bui-text-1) !important;
  box-sizing: border-box !important;
}

/* Elevate stacking context when interacting with composer/UP-strip popovers above sticky tabs (z-index: 30) */
${S} .bili-dyn-publishing:is(:hover, :focus-within),
${S} .bili-dyn-publishing:has([data-bui-moments-popover="true"]) {
  z-index: 45 !important;
}

${S} .bili-dyn-up-list:is(:hover, :focus-within) {
  z-index: 35 !important;
}

${S} .bili-dyn-publishing {
  padding: 16px 18px !important;
}

${S} .bili-dyn-publishing__content,
${S} .bili-dyn-publishing__editor,
${S} .bili-dyn-publishing__bd,
${S} [data-bui-moments-composer-footer="true"],
${S} .bili-dyn-publishing__footer,
${S} .bili-dyn-publishing__tools,
${S} .bili-dyn-publishing__header {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1) !important;
}

${S} :is([data-bui-moments-composer-footer="true"], .bili-dyn-publishing__footer, .bili-dyn-publishing__tools, .bili-dyn-publishing__bottom):not([data-bui-moments-composer-footer="true"] *):not(.bili-dyn-publishing__footer *):not(.bili-dyn-publishing__bottom *):not(.bili-dyn-publishing__tools *) {
  margin-top: 14px !important;
}

/* Topic selector pill ("选择话题") inside composer — single clean capsule, never styling empty slots or outer wrapper rows */
${S} [data-bui-moments-topic-row="true"],
${S} .bili-dyn-publishing__topic:empty,
${S} .bili-topic-selector:empty,
${S} .bili-dyn-publishing__topic:has(> div, > button, > a),
${S} .bili-topic-selector:has(> div, > button, > a) {
  background: transparent !important;
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  border-radius: 0 !important;
}

${S} .bili-dyn-publishing__topic:empty,
${S} .bili-topic-selector:empty {
  height: auto !important;
  min-height: 0 !important;
}

${S} [data-bui-moments-topic-row="true"]::before,
${S} [data-bui-moments-topic-row="true"]::after,
${S} ${TOPIC_PILL_ALL}::before,
${S} ${TOPIC_PILL_ALL}::after {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

${S} ${TOPIC_PILL_ALL} {
  background: var(--bui-btn-secondary-bg) !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  background-image: none !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 999px !important;
  box-shadow: none !important;
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  transition: width 0.2s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease !important;
}

${S} ${TOPIC_PILL_FLEX_BOX} {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: fit-content !important;
  max-width: 100% !important;
  height: 28px !important;
  min-height: 28px !important;
  padding: 0 12px !important;
  margin: 0 !important;
  gap: 5px !important;
  box-sizing: border-box !important;
  white-space: nowrap !important;
}

${S} ${TOPIC_PILL_ALL}:is(:hover, .active):not(:focus-within) {
  background: var(--bui-accent-soft) !important;
  background-color: var(--bui-accent-soft) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

${S} ${TOPIC_PILL_ALL}:focus-within {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  border-color: var(--bui-accent-border) !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
}

${S} ${TOPIC_PILL_ALL} :is(div, span, i, p, a, button):not(${TOPIC_POPOVER_INNER}):not(${TOPIC_POPOVER_INNER} *) {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
}

${S} ${TOPIC_PILL_ALL} :is(div, button, a):not(${TOPIC_POPOVER_INNER}):not(${TOPIC_POPOVER_INNER} *) {
  background-image: none !important;
}

${S} ${TOPIC_PILL_ALL} :is(div, button, a):not(${TOPIC_POPOVER_INNER}):not(${TOPIC_POPOVER_INNER} *)::before,
${S} ${TOPIC_PILL_ALL} :is(div, button, a):not(${TOPIC_POPOVER_INNER}):not(${TOPIC_POPOVER_INNER} *)::after {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

${S} ${TOPIC_PILL_FLEX_BOX} > :is(div, button, a):not(${TOPIC_POPOVER_INNER}) {
  padding: 0 !important;
  margin: 0 !important;
}

${S} ${TOPIC_PILL_ALL} input:not([type="checkbox"]):not([type="radio"]):not(${TOPIC_POPOVER_INNER} *) {
  background: transparent !important;
  background-color: transparent !important;
  border: none !important;
  outline: none !important;
  box-shadow: none !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  caret-color: var(--bui-accent) !important;
}

${S} ${TOPIC_PILL_FLEX_BOX} input:not([type="checkbox"]):not([type="radio"]):not(${TOPIC_POPOVER_INNER} *) {
  margin: 0 !important;
  padding: 0 !important;
  height: 100% !important;
}

/* Composer & Repost-modal title and single non-overflowing rich-text editor box */
${S} .bili-dyn-publishing__title {
  background: transparent !important;
  margin: 10px 0 !important;
  padding: 2px 2px 8px !important;
  border-bottom: 1px solid var(--bui-divider) !important;
  box-sizing: border-box !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
}

${S} .bili-dyn-publishing__title input {
  background: transparent !important;
  border: none !important;
  outline: none !important;
  width: 100% !important;
  box-sizing: border-box !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
}

${S} .bili-dyn-publishing__input:has(.bili-rich-textarea) {
  background: transparent !important;
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  margin: 0 !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea,
${S} .bili-dyn-publishing__input:not(:has(.bili-rich-textarea)) {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  background-image: none !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 12px !important;
  padding: 10px 14px !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease !important;
}

${S} .bili-rich-textarea :is(.bili-rich-textarea, .bili-dyn-publishing__input) {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  margin: 0 !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea:focus-within,
${S} .bili-dyn-publishing__input:not(:has(.bili-rich-textarea)):focus-within {
  background-color: var(--bui-glass-bg-elevated) !important;
  border-color: var(--bui-accent-border) !important;
  box-shadow: 0 0 0 3px var(--bui-accent-soft) !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner *,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) [contenteditable],
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) [contenteditable] *,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) textarea,
${S} :is(.bili-rich-textarea, .bili-dyn-publishing__input) input:not([type="checkbox"]):not([type="radio"]) {
  background-color: transparent !important;
  border-color: transparent !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  caret-color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea :is([class*="topic"], [class*="at"], a) {
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner::before,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner:empty::before,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea [data-placeholder]::before,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) textarea::placeholder,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) input::placeholder,
${S} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) [class*="placeholder"] {
  color: var(--bui-text-3) !important;
  -webkit-text-fill-color: var(--bui-text-3) !important;
  opacity: 0.92 !important;
}

${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner::before,
${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea__inner:empty::before,
${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea [data-placeholder]::before,
${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) textarea::placeholder,
${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) input::placeholder,
${S_DARK} :is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) [class*="placeholder"] {
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  opacity: 0.78 !important;
}

/* Composer toolbar icons, word counter, visibility setting & submit button */
${S} .bili-dyn-publishing__action${TOOLBAR_BTN_EXCL},
${S} .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL},
${S} .bili-dyn-publishing__setting,
${S} .bili-dyn-publishing__tools [class*="icon"],
${S} .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL} {
  color: var(--bui-text-2) !important;
  -webkit-text-fill-color: var(--bui-text-2) !important;
  transition: color 0.15s ease, background-color 0.15s ease !important;
}

${S} .bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}:hover,
${S} .bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}.active,
${S} .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL}:hover,
${S} .bili-dyn-publishing__setting:hover,
${S} .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL}:hover {
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
  background-color: var(--bui-accent-soft) !important;
  border-radius: 8px !important;
}

${S} .bili-dyn-publishing__words,
${S} .bili-dyn-publishing [class*="word-count"],
${S} .bili-dyn-publishing [class*="char-count"] {
  color: var(--bui-text-3) !important;
  -webkit-text-fill-color: var(--bui-text-3) !important;
}

/* Scoped SVG currentColor sync on composer toolbar/topic buttons only (preserves transparent hitboxes, open popovers & upload delete badges) */
${S} :is(.bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__setting, .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__topic, .bili-topic-selector, [data-bui-moments-topic-pill="true"]) svg:not(${TOPIC_POPOVER_INNER} *) {
  color: currentColor !important;
}

${S} :is(.bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__setting, .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__topic, .bili-topic-selector, [data-bui-moments-topic-pill="true"]) svg:not(${TOPIC_POPOVER_INNER} *) [fill]:not([fill="none"]):not([fill="transparent"]),
${S} :is(.bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__setting, .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__topic, .bili-topic-selector, [data-bui-moments-topic-pill="true"]) svg:not(${TOPIC_POPOVER_INNER} *):not([fill="none"]) path:not([fill="none"]):not([fill="transparent"]):not([stroke]) {
  fill: currentColor !important;
}

${S} :is(.bili-dyn-publishing__action${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__launcher${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__setting, .bili-dyn-publishing__tools button${TOOLBAR_BTN_EXCL}, .bili-dyn-publishing__topic, .bili-topic-selector, [data-bui-moments-topic-pill="true"]) svg:not(${TOPIC_POPOVER_INNER} *) [stroke]:not([stroke="none"]):not([stroke="transparent"]) {
  stroke: currentColor !important;
}

${S} ${PUB_SUBMIT_WRAP}:has(button, .bili-button) {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
}

${S} ${PUB_SUBMIT_BTN} {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  padding: 0 18px !important;
  background: var(--bui-accent) !important;
  background-color: var(--bui-accent) !important;
  border: 1px solid transparent !important;
  border-radius: 999px !important;
  color: var(--bui-accent-fg) !important;
  -webkit-text-fill-color: var(--bui-accent-fg) !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  box-shadow: 0 3px 10px var(--bui-accent-soft) !important;
  transition: background-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease !important;
}

${S} ${PUB_SUBMIT_BTN} :is(span, div) {
  background: transparent !important;
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
}

${S} ${PUB_SUBMIT_BTN}:hover:not(.disabled):not(:disabled):not([disabled]) {
  background: var(--bui-accent-hover) !important;
  background-color: var(--bui-accent-hover) !important;
  transform: translateY(-0.5px);
}

${S} ${PUB_SUBMIT_BTN}:is(.disabled, :disabled, [disabled]) {
  background: var(--bui-accent-soft) !important;
  background-color: var(--bui-accent-soft) !important;
  border: 1px solid var(--bui-accent-border) !important;
  color: var(--bui-accent) !important;
  -webkit-text-fill-color: var(--bui-accent) !important;
  box-shadow: none !important;
  opacity: 0.65 !important;
  cursor: not-allowed !important;
}

${S} .bili-pics-uploader__add,
${S} .bili-dyn-publishing [class*="pics-uploader__add"] {
  background-color: var(--bui-btn-secondary-bg) !important;
  border-color: var(--bui-divider) !important;
  color: var(--bui-text-2) !important;
}

/* Horizontal UP Avatar Quick-Filter Strip */
${S} .bili-dyn-up-list {
  padding: 14px 16px !important;
}

${S} .bili-dyn-up-list__window,
${S} .bili-dyn-up-list__content {
  background: transparent !important;
}

${S} .bili-dyn-up-list__window::before,
${S} .bili-dyn-up-list__window::after,
${S} .bili-dyn-up-list__mask {
  background: none !important;
  display: none !important;
}

${S} .bili-dyn-up-list__nav:has(button, [class*="btn"]) {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}

${S} .bili-dyn-up-list__nav:not(:has(button, [class*="btn"])),
${S} .bili-dyn-up-list__nav__btn,
${S} .bili-dyn-up-list__btn {
  background: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  border-radius: 999px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} .bili-dyn-up-list__item__face.all {
  background-color: var(--bui-accent-soft) !important;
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
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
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
  background: transparent !important;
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
${S} :is(.bili-dyn-list-notification, .bili-dyn-new-notice, [class*="dyn-list-notification"]):not(:is(.bili-dyn-list-notification, .bili-dyn-new-notice, [class*="dyn-list-notification"]) *) {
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

${S} :is(.bili-dyn-list, .bili-dyn-up-list, main) :is(.bili-skeleton, .bili-dyn-skeleton, [class*="dyn-skeleton"], [class*="item-skeleton"]) {
  background: var(--bui-glass-bg) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
}

${S} .bili-dyn-list__item,
${S} .bili-dyn-item {
  position: relative !important;
}

${S} .bili-dyn-item {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  margin-bottom: 14px !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.18s ease, box-shadow 0.18s ease !important;
}

/* Keep hovered/focused dynamic card menus & inline comment pickers above later sibling cards */
${S} :is(.bili-dyn-list__item, .bili-dyn-item):has([data-bui-moments-popover="true"]) {
  z-index: 25 !important;
}

${S} :is(.bili-dyn-list__item, .bili-dyn-item):is(:hover, :focus-within) {
  z-index: 26 !important;
}

${S} .bili-dyn-item .bili-dyn-item,
${S} :is(.bili-dyn-publishing, .bili-dyn-item, .opus-detail__content, .bili-opus-view):has(.bili-modal, .vui_dialog, [role="dialog"]) {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

${S} .bili-dyn-item:hover {
  border-color: var(--bui-accent-border) !important;
}

${S} .bili-dyn-title__text:not(.bili-dyn-title__text--vip),
${S} .bili-dyn-author__name:not([class*="vip"]),
${S} .opus-module-author__name:not([class*="vip"]) {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-time,
${S} .bili-dyn-time *,
${S} .bili-dyn-pub-time,
${S} .bili-dyn-pub-time *,
${S} .bili-dyn-item__desc,
${S} .bili-dyn-item__desc *,
${S} .bili-dyn-item__header :is([class*="time"], [class*="desc"], [class*="pub-text"]),
${S} .opus-module-author__pub,
${S} .opus-module-author__pub * {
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
${S} .bili-dyn-card-opus__title,
${S} .dyn-card-opus__summary,
${S} .bili-dyn-card-opus__summary {
  color: var(--bui-text-1) !important;
  line-height: 1.65 !important;
}

${S} :is(.bili-rich-text__content, .dyn-card-opus__summary, .bili-dyn-card-opus__summary) :is(span, p, div):not(a):not([data-bui-moments-expand="true"]):not([class*="topic"]):not([class*="at"]):not([class*="link"]):not([class*="action"]):not([class*="fold"]):not([class*="expand"]):not([class*="ViewMore"]):not([class*="goods"]):not([class*="lottery"]):not([class*="vote"]):not(:is(a, [data-bui-moments-expand="true"], [class*="topic"], [class*="at"], [class*="link"], [class*="action"], [class*="fold"], [class*="expand"], [class*="ViewMore"], [class*="goods"], [class*="lottery"], [class*="vote"]) *) {
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-card-invalid,
${S} .bili-dyn-item [class*="invalid"] {
  color: var(--bui-text-2) !important;
}

${S} .bili-dyn-orig-author,
${S} .dyn-orig-author,
${S} .bili-dyn-item [class*="orig-author"],
${S} :is(.bili-dyn-orig-author, .dyn-orig-author, .bili-dyn-item [class*="orig-author"]) :is(span, div, time):not(a *):not([class*="name"]):not([class*="title"]):not([class*="face"]):not([class*="avatar"]) {
  color: var(--bui-text-2) !important;
}

${S} [data-bui-moments-expand="true"],
${S} .bili-rich-text-topic,
${S} .bili-rich-text-module.topic,
${S} .bili-rich-text-module.at,
${S} .bili-rich-text-link,
${S} .bili-rich-text__action,
${S} .dyn-card-opus__action,
${S} .dyn-card-opus__summary__action,
${S} .bili-Paragraph__action,
${S} .dyn-card-opus__summary [class*="action"],
${S} .dyn-card-opus__summary [class*="fold"],
${S} .dyn-card-opus__summary [class*="expand"],
${S} .bili-dyn-item [class*="summary__action"],
${S} .bili-dyn-item [class*="rich-text__action"],
${S} .bili-dyn-item [class*="ViewMore"],
${S} .bili-dyn-orig-author__name,
${S} .dyn-orig-author__name,
${S} :is(.bili-dyn-orig-author, .dyn-orig-author, .bili-dyn-item [class*="orig-author"]) :is([class*="name"], [class*="title"], a[href*="space.bilibili.com"]:not([class*="face"]):not([class*="avatar"])):not(:has(img, picture, canvas, .bili-avatar)),
${S} .bili-dyn-topic,
${S} .dyn-orig-topic,
${S} .bili-dyn-content__orig__topic,
${S} .bili-dyn-item [class*="dyn-topic"] {
  color: var(--bui-accent) !important;
  font-weight: 500 !important;
}

${S} [data-bui-moments-expand="true"] {
  cursor: pointer !important;
}

${S} :is(.bili-dyn-topic, .dyn-orig-topic, .bili-dyn-content__orig__topic) svg [fill]:not([fill="none"]):not([fill="transparent"]) {
  fill: currentColor !important;
}

/* Normal Opus text/image posts render flush inside .bili-dyn-item (never wrapped in an unpadded inner border box) */
${S} .dyn-card-opus,
${S} .bili-dyn-card-opus {
  background: transparent !important;
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
  color: var(--bui-text-1) !important;
}

/* Nested forwarded quotes & embedded cards (ZERO nested backdrop-filter) */
${S} .bili-dyn-content__orig.reference,
${S} .dyn-orig.reference,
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
${S} .bili-dyn-card-link-common,
${S} .bili-dyn-card-live,
${S} .bili-dyn-card-reserve,
${S} .dyn-reserve,
${S} .bili-dyn-card-vote,
${S} .dyn-vote,
${S} .bili-dyn-card-ugc,
${S} .bili-dyn-card-medialist,
${S} .bili-dyn-card-audio,
${S} .bili-dyn-upower-lottery,
${S} .dyn-upower-lottery,
${S} .bili-dyn-upower-qa,
${S} .dyn-upower-qa,
${S} .bili-dyn-card-blocked,
${S} .dyn-blocked {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  color: var(--bui-text-1) !important;
  transition: border-color 0.16s ease, box-shadow 0.16s ease !important;
}

/* Goods recommendation block ("UP主的推荐"): unwrap outer container, pill-badge the header, elevate only the inner product card */
${S} .bili-dyn-card-goods,
${S} .dyn-goods {
  background: transparent !important;
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
  color: var(--bui-text-1) !important;
}

${S} :is(.bili-dyn-card-goods, .dyn-goods) > :is([class*="__header"], [class*="__head"], [class*="__title"]):first-child {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  margin: 2px 0 8px !important;
  padding: 3px 10px !important;
  border-radius: 999px !important;
  background-color: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  color: var(--bui-text-2) !important;
  font-size: 12px !important;
  font-weight: 500 !important;
  line-height: 1.3 !important;
}

${S} :is(.bili-dyn-card-goods, .dyn-goods) > :is([class*="__header"], [class*="__head"], [class*="__title"]):first-child :is(svg, i) {
  color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-card-goods, .dyn-goods) :is([class*="__wrap"], [class*="__card"], [class*="__item"]):not(:is([class*="__wrap"], [class*="__card"], [class*="__item"]) *),
${S} :is(.bili-dyn-card-goods, .dyn-goods):not(:has([class*="__wrap"], [class*="__card"], [class*="__item"])) > :last-child:not(:only-child),
${S} :is(.bili-dyn-card-goods, .dyn-goods):not(:has([class*="__wrap"], [class*="__card"], [class*="__item"])):has(> :only-child) {
  background: var(--bui-glass-bg-elevated) !important;
  background-color: var(--bui-glass-bg-elevated) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  color: var(--bui-text-1) !important;
}

${S} :is(.bili-dyn-card-goods, .dyn-goods) :is([class*="__price"], [class*="price"]) {
  color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-card-goods, .dyn-goods) :is([class*="jump-btn"], [class*="buy"], [class*="__btn"]:not([class*="nav"]):not([class*="prev"]):not([class*="next"]):not([class*="close"])) {
  background-color: var(--bui-accent) !important;
  color: var(--bui-accent-fg) !important;
  border-radius: 999px !important;
}

${S} :is(.bili-dyn-card-video, .bili-dyn-card-pgc, .bili-dyn-card-article, .bili-dyn-card-music, .bili-dyn-card-common, .bili-dyn-card-link-common, .bili-dyn-card-live, .bili-dyn-card-reserve, .dyn-reserve, .bili-dyn-upower-qa, .dyn-upower-qa):hover {
  border-color: var(--bui-accent-border) !important;
}

/* Neutralize hardcoded white/light inner card bodies while preserving cover scrims, badges, buttons & vote option bars */
${S} :is([class*="bili-dyn-card-"], .dyn-card-opus, .dyn-reserve, .dyn-vote, .dyn-goods, .bili-dyn-upower-lottery, .dyn-upower-lottery, .bili-dyn-upower-qa, .dyn-upower-qa, .bili-dyn-card-blocked, .dyn-blocked) :is([class*="__body"], [class*="__info"], [class*="__content"], [class*="__main"]):not([class*="cover"]):not([class*="mask"]):not([class*="badge"]):not([class*="option"]):not([class*="progress"]):not([class*="bar"]):not([class*="btn"]) {
  background: transparent !important;
  background-color: transparent !important;
}

${S} :is([class*="bili-dyn-card-"]:not(.bili-dyn-card-goods), .dyn-reserve, .dyn-vote, .bili-dyn-upower-lottery, .dyn-upower-lottery, .bili-dyn-upower-qa, .dyn-upower-qa, .bili-dyn-card-blocked, .dyn-blocked) :is([class*="__wrap"], [class*="__card"]):not([class*="cover"]):not([class*="mask"]):not([class*="badge"]):not([class*="btn"]) {
  background: transparent !important;
  background-color: transparent !important;
  border-color: transparent !important;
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

${S} :is([class*="bili-dyn-card-"], .dyn-card-opus, .dyn-reserve, .dyn-vote, .dyn-goods, .bili-dyn-upower-lottery, .dyn-upower-lottery, .bili-dyn-upower-qa, .dyn-upower-qa, .bili-dyn-card-blocked, .dyn-blocked) [class*="__title"] {
  color: var(--bui-text-1) !important;
}

${S} :is([class*="bili-dyn-card-"], .dyn-card-opus, .dyn-reserve, .dyn-vote, .dyn-goods, .bili-dyn-upower-lottery, .dyn-upower-lottery, .bili-dyn-upower-qa, .dyn-upower-qa, .bili-dyn-card-blocked, .dyn-blocked) :is([class*="__desc"], [class*="__stat"], [class*="__stat"] *, [class*="__sub"], [class*="__author"], [class*="__count"], [class*="__time"], [class*="__meta"], [class*="__tips"], [class*="__hint"], [class*="__num"]):not([class*="cover"] *):not([class*="mask"] *):not([class*="badge"] *):not([class*="btn"] *) {
  color: var(--bui-text-2) !important;
}

/* Opus single-post detail pages (t.bilibili.com/opus/*) dark-mode safe frosted surface & typography */
${S} :is(.opus-detail:not(:has(.bili-dyn-item)) .opus-detail__content, .bili-opus-view:not(:has(.bili-dyn-item))):not(:is(.opus-detail__content, .bili-opus-view) *) {
  background: var(--bui-glass-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-glass-border) !important;
  border-radius: 18px !important;
  box-shadow: var(--bui-glass-shadow) !important;
  padding: 22px 26px !important;
  color: var(--bui-text-1) !important;
  box-sizing: border-box !important;
}

${S} .opus-module-title,
${S} .opus-module-content,
${S} .opus-module-content :is(p, span, li, h1, h2, h3, h4, blockquote):not(a):not([class*="topic"]):not([class*="hl"]) {
  color: var(--bui-text-1) !important;
}

${S} .opus-module-bottom,
${S} .opus-module-bottom * {
  color: var(--bui-text-2) !important;
}

${S} :is(.bili-dyn-card-vote, .dyn-vote) :is([class*="option"], [class*="choice"]):not(:is([class*="option"], [class*="choice"]) *) {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 10px !important;
  color: var(--bui-text-1) !important;
}

/* Topic / game / location tag pills & rectangular attachment bars on dynamic cards */
${S} .bili-dyn-tag,
${S} .dyn-tag {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 999px !important;
  color: var(--bui-text-2) !important;
}

${S} .bili-dyn-item [class*="additional-bar"]:has(.dyn-goods, .bili-dyn-card-goods, [class*="dyn-card"]) {
  background: transparent !important;
  border: none !important;
  padding: 0 !important;
}

${S} .bili-dyn-item [class*="additional-bar"]:not(:has(.dyn-goods, .bili-dyn-card-goods, [class*="dyn-card"])):not([class*="additional-bar"] *) {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 12px !important;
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
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-2) !important;
  transition: color 0.16s ease !important;
}

${S} .bili-dyn-action:hover {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-accent) !important;
}

${S} .bili-dyn-action.active {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-accent) !important;
  font-weight: 600 !important;
}

${S} .bili-dyn-action :is(svg, i:not(:has(svg)), .bili-dyn-action__icon:not(:has(svg, i))) {
  color: currentColor !important;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), color 0.16s ease !important;
}

${S} .bili-dyn-action:hover :is(svg, i:not(:has(svg)), .bili-dyn-action__icon:not(:has(svg, i))) {
  transform: translateY(-1px) scale(1.08);
}

${S} .bili-dyn-action:active :is(svg, i:not(:has(svg)), .bili-dyn-action__icon:not(:has(svg, i))) {
  transform: scale(0.93);
}

@media (prefers-reduced-motion: reduce) {
  ${S} .bili-dyn-action :is(svg, i:not(:has(svg)), .bili-dyn-action__icon:not(:has(svg, i))) {
    transition: none !important;
    transform: none !important;
  }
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
  --text4: var(--bui-text-3);
  --graph_weak: var(--bui-text-3);
  --graph_icon: var(--bui-text-2);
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

/* Dark-mode safe modals, user hover cards, emoji pickers, open topic/mention panels & popovers on t.bilibili.com */
${S} .bili-modal,
${S} .vui_dialog,
${S} .vui_popover-content:not([data-bui-moments-topic-pill="true"]):not([data-bui-moments-topic-row="true"]),
${S} .bili-dyn-more__menu,
${S} .bili-user-profile,
${S} .bili-user-profile-view,
${S} [role="dialog"]:not([data-bui-moments-topic-pill="true"]):not([data-bui-moments-topic-row="true"]) {
  background: var(--bui-popover-bg) !important;
  -webkit-backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  backdrop-filter: var(--bui-glass-filter, blur(var(--bui-glass-blur, 16px))) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
}

${S} :is(.bili-modal, .vui_dialog, .bili-dyn-forward) :is(.bili-modal__header, .bili-modal__body, .bili-modal__footer, .bili-dyn-forward__body, .bili-dyn-forward__header, .bili-dyn-forward__footer) {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--bui-text-1) !important;
}

${S} .bili-dyn-forward__orig,
${S} .bili-modal [class*="forward__orig"] {
  background: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 12px !important;
  color: var(--bui-text-1) !important;
}

${S} :is([data-bui-moments-popover="true"], .bili-emoji-picker, .bili-dyn-emoji, .bili-dyn-publishing__emoji, .emoji-panel, .emoji-box, .bili-at-popup, .bili-dyn-at-panel, :is(.bili-dyn-publishing, .bili-dyn-item__panel) :is([class*="emoji-picker"], [class*="emoji-panel"], [class*="at-panel"])):not(img):not(button):not([role="button"]):not([class*="btn"]):not([data-bui-moments-topic-pill="true"]):not([data-bui-moments-topic-row="true"]):not(:is([data-bui-moments-popover="true"], .bili-emoji-picker, .bili-dyn-emoji, .bili-dyn-publishing__emoji, .emoji-panel, .emoji-box, .bili-at-popup, .bili-dyn-at-panel, [class*="emoji-picker"], [class*="emoji-panel"], [class*="at-panel"]) *) {
  background: var(--bui-popover-bg) !important;
  background-color: var(--bui-popover-bg) !important;
  border: 1px solid var(--bui-btn-secondary-border) !important;
  border-radius: 16px !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  box-shadow: var(--bui-glass-shadow) !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

/* Readable dark/light internals for menus, emoji tabs, open topic search inputs & @mention lists */
${S} :is([data-bui-moments-popover="true"], .bili-at-popup, .bili-dyn-at-panel) input:not([type="checkbox"]):not([type="radio"]):not([data-bui-moments-topic-pill="true"] *) {
  background-color: var(--bui-btn-secondary-bg) !important;
  border: 1px solid var(--bui-divider) !important;
  border-radius: 8px !important;
  color: var(--bui-text-1) !important;
  -webkit-text-fill-color: var(--bui-text-1) !important;
  caret-color: var(--bui-accent) !important;
}

${S} :is(.bili-dyn-more__menu, [data-bui-moments-popover="true"], .bili-at-popup, .bili-dyn-at-panel) :is([class*="__item"], [class*="item"], li):not([data-bui-moments-topic-pill="true"]):not([data-bui-moments-topic-pill="true"] *) {
  color: var(--bui-text-1) !important;
}

${S} :is(.bili-dyn-more__menu, [data-bui-moments-popover="true"], .bili-at-popup, .bili-dyn-at-panel) :is([class*="__item"], [class*="item"], li):not([data-bui-moments-topic-pill="true"]):not([data-bui-moments-topic-pill="true"] *):hover {
  background: var(--bui-popover-hover) !important;
}

${S} :is(.bili-emoji-picker, .bili-dyn-emoji, .bili-dyn-publishing__emoji, .emoji-panel, .emoji-box) :is([class*="__tabs"], .tabs, .tab-bar) {
  background: var(--bui-popover-subtle) !important;
  border-top: 1px solid var(--bui-divider) !important;
}

${S} :is(.bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-item, .opus-detail__content, .bili-opus-view, .bili-modal, .vui_dialog) :is(.bili-modal, .vui_dialog, .vui_popover-content, .bili-dyn-more__menu, .bili-user-profile, .bili-user-profile-view, [role="dialog"]) {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
`.trim();
}
