const MAX_SHADOW_DEPTH = 6;

const STRUCTURAL_CONTAINER_TAGS = new Set([
  'bili-comments',
  'bili-comments-header-renderer',
  'bili-comment-box',
  'bili-comment-thread-renderer',
  'bili-comment-renderer',
  'bili-comment-replies-renderer',
  'bili-comment-reply-renderer',
  'bili-comment-action-buttons-renderer',
  'bili-comment-pictures-upload',
]);

const EMOJI_AND_MENTION_PICKER_TAGS = new Set([
  'bili-comment-emoji-picker',
  'bili-emoji-picker',
  'bili-comment-mention-panel',
]);

const USER_CARD_TAGS = new Set(['bili-comment-user-card', 'bili-user-profile']);

const POPOVER_WRAPPER_TAGS = new Set(['bili-popover', 'bili-comment-menu']);

const POPOVER_BG = 'var(--bui-popover-bg, light-dark(rgba(250, 251, 255, 0.97), rgba(26, 31, 44, 0.97)))';
const POPOVER_SUBTLE =
  'var(--bui-popover-subtle, light-dark(rgba(240, 243, 250, 0.98), rgba(19, 23, 34, 0.98)))';
const POPOVER_HOVER =
  'var(--bui-popover-hover, light-dark(rgba(15, 23, 42, 0.08), rgba(255, 255, 255, 0.11)))';
const TEXT_1 = 'var(--bui-text-1, light-dark(#181b24, #f1f5f9))';
const TEXT_2 = 'var(--bui-text-2, light-dark(#525a6b, #c2cee0))';
const TEXT_3 = 'var(--bui-text-3, light-dark(#858e9f, #97a6be))';
const DIVIDER = 'var(--bui-divider, light-dark(rgba(15, 23, 42, 0.09), rgba(255, 255, 255, 0.10)))';
const GLASS_BORDER =
  'var(--bui-glass-border, light-dark(rgba(15, 23, 42, 0.12), rgba(255, 255, 255, 0.16)))';
const GLASS_SHADOW =
  'var(--bui-glass-shadow, light-dark(0 8px 28px rgba(15, 23, 42, 0.12), 0 10px 32px rgba(0, 0, 0, 0.42)))';

const POPOVER_VAR_BRIDGE = `
  --bg1: ${POPOVER_BG} !important;
  --bg2: ${POPOVER_SUBTLE} !important;
  --bg3: ${POPOVER_HOVER} !important;
  --bg1_float: ${POPOVER_BG} !important;
  --bg2_float: ${POPOVER_SUBTLE} !important;
  --graph_bg_regular: ${POPOVER_SUBTLE} !important;
  --graph_bg_thin: ${POPOVER_HOVER} !important;
  --text1: ${TEXT_1} !important;
  --text2: ${TEXT_2} !important;
  --text3: ${TEXT_3} !important;
  --text4: ${TEXT_3} !important;
  --graph_weak: ${TEXT_3} !important;
  --graph_icon: ${TEXT_2} !important;
  --line_regular: ${DIVIDER} !important;
  --line_light: ${DIVIDER} !important;
`.trim();

const LIGHT_PICKER_SEL =
  ':is(#emoji-picker, #picker, .emoji-picker, .emoji-panel, .emoji-box, [class*="emoji-picker"], [class*="emoji-panel"], [class*="emoji-popover"], [class*="mention-panel"])';

const STRUCTURAL_CONTAINER_CSS = `
:host {
  background: transparent !important;
}
#navbar {
  background: transparent !important;
}
bili-comments-notice,
#notice,
.activity-notice,
[class*="activity-notice"] {
  display: none !important;
}
bili-comment-emoji-picker,
bili-emoji-picker,
bili-comment-mention-panel,
bili-comment-menu,
bili-comment-user-card,
bili-user-profile,
bili-popover {
  ${POPOVER_VAR_BRIDGE}
}
${LIGHT_PICKER_SEL}:not(button):not([role="button"]):not([class*="btn"]):not([hidden]):not(:empty):not(${LIGHT_PICKER_SEL} *) {
  ${POPOVER_VAR_BRIDGE}
  background-color: ${POPOVER_BG} !important;
  border: 1px solid ${GLASS_BORDER} !important;
  border-radius: 14px !important;
  box-shadow: ${GLASS_SHADOW} !important;
  color: ${TEXT_1} !important;
}
`.trim();

