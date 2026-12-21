const MAX_SHADOW_DEPTH = 6;

const PICKER_HOST_TAGS = new Set([
  'bili-comment-emoji-picker',
  'bili-emoji-picker',
  'bili-comment-mention-panel',
  'bili-comment-user-card',
  'bili-user-profile',
]);

const POPOVER_WRAPPER_TAGS = new Set(['bili-popover', 'bili-comment-menu']);

const CONTAINER_SHADOW_CSS = `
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
  --bg1: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  --bg3: var(--bui-popover-hover, rgba(128, 128, 128, 0.14)) !important;
  --bg1_float: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2_float: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  --graph_bg_regular: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  --graph_bg_thin: var(--bui-popover-hover, rgba(128, 128, 128, 0.10)) !important;
}
bili-comment-emoji-picker,
bili-emoji-picker,
bili-comment-mention-panel,
bili-comment-user-card,
bili-user-profile,
:is(#emoji-picker, #picker, .emoji-picker, .emoji-panel, .emoji-box, .emoji-wrap, .emoji-container, [class*="emoji-picker"], [class*="emoji-panel"], [class*="emoji-popover"], [class*="mention-panel"]):not(button):not([role="button"]):not([class*="btn"]) {
  background: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  background-color: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  border: 1px solid var(--bui-glass-border, rgba(255, 255, 255, 0.16)) !important;
  border-radius: 14px !important;
  box-shadow: var(--bui-glass-shadow, 0 10px 32px rgba(0, 0, 0, 0.36)) !important;
  color: var(--bui-text-1) !important;
}
`.trim();

const PICKER_SHADOW_CSS = `
:host {
  --bg1: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  --bg3: var(--bui-popover-hover, rgba(128, 128, 128, 0.14)) !important;
  --bg1_float: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2_float: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  background: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  background-color: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  border: 1px solid var(--bui-glass-border, rgba(255, 255, 255, 0.16)) !important;
  border-radius: 14px !important;
  box-shadow: var(--bui-glass-shadow, 0 10px 32px rgba(0, 0, 0, 0.36)) !important;
  color: var(--bui-text-1) !important;
  overflow: hidden;
}
#picker,
.picker,
#wrap,
.wrap,
#main,
.main,
#body,
.body,
#header,
.header,
#title,
.title,
.pkg-name,
.emoji-picker,
.emoji-panel,
.emoji-content {
  background: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  background-color: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  color: var(--bui-text-1) !important;
}
#tabs,
.tabs,
#tab-bar,
.tab-bar,
#footer,
.footer {
  background: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  background-color: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  border-top: 1px solid var(--bui-divider, rgba(128, 128, 128, 0.16)) !important;
}
:is(.tab, .tab-item, .pkg-tab).active,
:is(.tab, .tab-item, .pkg-tab):hover,
:is(.emoji, .emoji-item, .item):hover {
  background: var(--bui-popover-hover, rgba(128, 128, 128, 0.14)) !important;
  border-radius: 8px;
}
`.trim();

const POPOVER_WRAPPER_SHADOW_CSS = `
:host {
  --bg1: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
  --bg3: var(--bui-popover-hover, rgba(128, 128, 128, 0.14)) !important;
  --bg1_float: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  --bg2_float: var(--bui-popover-subtle, rgba(19, 23, 34, 0.98)) !important;
}
#popover,
.popover,
.popover-content,
#menu,
.menu,
ul,
.options {
  background: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  background-color: var(--bui-popover-bg, rgba(26, 31, 44, 0.97)) !important;
  border: 1px solid var(--bui-glass-border, rgba(255, 255, 255, 0.16)) !important;
  border-radius: 12px !important;
  box-shadow: var(--bui-glass-shadow, 0 10px 32px rgba(0, 0, 0, 0.36)) !important;
  color: var(--bui-text-1) !important;
}
`.trim();

function selectShadowCssForHost(tagName: string): string {
  const lower = tagName.toLowerCase();
  if (PICKER_HOST_TAGS.has(lower)) return PICKER_SHADOW_CSS;
  if (POPOVER_WRAPPER_TAGS.has(lower)) return POPOVER_WRAPPER_SHADOW_CSS;
  return CONTAINER_SHADOW_CSS;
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
  const existing = shadow.querySelector<HTMLStyleElement>(`style[${attrName}="true"]`);
  if (!existing) {
    const style = doc.createElement('style');
    style.setAttribute(attrName, 'true');
    style.textContent = css;
    shadow.appendChild(style);
  } else if (existing.textContent !== css) {
    existing.textContent = css;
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
