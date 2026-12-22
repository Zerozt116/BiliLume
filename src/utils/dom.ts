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

/**
 * Prevents Bilibili host-page capture-phase shortcuts (Space, F, D, ArrowLeft/Right, etc.)
 * from firing when typing inside a BiliLume ShadowRoot editable input, while re-dispatching
 * a Shadow-local (composed: false) KeyboardEvent so React onKeyDown/onKeyUp handlers still run.
 */
export function installShadowEditableKeyGuard(win: Window = window): () => void {
  const handleKeyEvent = (e: KeyboardEvent) => {
    if (!e.isTrusted || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') return;

    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const target = path[0];
    if (!isEditableTarget(target ?? null)) return;
    const insideBiliGlass = path.some(
      (n) => n instanceof Element && n.tagName.toUpperCase().startsWith('BILI-GLASS-'),
    );
    if (!insideBiliGlass) return;

    e.stopImmediatePropagation();
    const synthetic = new KeyboardEvent(e.type, {
      key: e.key,
      code: e.code,
      keyCode: e.keyCode,
      which: e.which,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      repeat: e.repeat,
      isComposing: false,
      bubbles: true,
      cancelable: true,
      composed: false,
    });
    const notCancelled = (target as EventTarget).dispatchEvent(synthetic);
    if (!notCancelled) {
      e.preventDefault();
    }
  };

  win.addEventListener('keydown', handleKeyEvent, true);
  win.addEventListener('keyup', handleKeyEvent, true);
  win.addEventListener('keypress', handleKeyEvent, true);
  return () => {
    win.removeEventListener('keydown', handleKeyEvent, true);
    win.removeEventListener('keyup', handleKeyEvent, true);
    win.removeEventListener('keypress', handleKeyEvent, true);
  };
}
