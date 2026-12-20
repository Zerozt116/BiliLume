import { applyEarlyStateToDocument, EARLY_STATE_STORAGE_KEY } from '../src/theme/early-state';

export default defineContentScript({
  matches: [
    '*://www.bilibili.com/*',
    '*://space.bilibili.com/*',
    '*://t.bilibili.com/*',
    '*://search.bilibili.com/*',
  ],
  runAt: 'document_start',
  main() {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(EARLY_STATE_STORAGE_KEY);
    } catch {
      raw = null;
    }
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyEarlyStateToDocument(document, window.location.href, raw, prefersDark);
  },
});