const INNER_PICKER_ROOT =
  ':is(#picker, .picker, #wrap, .wrap, #container, .container, #panel, .panel, .emoji-picker, .emoji-panel)';

const EMOJI_AND_MENTION_PICKER_CSS = `
:host {
  ${POPOVER_VAR_BRIDGE}
  color: ${TEXT_1} !important;
}
${INNER_PICKER_ROOT}:not(${INNER_PICKER_ROOT} *) {
  background-color: ${POPOVER_BG} !important;
  border: 1px solid ${GLASS_BORDER} !important;
  border-radius: 14px !important;
  box-shadow: ${GLASS_SHADOW} !important;
  color: ${TEXT_1} !important;
  overflow: hidden;
}
#main,
.main,
#body,
.body,
#header,
.header,
#title,
.title,
.pkg-name,
.emoji-content {
  background-color: ${POPOVER_BG} !important;
  color: ${TEXT_1} !important;
}
#tabs,
.tabs,
#tab-bar,
.tab-bar,
#footer,
.footer {
  background-color: ${POPOVER_SUBTLE} !important;
  border-top: 1px solid ${DIVIDER} !important;
}
:is(.tab, .tab-item, .pkg-tab).active,
:is(.tab, .tab-item, .pkg-tab):hover,
:is(.emoji, .emoji-item, .item):hover {
  background-color: ${POPOVER_HOVER} !important;
  border-radius: 8px;
}
`.trim();

const USER_CARD_ROOT = ':is(#card, .card, #profile, .profile, .user-card, #wrap, .wrap)';

const USER_CARD_CSS = `
:host {
  ${POPOVER_VAR_BRIDGE}
  color: ${TEXT_1} !important;
}
${USER_CARD_ROOT}:not(${USER_CARD_ROOT} *) {
  background-color: ${POPOVER_BG} !important;
  border: 1px solid ${GLASS_BORDER} !important;
  border-radius: 14px !important;
  box-shadow: ${GLASS_SHADOW} !important;
  color: ${TEXT_1} !important;
}
`.trim();

const POPOVER_SURFACE_ROOT = ':is(#popover, .popover, .popover-content, #menu, .menu, .options)';

const POPOVER_WRAPPER_SHADOW_CSS = `
:host {
  ${POPOVER_VAR_BRIDGE}
}
${POPOVER_SURFACE_ROOT}:not(${POPOVER_SURFACE_ROOT} *) {
  background-color: ${POPOVER_BG} !important;
  border: 1px solid ${GLASS_BORDER} !important;
  border-radius: 12px !important;
  box-shadow: ${GLASS_SHADOW} !important;
  color: ${TEXT_1} !important;
}
`.trim();

function selectShadowCssForHost(tagName: string): string | null {
  const lower = tagName.toLowerCase();
  if (EMOJI_AND_MENTION_PICKER_TAGS.has(lower)) return EMOJI_AND_MENTION_PICKER_CSS;
  if (USER_CARD_TAGS.has(lower)) return USER_CARD_CSS;
  if (POPOVER_WRAPPER_TAGS.has(lower)) return POPOVER_WRAPPER_SHADOW_CSS;
  if (STRUCTURAL_CONTAINER_TAGS.has(lower)) return STRUCTURAL_CONTAINER_CSS;
  if (lower.startsWith('bili-') && !/(?:button|icon|switch|checkbox|avatar)/.test(lower)) {
    if (/^bili-.*(?:emoji|emote|emotion|mention|at-panel)/.test(lower)) {
      return EMOJI_AND_MENTION_PICKER_CSS;
    }
    if (/^bili-.*(?:user-card|user-profile)/.test(lower)) {
      return USER_CARD_CSS;
    }
    if (/^bili-.*(?:popover|menu|dropdown)/.test(lower)) {
      return POPOVER_WRAPPER_SHADOW_CSS;
    }
  }
  return null;
}

