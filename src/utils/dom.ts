export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  if (target.getAttribute('contenteditable') === 'true') return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

const WEB_FULLSCREEN_SELECTORS = [
  '.bpx-state-web-fullscreen',
  '.mode-webfullscreen',
  '.player-full-win',
];

export function isPlayerFullscreen(doc: Document): boolean {
  if (doc.fullscreenElement) return true;
  if (
    doc.body?.classList.contains('mode-webfullscreen') ||
    doc.body?.classList.contains('player-full-win')
  ) {
    return true;
  }
  for (const selector of WEB_FULLSCREEN_SELECTORS) {
    if (doc.querySelector(selector)) return true;
  }
  return false;
}
