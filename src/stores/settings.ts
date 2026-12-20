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

let listenerBound = false;

export function isValidWallpaperDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= 15_000_000 &&
    /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(val)
  );
}

async function loadInitialState(): Promise<void> {
  try {
    const result = await browser.storage.local.get([
      SETTINGS_STORAGE_KEY,
      WALLPAPER_DATA_STORAGE_KEY,
    ]);
    settingsRef.value = mergeSettings(result[SETTINGS_STORAGE_KEY]);
    const rawWp = result[WALLPAPER_DATA_STORAGE_KEY];
    localWallpaperRef.value = isValidWallpaperDataUrl(rawWp) ? rawWp : '';
  } catch {
    settingsRef.value = mergeSettings(DEFAULT_SETTINGS);
  } finally {
    initializedRef.value = true;
  }

  if (!listenerBound) {
    listenerBound = true;
    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[SETTINGS_STORAGE_KEY]) {
        settingsRef.value = mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue);
      }
      if (changes[WALLPAPER_DATA_STORAGE_KEY]) {
        const nextWp = changes[WALLPAPER_DATA_STORAGE_KEY].newValue;
        localWallpaperRef.value = isValidWallpaperDataUrl(nextWp) ? nextWp : '';
      }
    });
  }
}

function clonePlainSettings(source: BiliUiSettings): BiliUiSettings {
  return mergeSettings(toRaw(source));
}

export async function saveSettings(next: BiliUiSettings): Promise<void> {
  const sanitized = mergeSettings(toRaw(next));
  settingsRef.value = sanitized;
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: sanitized });
}

export async function updateSettings(
  mutator: (draft: BiliUiSettings) => void,
): Promise<BiliUiSettings> {
  const draft = clonePlainSettings(settingsRef.value);
  mutator(draft);
  const sanitized = mergeSettings(toRaw(draft));
  settingsRef.value = sanitized;
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: sanitized });
  return sanitized;
}

export async function saveLocalWallpaper(dataUrl: string): Promise<void> {
  if (!isValidWallpaperDataUrl(dataUrl)) return;
  localWallpaperRef.value = dataUrl;
  await browser.storage.local.set({ [WALLPAPER_DATA_STORAGE_KEY]: dataUrl });
}

export async function clearLocalWallpaper(): Promise<void> {
  localWallpaperRef.value = '';
  await browser.storage.local.remove(WALLPAPER_DATA_STORAGE_KEY);
}

export function useSettingsStore() {
  if (!initializedRef.value) {
    void loadInitialState();
  }
  return {
    settings: settingsRef,
    localWallpaperDataUrl: localWallpaperRef,
    initialized: initializedRef,
    ready: loadInitialState,
    saveSettings,
    updateSettings,
    saveLocalWallpaper,
    clearLocalWallpaper,
  };
}

/**
 * Mirrors compact early-state snapshot to localStorage (< 3KB) and updates host document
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
