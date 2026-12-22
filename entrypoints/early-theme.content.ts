import { mergeSettings } from '../src/stores/settings-schema';
import {
  applyEarlyStateToDocument,
  EARLY_STATE_STORAGE_KEY,
  serializeEarlyState,
} from '../src/theme/early-state';
import { installShadowEditableKeyGuard } from '../src/utils/dom';

const SETTINGS_STORAGE_KEY = 'bui:settings-v1';

export default defineContentScript({
  matches: [
    '*://www.bilibili.com/*',
    '*://space.bilibili.com/*',
    '*://t.bilibili.com/*',
    '*://search.bilibili.com/*',
  ],
  runAt: 'document_start',
  main(ctx) {
    const uninstallKeyGuard = installShadowEditableKeyGuard(window);
    ctx.onInvalidated(() => {
      uninstallKeyGuard();
    });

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
          const settings = mergeSettings(res?.[SETTINGS_STORAGE_KEY]);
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
