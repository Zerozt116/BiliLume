import { useEffect, useSyncExternalStore } from 'react';
import { resolveBiliPage } from '../adapters/registry';
import {
  promoteEarlyStylesToHead,
  syncEarlyPageStyles,
} from '../theme/early-page-styles';
import {
  applyLiveSettingsToDocument,
  clearDocumentTheme,
  EARLY_STATE_COOKIE_NAME,
  EARLY_STATE_STORAGE_KEY,
  EARLY_STATE_TS_STORAGE_KEY,
  readBestEarlySettings,
  serializeEarlyState,
  writeEarlyStatePersistence,
} from '../theme/early-state';
import { DEFAULT_SETTINGS, mergeSettings, type BiliUiSettings } from './settings-schema';

export const SETTINGS_STORAGE_KEY = 'bui:settings-v1';
export const WALLPAPER_DATA_STORAGE_KEY = 'bui:wallpaper-data';
export const SEARCH_HISTORY_STORAGE_KEY = 'bui:search-history-v1';

export interface SettingsStoreOptions {
  includeWallpaper?: boolean;
}

let currentSettings: BiliUiSettings = mergeSettings(DEFAULT_SETTINGS);
let lastSettingsJson = JSON.stringify(currentSettings);
let currentWallpaper = '';
let isInitialized = false;
let wallpaperWanted = false;
let wallpaperLoaded = false;

const listeners = new Set<() => void>();

let boundOnChangedTarget: unknown = null;
let flushListenersBound = false;
let inFlightInit: Promise<void> | null = null;
let settingsMutationSeq = 0;
let pendingSettingsWrites = 0;
let pendingWallpaperWrites = 0;
let livePersistTimer: ReturnType<typeof setTimeout> | null = null;
let lastEarlyInputsKey = '';
let lastEarlyActive = false;
let lastPersistedSnapshot = '';
let earlySeedChecked = false;

function getSystemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

function seedFromEarlyStateOnce(): void {
  if (earlySeedChecked || isInitialized || settingsMutationSeq > 0) return;
  earlySeedChecked = true;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const best = readBestEarlySettings(document, window, getSystemPrefersDark());
  if (best) {
    currentSettings = best.settings;
    lastSettingsJson = JSON.stringify(best.settings);
  }
}

function persistEarlyBridge(settings: BiliUiSettings): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const snapshot = serializeEarlyState(settings, getSystemPrefersDark());
  lastPersistedSnapshot = snapshot;
  writeEarlyStatePersistence(document, window, settings, snapshot);
}

