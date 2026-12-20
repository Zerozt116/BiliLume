import { mergeSettings } from '../src/stores/settings-schema';
import {
  applyEarlyStateToDocument,
  EARLY_STATE_STORAGE_KEY,
  serializeEarlyState,
} from '../src/theme/early-state';

const SETTINGS_STORAGE_KEY = 'bui:settings-v1';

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

    // Pre-paint cross-subdomain reconciliation from browser.storage.local
    if (typeof browser !== 'undefined' && browser.storage?.local) {
      void browser.storage.local
        .get(SETTINGS_STORAGE_KEY)
        .then((res) => {
          if (!res || !(SETTINGS_STORAGE_KEY in res)) return;
          const settings = mergeSettings(res[SETTINGS_STORAGE_KEY]);
          const fresh = serializeEarlyState(settings, prefersDark);
          if (fresh === raw) return;
          try {
            window.localStorage.setItem(EARLY_STATE_STORAGE_KEY, fresh);
          } catch {
            // ignore
          }
          applyEarlyStateToDocument(document, window.location.href, fresh, prefersDark);
        })
        .catch(() => {
          // ignore
        });
    }
  },
});
