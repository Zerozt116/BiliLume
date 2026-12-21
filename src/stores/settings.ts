import { ref, toRaw } from 'vue';
import {
  applyEarlyStateToDocument,
  clearDocumentTheme,
  EARLY_STATE_STORAGE_KEY,
  serializeEarlyState,
} from '../theme/early-state';
import { DEFAULT_SETTINGS, mergeSettings, type BiliUiSettings } from './settings-schema';

export const SETTINGS_STORAGE_KEY = 'bui:settings-v1';
export const WALLPAPER_DATA_STORAGE_KEY = 'bui:wallpaper-data';
export const SEARCH_HISTORY_STORAGE_KEY = 'bui:search-history-v1';

const settingsRef = ref<BiliUiSettings>(mergeSettings(DEFAULT_SETTINGS));
const localWallpaperRef = ref<string>('');
const initializedRef = ref(false);

let boundOnChangedTarget: unknown = null;
let flushListenersBound = false;
let inFlightInit: Promise<void> | null = null;
let settingsMutationSeq = 0;
let pendingSettingsWrites = 0;
let pendingWallpaperWrites = 0;
let livePersistTimer: ReturnType<typeof setTimeout> | null = null;

function cancelLivePersistTimer(): void {
  if (livePersistTimer !== null) {
    clearTimeout(livePersistTimer);
    livePersistTimer = null;
  }
}

export function isValidWallpaperDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= 15_000_000 &&
    /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(val)
  );
}

async function loadInitialState(): Promise<void> {
  if (inFlightInit) {
    return inFlightInit;
  }
  inFlightInit = (async () => {
    const seqAtStart = settingsMutationSeq;
    try {
      const result = await browser.storage.local.get([
        SETTINGS_STORAGE_KEY,
        WALLPAPER_DATA_STORAGE_KEY,
      ]);
      if (settingsMutationSeq === seqAtStart && pendingSettingsWrites === 0 && livePersistTimer === null) {
        settingsRef.value = mergeSettings(result[SETTINGS_STORAGE_KEY]);
      }
      if (pendingWallpaperWrites === 0) {
        const rawWp = result[WALLPAPER_DATA_STORAGE_KEY];
        localWallpaperRef.value = isValidWallpaperDataUrl(rawWp) ? rawWp : '';
      }
    } catch {
      if (settingsMutationSeq === seqAtStart && pendingSettingsWrites === 0 && livePersistTimer === null) {
        settingsRef.value = mergeSettings(DEFAULT_SETTINGS);
      }
    } finally {
      initializedRef.value = true;
    }

    const onChanged = browser.storage?.onChanged;
    if (onChanged && boundOnChangedTarget !== onChanged) {
      boundOnChangedTarget = onChanged;
      onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[SETTINGS_STORAGE_KEY] && pendingSettingsWrites === 0 && livePersistTimer === null) {
          settingsRef.value = mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue);
        }
        if (changes[WALLPAPER_DATA_STORAGE_KEY] && pendingWallpaperWrites === 0) {
          const nextWp = changes[WALLPAPER_DATA_STORAGE_KEY].newValue;
          localWallpaperRef.value = isValidWallpaperDataUrl(nextWp) ? nextWp : '';
        }
      });
    }
  })().finally(() => {
    inFlightInit = null;
  });

  return inFlightInit;
}

function clonePlainSettings(source: BiliUiSettings): BiliUiSettings {
  return mergeSettings(toRaw(source));
}

export async function saveSettings(next: BiliUiSettings): Promise<void> {
  cancelLivePersistTimer();
  settingsMutationSeq++;
  const sanitized = mergeSettings(toRaw(next));
  settingsRef.value = sanitized;
  pendingSettingsWrites++;
  try {
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: sanitized });
  } finally {
    pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
  }
}

export async function updateSettings(
  mutator: (draft: BiliUiSettings) => void,
): Promise<BiliUiSettings> {
  if (!initializedRef.value && settingsMutationSeq === 0 && livePersistTimer === null) {
    await loadInitialState();
  }
  cancelLivePersistTimer();
  settingsMutationSeq++;
  const draft = clonePlainSettings(settingsRef.value);
  mutator(draft);
  const sanitized = mergeSettings(toRaw(draft));
  settingsRef.value = sanitized;
  pendingSettingsWrites++;
  try {
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: sanitized });
  } finally {
    pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
  }
  return sanitized;
}

/**
 * Optimistically applies high-frequency live drag edits (color picker / range sliders)
 * synchronously at 120Hz while coalescing storage IPC writes and suppressing stale self-echoes.
 */
export function updateSettingsLive(
  mutator: (draft: BiliUiSettings) => void,
  delayMs = 80,
): BiliUiSettings {
  settingsMutationSeq++;
  const draft = clonePlainSettings(settingsRef.value);
  mutator(draft);
  const sanitized = mergeSettings(toRaw(draft));
  settingsRef.value = sanitized;

  cancelLivePersistTimer();
  livePersistTimer = setTimeout(() => {
    livePersistTimer = null;
    if (typeof browser === 'undefined' || !browser.storage?.local) return;
    const latest = clonePlainSettings(settingsRef.value);
    pendingSettingsWrites++;
    void Promise.resolve(browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: latest }))
      .catch(() => {
        // ignore transient storage errors
      })
      .finally(() => {
        pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
      });
  }, delayMs);

  return sanitized;
}