function notifyListeners(): void {
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSettingsSnapshot(): BiliUiSettings {
  return currentSettings;
}

export function getLocalWallpaperSnapshot(): string {
  return currentWallpaper;
}

export function getInitializedSnapshot(): boolean {
  return isInitialized;
}

function setCurrentSettings(next: BiliUiSettings): void {
  const nextJson = JSON.stringify(next);
  if (nextJson === lastSettingsJson) return;
  currentSettings = next;
  lastSettingsJson = nextJson;
  notifyListeners();
}

function setCurrentWallpaper(next: string): void {
  if (currentWallpaper === next) return;
  currentWallpaper = next;
  notifyListeners();
}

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

function getStorageLocal() {
  return typeof browser !== 'undefined' ? browser.storage?.local : undefined;
}

function getStorageOnChanged() {
  return typeof browser !== 'undefined' ? browser.storage?.onChanged : undefined;
}

function ensureFlushListeners(): void {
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
}

async function loadLocalWallpaperIfNeeded(): Promise<void> {
  if (
    !wallpaperWanted ||
    wallpaperLoaded ||
    pendingWallpaperWrites > 0 ||
    !currentSettings.theme.wallpaper.enabled ||
    currentSettings.theme.wallpaper.source !== 'local'
  ) {
    return;
  }
  const storageLocal = getStorageLocal();
  if (!storageLocal) return;
  try {
    const res = await storageLocal.get(WALLPAPER_DATA_STORAGE_KEY);
    if (pendingWallpaperWrites === 0) {
      const rawWp = res?.[WALLPAPER_DATA_STORAGE_KEY];
      wallpaperLoaded = true;
      setCurrentWallpaper(isValidWallpaperDataUrl(rawWp) ? rawWp : '');
    }
  } catch {
    // ignore transient storage errors
  }
}

async function loadInitialState(options?: SettingsStoreOptions): Promise<void> {
  if (options?.includeWallpaper) {
    wallpaperWanted = true;
  }
  if (inFlightInit) {
    await inFlightInit;
    await loadLocalWallpaperIfNeeded();
    return;
  }
  inFlightInit = (async () => {
    const seqAtStart = settingsMutationSeq;
    try {
      const storageLocal = getStorageLocal();
      if (storageLocal) {
        const result = await storageLocal.get(SETTINGS_STORAGE_KEY);
        if (
          settingsMutationSeq === seqAtStart &&
          pendingSettingsWrites === 0 &&
          livePersistTimer === null
        ) {
          const merged = mergeSettings(result?.[SETTINGS_STORAGE_KEY]);
          currentSettings = merged;
          lastSettingsJson = JSON.stringify(merged);
        }
      }
      await loadLocalWallpaperIfNeeded();

      const onChanged = getStorageOnChanged();
      if (onChanged && boundOnChangedTarget !== onChanged) {
        boundOnChangedTarget = onChanged;
        onChanged.addListener((changes, areaName) => {
          if (areaName !== 'local') return;
          let changed = false;
          if (
            changes[SETTINGS_STORAGE_KEY] &&
            pendingSettingsWrites === 0 &&
            livePersistTimer === null
          ) {
            const merged = mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue);
            const mergedJson = JSON.stringify(merged);
            if (mergedJson !== lastSettingsJson) {
              currentSettings = merged;
              lastSettingsJson = mergedJson;
              changed = true;
            }
          }
          if (
            wallpaperWanted &&
            changes[WALLPAPER_DATA_STORAGE_KEY] &&
            pendingWallpaperWrites === 0
          ) {
            const nextWp = changes[WALLPAPER_DATA_STORAGE_KEY].newValue;
            const validated = isValidWallpaperDataUrl(nextWp) ? nextWp : '';
            wallpaperLoaded = true;
            if (validated !== currentWallpaper) {
              currentWallpaper = validated;
              changed = true;
            }
          }
          if (changed) {
            notifyListeners();
            void loadLocalWallpaperIfNeeded();
          }
        });
      }
    } catch {
      if (
        settingsMutationSeq === seqAtStart &&
        pendingSettingsWrites === 0 &&
        livePersistTimer === null
      ) {
        const fallback = mergeSettings(DEFAULT_SETTINGS);
        currentSettings = fallback;
        lastSettingsJson = JSON.stringify(fallback);
      }
    } finally {
      isInitialized = true;
      notifyListeners();
    }
  })().finally(() => {
    inFlightInit = null;
  });

  return inFlightInit;
}

function clonePlainSettings(source: BiliUiSettings): BiliUiSettings {
  return mergeSettings(source);
}

export async function saveSettings(next: BiliUiSettings): Promise<void> {
  cancelLivePersistTimer();
  settingsMutationSeq++;
  const sanitized = mergeSettings(next);
  setCurrentSettings(sanitized);
  persistEarlyBridge(sanitized);
  const storageLocal = getStorageLocal();
  if (!storageLocal) return;
  pendingSettingsWrites++;
  try {
    await storageLocal.set({ [SETTINGS_STORAGE_KEY]: sanitized });
  } finally {
    pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
  }
}