function walkInjectShadow(
  host: Element,
  doc: Document,
  attrName: string,
  depth: number,
): void {
  if (depth > MAX_SHADOW_DEPTH) return;
  const shadow = host.shadowRoot;
  if (!shadow) return;

  const css = selectShadowCssForHost(host.tagName);
  if (css !== null) {
    const existing = shadow.querySelector<HTMLStyleElement>(`style[${attrName}="true"]`);
    if (!existing) {
      const style = doc.createElement('style');
      style.setAttribute(attrName, 'true');
      style.textContent = css;
      shadow.appendChild(style);
    } else if (existing.textContent !== css) {
      existing.textContent = css;
    }
  }

  if (depth === MAX_SHADOW_DEPTH) return;
  const descendants = shadow.querySelectorAll('*');
  for (const el of Array.from(descendants)) {
    if (el.shadowRoot) {
      walkInjectShadow(el, doc, attrName, depth + 1);
    }
  }
}

function walkRemoveShadow(host: Element, attrName: string, depth: number): void {
  if (depth > MAX_SHADOW_DEPTH) return;
  const shadow = host.shadowRoot;
  if (!shadow) return;

  shadow.querySelector(`style[${attrName}]`)?.remove();

  if (depth === MAX_SHADOW_DEPTH) return;
  const descendants = shadow.querySelectorAll('*');
  for (const el of Array.from(descendants)) {
    if (el.shadowRoot) {
      walkRemoveShadow(el, attrName, depth + 1);
    }
  }
}

/**
 * Injects transparent-container + opaque-frosted floating picker styles recursively
 * into a single <bili-comments> host and all nested open ShadowRoots.
 */
export function injectCommentsShadowSubtree(
  host: Element,
  doc: Document,
  attrName: string,
): void {
  walkInjectShadow(host, doc, attrName, 0);
}

/**
 * Injects styles into all <bili-comments> hosts and their nested open ShadowRoots.
 */
export function injectCommentsShadowStyles(doc: Document, attrName: string): void {
  const commentHosts = doc.querySelectorAll('bili-comments');
  for (const host of Array.from(commentHosts)) {
    walkInjectShadow(host, doc, attrName, 0);
  }
}

/**
 * Recursively removes all injected styles from <bili-comments> and nested open ShadowRoots.
 */
export function removeCommentsShadowStyles(doc: Document, attrName: string): void {
  const commentHosts = doc.querySelectorAll('bili-comments');
  for (const host of Array.from(commentHosts)) {
    walkRemoveShadow(host, attrName, 0);
  }
}

/**
 * Returns the enclosing <bili-comments> host from a composed event path, if any.
 */
export function findCommentsHostInComposedPath(event: Event): Element | null {
  if (typeof event.composedPath !== 'function') return null;
  for (const target of event.composedPath()) {
    if (target instanceof Element && target.tagName.toLowerCase() === 'bili-comments') {
      return target;
    }
  }
  return null;
}

/**
 * Returns the innermost open-shadow comment host in a composed event path
 * (falling back to the enclosing <bili-comments> host), or null if outside comments.
 */
export function findNearestCommentShadowHostInComposedPath(event: Event): Element | null {
  if (typeof event.composedPath !== 'function') return null;
  const path = event.composedPath();
  let commentsHost: Element | null = null;
  for (const target of path) {
    if (target instanceof Element && target.tagName.toLowerCase() === 'bili-comments') {
      commentsHost = target;
      break;
    }
  }
  if (!commentsHost) return null;

  for (const target of path) {
    if (target === commentsHost) {
      return commentsHost;
    }
    if (
      target instanceof Element &&
      target.shadowRoot &&
      selectShadowCssForHost(target.tagName) !== null
    ) {
      return target;
    }
  }
  return commentsHost;
}
