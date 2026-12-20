export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  const ce = target.getAttribute('contenteditable');
  if (ce !== null && ce !== 'false') return true;
  return Boolean(target.closest('[contenteditable]:not([contenteditable="false"])'));
}

const WEB_FULLSCREEN_SELECTORS = [
  '.bpx-state-web-fullscreen',
  '.bpx-player-container[data-screen="web"]',
  '.bpx-player-container[data-screen="full"]',
  '.mode-webfullscreen',
  '.player-full-win',
  '.webscreen-fix',
];

const WIDESCREEN_SELECTORS = [
  '.bpx-player-container[data-screen="wide"]',
  '#bilibili-player.mode-widescreen',
  '.bpx-state-widescreen',
  '.bpx-player-ctrl-wide.bpx-state-entered',
  '.squirtle-video-widescreen.active',
];

export function isPlayerFullscreen(doc: Document): boolean {
  if (doc.fullscreenElement) return true;
  if (
    doc.body?.classList.contains('mode-webfullscreen') ||
    doc.body?.classList.contains('player-full-win') ||
    doc.body?.classList.contains('webscreen-fix')
  ) {
    return true;
  }
  for (const selector of WEB_FULLSCREEN_SELECTORS) {
    if (doc.querySelector(selector)) return true;
  }
  return false;
}

export function isPlayerWidescreen(doc: Document): boolean {
  for (const selector of WIDESCREEN_SELECTORS) {
    if (doc.querySelector(selector)) return true;
  }
  return false;
}