/**
 * Immediately flushes any pending coalesced live-drag write (e.g. on @change or popup pagehide).
 */
export async function flushLiveSettings(): Promise<void> {
  if (livePersistTimer === null) return;
  cancelLivePersistTimer();
  if (typeof browser === 'undefined' || !browser.storage?.local) return;
  const latest = clonePlainSettings(settingsRef.value);
  pendingSettingsWrites++;
  try {
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: latest });
  } catch {
    // ignore transient storage errors during page teardown
  } finally {
    pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
  }
}

export async function saveLocalWallpaper(dataUrl: string): Promise<boolean> {
  if (!isValidWallpaperDataUrl(dataUrl)) return false;
  localWallpaperRef.value = dataUrl;
  pendingWallpaperWrites++;
  try {
    await browser.storage.local.set({ [WALLPAPER_DATA_STORAGE_KEY]: dataUrl });
    return true;
  } finally {
    pendingWallpaperWrites = Math.max(0, pendingWallpaperWrites - 1);
  }
}

export async function clearLocalWallpaper(): Promise<void> {
  localWallpaperRef.value = '';
  pendingWallpaperWrites++;
  try {
    await browser.storage.local.remove(WALLPAPER_DATA_STORAGE_KEY);
  } finally {
    pendingWallpaperWrites = Math.max(0, pendingWallpaperWrites - 1);
  }
}

export function useSettingsStore() {
  if (!initializedRef.value) {
    void loadInitialState();
  }
  if (!flushListenersBound && typeof window !== 'undefined') {
    flushListenersBound = true;
    window.addEventListener('pagehide', () => {
      void flushLiveSettings();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          void flushLiveSettings();
        }
      });
    }
  }
  return {
    settings: settingsRef,
    localWallpaperDataUrl: localWallpaperRef,
    initialized: initializedRef,
    ready: loadInitialState,
    saveSettings,
    updateSettings,
    updateSettingsLive,
    flushLiveSettings,
    saveLocalWallpaper,
    clearLocalWallpaper,
  };
}

/**
 * Mirrors compact early-state snapshot to localStorage (< 6KB) and updates host document
 * theme tokens & optional wallpaper layer.
 */
export function syncDocumentTheme(
  doc: Document,
  urlStr: string,
  settings: BiliUiSettings,
  localWallpaperDataUrl: string,
  systemPrefersDark: boolean,
): boolean {
  const snapshot = serializeEarlyState(settings, systemPrefersDark);
  try {
    window.localStorage.setItem(EARLY_STATE_STORAGE_KEY, snapshot);
  } catch {
    // Ignore storage quota or sandbox restrictions on third-party frames
  }

  const active = applyEarlyStateToDocument(doc, urlStr, snapshot, systemPrefersDark);
  if (!active) {
    clearDocumentTheme(doc);
    return false;
  }

  const wp = settings.theme.wallpaper;
  let resolvedUrl = '';
  if (wp.enabled && wp.source === 'local' && isValidWallpaperDataUrl(localWallpaperDataUrl)) {
    resolvedUrl = localWallpaperDataUrl;
  } else if (wp.enabled && wp.source === 'url' && wp.url && !wp.url.startsWith('bui-local:')) {
    try {
      const parsed = new URL(wp.url);
      if (parsed.protocol === 'https:') {
        resolvedUrl = parsed.href;
      }
    } catch {
      resolvedUrl = '';
    }
  }

  const existingLayer = doc.getElementById('bui-wallpaper-layer');
  if (!resolvedUrl) {
    existingLayer?.remove();
    doc.documentElement.removeAttribute('data-bui-wallpaper');
  } else {
    doc.documentElement.dataset.buiWallpaper = 'true';
    let layer = existingLayer as HTMLDivElement | null;
    if (!layer) {
      layer = doc.createElement('div');
      layer.id = 'bui-wallpaper-layer';
      doc.body?.prepend(layer);
    }
    const dimColor =
      doc.documentElement.dataset.buiTheme === 'dark'
        ? `rgba(8, 10, 15, ${wp.dimOpacity})`
        : `rgba(245, 247, 252, ${wp.dimOpacity})`;
    const safeCssUrl = resolvedUrl.replace(/[\r\n\f]/g, '').replace(/[\\"]/g, '\\$&');
    layer.setAttribute(
      'style',
      [
        'position:fixed',
        'inset:-24px',
        'z-index:-1',
        'pointer-events:none',
        `background-image:linear-gradient(${dimColor}, ${dimColor}), url("${safeCssUrl}")`,
        'background-size:cover',
        'background-position:center',
        `filter:blur(${wp.blurPx}px)`,
        'transform:scale(1.04)',
      ].join(';'),
    );
  }

  return true;
}
