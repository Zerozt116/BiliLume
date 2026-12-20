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

async function loadInitialState(): Promise<void> {
  try {
    const result = await browser.storage.local.get([
      SETTINGS_STORAGE_KEY,
      WALLPAPER_DATA_STORAGE_KEY,
    ]);
    settingsRef.value = mergeSettings(result[SETTINGS_STORAGE_KEY]);
    localWallpaperRef.value =
      typeof result[WALLPAPER_DATA_STORAGE_KEY] === 'string'
        ? result[WALLPAPER_DATA_STORAGE_KEY]
        : '';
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
        localWallpaperRef.value =
          typeof changes[WALLPAPER_DATA_STORAGE_KEY].newValue === 'string'
            ? changes[WALLPAPER_DATA_STORAGE_KEY].newValue
            : '';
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
  const resolvedUrl =
    wp.enabled && wp.source === 'local'
      ? localWallpaperDataUrl
      : wp.enabled && wp.source === 'url'
        ? wp.url
        : '';

  const existingLayer = doc.getElementById('bui-wallpaper-layer');
  if (!resolvedUrl) {
    existingLayer?.remove();
  } else {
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
    layer.style.cssText = [
      'position:fixed',
      'inset:-24px',
      'z-index:-1',
      'pointer-events:none',
      `background-image:linear-gradient(${dimColor}, ${dimColor}), url("${resolvedUrl.replace(/"/g, '\\"')}")`,
      'background-size:cover',
      'background-position:center',
      `filter:blur(${wp.blurPx}px)`,
      'transform:scale(1.04)',
    ].join(';');
  }

  return true;
}