export async function updateSettings(
  mutator: (draft: BiliUiSettings) => void,
): Promise<BiliUiSettings> {
  if (!isInitialized && settingsMutationSeq === 0 && livePersistTimer === null) {
    await loadInitialState();
  }
  cancelLivePersistTimer();
  settingsMutationSeq++;
  const draft = clonePlainSettings(currentSettings);
  mutator(draft);
  const sanitized = mergeSettings(draft);
  setCurrentSettings(sanitized);
  persistEarlyBridge(sanitized);
  const storageLocal = getStorageLocal();
  if (!storageLocal) return sanitized;
  pendingSettingsWrites++;
  try {
    await storageLocal.set({ [SETTINGS_STORAGE_KEY]: sanitized });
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
  const draft = clonePlainSettings(currentSettings);
  mutator(draft);
  const sanitized = mergeSettings(draft);
  setCurrentSettings(sanitized);

  cancelLivePersistTimer();
  livePersistTimer = setTimeout(() => {
    livePersistTimer = null;
    const storageLocal = getStorageLocal();
    if (!storageLocal) return;
    const latest = clonePlainSettings(currentSettings);
    pendingSettingsWrites++;
    void Promise.resolve(storageLocal.set({ [SETTINGS_STORAGE_KEY]: latest }))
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
 * Immediately flushes any pending coalesced live-drag write (e.g. on change or popup pagehide).
 */
export async function flushLiveSettings(): Promise<void> {
  if (livePersistTimer === null) return;
  cancelLivePersistTimer();
  const latest = clonePlainSettings(currentSettings);
  persistEarlyBridge(latest);
  const storageLocal = getStorageLocal();
  if (!storageLocal) return;
  pendingSettingsWrites++;
  try {
    await storageLocal.set({ [SETTINGS_STORAGE_KEY]: latest });
  } catch {
    // ignore transient storage errors during page teardown
  } finally {
    pendingSettingsWrites = Math.max(0, pendingSettingsWrites - 1);
  }
}

export async function saveLocalWallpaper(dataUrl: string): Promise<boolean> {
  if (!isValidWallpaperDataUrl(dataUrl)) return false;
  wallpaperLoaded = true;
  setCurrentWallpaper(dataUrl);
  const storageLocal = getStorageLocal();
  if (!storageLocal) return true;
  pendingWallpaperWrites++;
  try {
    await storageLocal.set({ [WALLPAPER_DATA_STORAGE_KEY]: dataUrl });
    return true;
  } finally {
    pendingWallpaperWrites = Math.max(0, pendingWallpaperWrites - 1);
  }
}

export async function clearLocalWallpaper(): Promise<void> {
  wallpaperLoaded = true;
  setCurrentWallpaper('');
  const storageLocal = getStorageLocal();
  if (!storageLocal) return;
  pendingWallpaperWrites++;
  try {
    await storageLocal.remove(WALLPAPER_DATA_STORAGE_KEY);
  } finally {
    pendingWallpaperWrites = Math.max(0, pendingWallpaperWrites - 1);
  }
}

/**
 * React 19 hook backed by useSyncExternalStore for all .tsx components.
 */
export function useSettings(options?: SettingsStoreOptions) {
  seedFromEarlyStateOnce();
  const includeWallpaper = Boolean(options?.includeWallpaper);

  useEffect(() => {
    ensureFlushListeners();
    if (!isInitialized || (includeWallpaper && !wallpaperWanted)) {
      void loadInitialState({ includeWallpaper });
    }
  }, [includeWallpaper]);

  const settings = useSyncExternalStore(
    subscribeSettings,
    getSettingsSnapshot,
    getSettingsSnapshot,
  );
  const localWallpaperDataUrl = useSyncExternalStore(
    subscribeSettings,
    getLocalWallpaperSnapshot,
    getLocalWallpaperSnapshot,
  );
  const initialized = useSyncExternalStore(
    subscribeSettings,
    getInitializedSnapshot,
    getInitializedSnapshot,
  );

  return {
    settings,
    localWallpaperDataUrl,
    initialized,
    ready: () => loadInitialState({ includeWallpaper }),
    saveSettings,
    updateSettings,
    updateSettingsLive,
    flushLiveSettings,
    saveLocalWallpaper,
    clearLocalWallpaper,
  };
}

/**
 * Imperative store accessor for non-React content-script entrypoints & unit tests.
 */
export function useSettingsStore(options?: SettingsStoreOptions) {
  seedFromEarlyStateOnce();
  const includeWallpaper = Boolean(options?.includeWallpaper);
  if (includeWallpaper) {
    wallpaperWanted = true;
  }
  if (!isInitialized) {
    void loadInitialState({ includeWallpaper });
  }
  ensureFlushListeners();

  return {
    settings: {
      get value(): BiliUiSettings {
        return currentSettings;
      },
    },
    localWallpaperDataUrl: {
      get value(): string {
        return currentWallpaper;
      },
    },
    initialized: {
      get value(): boolean {
        return isInitialized;
      },
    },
    subscribe: subscribeSettings,
    ready: () => loadInitialState({ includeWallpaper }),
    saveSettings,
    updateSettings,
    updateSettingsLive,
    flushLiveSettings,
    saveLocalWallpaper,
    clearLocalWallpaper,
  };
}

export const getSettingsStore = useSettingsStore;

/**
 * Resets module-level store state between unit tests.
 */
export function __resetSettingsStoreForTests(): void {
  cancelLivePersistTimer();
  currentSettings = mergeSettings(DEFAULT_SETTINGS);
  lastSettingsJson = JSON.stringify(currentSettings);
  currentWallpaper = '';
  isInitialized = false;
  wallpaperWanted = false;
  wallpaperLoaded = false;
  boundOnChangedTarget = null;
  inFlightInit = null;
  settingsMutationSeq = 0;
  pendingSettingsWrites = 0;
  pendingWallpaperWrites = 0;
  lastEarlyInputsKey = '';
  lastEarlyActive = false;
  lastPersistedSnapshot = '';
  earlySeedChecked = false;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(EARLY_STATE_STORAGE_KEY);
      window.localStorage.removeItem(EARLY_STATE_TS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${EARLY_STATE_COOKIE_NAME}=; path=/; max-age=0`;
    }
  } catch {
    // ignore
  }
  notifyListeners();
}

/**
 * Mirrors compact early-state snapshot to localStorage (< 6KB) and updates host document
 * theme tokens & optional wallpaper layer in a single buildHostThemeCss pass.
 */
export function syncDocumentTheme(
  doc: Document,
  urlStr: string,
  settings: BiliUiSettings,
  localWallpaperDataUrl: string,
  systemPrefersDark: boolean,
): boolean {
  const earlyInputsKey = JSON.stringify([
    urlStr,
    systemPrefersDark,
    settings.enabled,
    settings.theme.mode,
    settings.theme.colorSource,
    settings.theme.presetId,
    settings.theme.customAccentHex,
    settings.theme.ambientFollowAccent,
    settings.theme.glassBlurLevel,
    settings.pageToggles,
  ]);

  let active = lastEarlyActive;
  const hasEarlyStyle = Boolean(doc.getElementById('bui-early-tokens'));
  if (earlyInputsKey !== lastEarlyInputsKey || (active && !hasEarlyStyle)) {
    const applied = applyLiveSettingsToDocument(doc, urlStr, settings, systemPrefersDark);
    active = applied.active;
    lastEarlyInputsKey = earlyInputsKey;
    lastEarlyActive = active;

    if (applied.snapshot !== lastPersistedSnapshot) {
      lastPersistedSnapshot = applied.snapshot;
      if (typeof window !== 'undefined') {
        writeEarlyStatePersistence(doc, window, settings, applied.snapshot);
      }
    }
  }

  const pageId = resolveBiliPage(urlStr);
  syncEarlyPageStyles(doc, pageId, active);
  promoteEarlyStylesToHead(doc);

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
