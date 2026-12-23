import {
  ensureMomentsStyleInjected,
  MOMENTS_STYLE_ELEMENT_ID,
} from '../adapters/moments/moments-adapter';
import type { PageId } from '../adapters/registry';
import {
  buildSearchStyleCss,
  SEARCH_STYLE_ELEMENT_ID,
} from '../adapters/search/search-adapter';
import {
  buildSpaceStyleCss,
  SPACE_STYLE_ELEMENT_ID,
} from '../adapters/space/space-adapter';
import {
  buildVideoStyleCss,
  VIDEO_STYLE_ELEMENT_ID,
} from '../adapters/video/video-adapter';
import { EARLY_STYLE_ELEMENT_ID } from './early-state';

export const EARLY_PAGE_MASK_STYLE_ID = 'bui-early-page-mask';

const EARLY_PAGE_MASK_CSS = `
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) body > :not(bili-glass-home):not(bili-glass-shell):not(bili-glass-library):not(bili-glass-video-overlay):not(#bui-wallpaper-layer):not(script):not(style),
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) body > :not(bili-glass-library):not(bili-glass-shell):not(bili-glass-home):not(bili-glass-video-overlay):not(#bui-wallpaper-layer):not(script):not(style) {
  display: none !important;
}
`.trim();

const ALL_PAGE_STYLE_IDS = [
  EARLY_PAGE_MASK_STYLE_ID,
  MOMENTS_STYLE_ELEMENT_ID,
  SPACE_STYLE_ELEMENT_ID,
  VIDEO_STYLE_ELEMENT_ID,
  SEARCH_STYLE_ELEMENT_ID,
] as const;

const PROMOTED_EARLY_STYLE_IDS = [
  EARLY_STYLE_ELEMENT_ID,
  EARLY_PAGE_MASK_STYLE_ID,
  MOMENTS_STYLE_ELEMENT_ID,
  SPACE_STYLE_ELEMENT_ID,
  VIDEO_STYLE_ELEMENT_ID,
  SEARCH_STYLE_ELEMENT_ID,
] as const;

export function isPromotedEarlyStyleNode(node: Node): boolean {
  return (
    node instanceof HTMLStyleElement &&
    (PROMOTED_EARLY_STYLE_IDS as readonly string[]).includes(node.id)
  );
}

function upsertEarlyStyle(doc: Document, id: string, css: string): void {
  let styleEl = doc.getElementById(id) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = id;
    (doc.head || doc.documentElement).appendChild(styleEl);
  }
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function getTargetStyleId(pageId: PageId): string {
  switch (pageId) {
    case 'home':
    case 'library':
      return EARLY_PAGE_MASK_STYLE_ID;
    case 'moments':
      return MOMENTS_STYLE_ELEMENT_ID;
    case 'space':
      return SPACE_STYLE_ELEMENT_ID;
    case 'video':
      return VIDEO_STYLE_ELEMENT_ID;
    case 'search':
      return SEARCH_STYLE_ELEMENT_ID;
  }
}

export function syncEarlyPageStyles(
  doc: Document,
  pageId: PageId | null,
  active: boolean,
): void {
  if (!active || pageId !== 'moments') {
    doc.documentElement.removeAttribute('data-bui-moments-ready');
  }

  if (!active || !pageId) {
    for (const id of ALL_PAGE_STYLE_IDS) {
      doc.getElementById(id)?.remove();
    }
    return;
  }

  const targetId = getTargetStyleId(pageId);
  for (const id of ALL_PAGE_STYLE_IDS) {
    if (id !== targetId) {
      doc.getElementById(id)?.remove();
    }
  }

  const dataset = doc.documentElement.dataset;

  if (pageId === 'home') {
    if (dataset.buiHomeNative === 'true') {
      doc.getElementById(EARLY_PAGE_MASK_STYLE_ID)?.remove();
    } else {
      upsertEarlyStyle(doc, EARLY_PAGE_MASK_STYLE_ID, EARLY_PAGE_MASK_CSS);
    }
    return;
  }

  if (pageId === 'library') {
    if (dataset.buiLibraryNative === 'true') {
      doc.getElementById(EARLY_PAGE_MASK_STYLE_ID)?.remove();
    } else {
      upsertEarlyStyle(doc, EARLY_PAGE_MASK_STYLE_ID, EARLY_PAGE_MASK_CSS);
    }
    return;
  }

  if (pageId === 'moments') {
    if (dataset.buiMomentsNative === 'true') {
      doc.getElementById(MOMENTS_STYLE_ELEMENT_ID)?.remove();
    } else {
      ensureMomentsStyleInjected(doc);
    }
    return;
  }

  if (pageId === 'space') {
    if (dataset.buiSpaceNative === 'true') {
      doc.getElementById(SPACE_STYLE_ELEMENT_ID)?.remove();
    } else {
      upsertEarlyStyle(doc, SPACE_STYLE_ELEMENT_ID, buildSpaceStyleCss());
    }
    return;
  }

  if (pageId === 'video') {
    if (dataset.buiVideoNative === 'true') {
      doc.getElementById(VIDEO_STYLE_ELEMENT_ID)?.remove();
    } else {
      upsertEarlyStyle(doc, VIDEO_STYLE_ELEMENT_ID, buildVideoStyleCss());
    }
    return;
  }

  if (pageId === 'search') {
    if (dataset.buiSearchNative === 'true') {
      doc.getElementById(SEARCH_STYLE_ELEMENT_ID)?.remove();
    } else {
      upsertEarlyStyle(doc, SEARCH_STYLE_ELEMENT_ID, buildSearchStyleCss());
    }
  }
}

export function promoteEarlyStylesToHead(doc: Document): void {
  const head = doc.head;
  if (!head) return;

  const existing: HTMLStyleElement[] = [];
  for (const id of PROMOTED_EARLY_STYLE_IDS) {
    const el = doc.getElementById(id);
    if (el instanceof HTMLStyleElement) {
      existing.push(el);
    }
  }
  if (existing.length === 0) return;

  let needsPromote = false;
  for (const el of existing) {
    if (el.parentElement !== head) {
      needsPromote = true;
      break;
    }
    let sib = el.nextElementSibling;
    while (sib) {
      const tag = sib.tagName.toUpperCase();
      if ((tag === 'LINK' || tag === 'STYLE') && !isPromotedEarlyStyleNode(sib)) {
        needsPromote = true;
        break;
      }
      sib = sib.nextElementSibling;
    }
    if (needsPromote) break;
  }

  if (!needsPromote) return;

  for (const el of existing) {
    head.appendChild(el);
  }
}
