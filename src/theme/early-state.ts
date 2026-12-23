import { isPageEnabled, resolveBiliPage } from '../adapters/registry';
import type {
  BiliUiSettings,
  GlassBlurLevel,
  PageId,
  PresetId,
  ThemeColorSource,
  ThemeMode,
} from '../stores/settings-schema';
import { DEFAULT_SETTINGS, mergeSettings } from '../stores/settings-schema';
import { buildHostThemeCss, resolveColorMode } from './tokens';

export const EARLY_STATE_STORAGE_KEY = 'bui:early-state-v1';
export const EARLY_STATE_TS_STORAGE_KEY = 'bui:early-ts-v1';
export const EARLY_STATE_COOKIE_NAME = 'bui_early_v1';
export const EARLY_STYLE_ELEMENT_ID = 'bui-early-tokens';

const EARLY_PAGE_ORDER: readonly PageId[] = [
  'home',
  'space',
  'video',
  'moments',
  'search',
  'library',
];

const EARLY_COOKIE_PAYLOAD_RE =
  /^v1\.[0-9a-z]{1,12}\.[01]\.[lds]\.[pc]\.[a-z]{3,10}\.[0-9A-F]{6}\.[01]\.[slo]\.[01]{6}$/;

const EARLY_PAGE_STYLE_IDS_TO_CLEAR = [
  'bui-early-page-mask',
  'bui-moments-styles',
  'bui-space-styles',
  'bui-video-styles',
  'bui-search-styles',
] as const;

export type EarlyThemeConfig = Pick<
  BiliUiSettings['theme'],
  'mode' | 'colorSource' | 'presetId' | 'customAccentHex' | 'ambientFollowAccent' | 'glassBlurLevel'
>;

export interface EarlyStateSnapshot {
  enabled: boolean;
  mode: ThemeMode;
  theme?: EarlyThemeConfig;
  pageToggles: Record<PageId, boolean>;
  hostCss: string;
}

function pickEarlyTheme(theme: BiliUiSettings['theme']): EarlyThemeConfig {
  return {
    mode: theme.mode,
    colorSource: theme.colorSource,
    presetId: theme.presetId,
    customAccentHex: theme.customAccentHex,
    ambientFollowAccent: theme.ambientFollowAccent,
    glassBlurLevel: theme.glassBlurLevel,
  };
}

export function serializeEarlyState(
  settings: BiliUiSettings,
  systemPrefersDark = false,
): string {
  const snapshot: EarlyStateSnapshot = {
    enabled: settings.enabled,
    mode: settings.theme.mode,
    theme: pickEarlyTheme(settings.theme),
    pageToggles: { ...settings.pageToggles },
    hostCss: buildHostThemeCss(settings, systemPrefersDark),
  };
  return JSON.stringify(snapshot);
}

function parseSnapshot(rawSnapshot: string | null, systemPrefersDark: boolean): EarlyStateSnapshot {
  if (rawSnapshot) {
    try {
      const parsed = JSON.parse(rawSnapshot) as Partial<EarlyStateSnapshot>;
      if (
        parsed &&
        typeof parsed.enabled === 'boolean' &&
        parsed.pageToggles &&
        typeof parsed.pageToggles === 'object'
      ) {
        const merged = mergeSettings({
          enabled: parsed.enabled,
          theme: parsed.theme ?? { mode: parsed.mode },
          pageToggles: parsed.pageToggles,
        });
        return {
          enabled: merged.enabled,
          mode: merged.theme.mode,
          theme: pickEarlyTheme(merged.theme),
          pageToggles: merged.pageToggles,
          // Always derive hostCss deterministically from validated theme tokens;
          // never trust raw CSS strings stored in Main-World window.localStorage.
          hostCss: buildHostThemeCss(merged, systemPrefersDark),
        };
      }
    } catch {
      // Fall through to safe default snapshot
    }
  }

  return {
    enabled: DEFAULT_SETTINGS.enabled,
    mode: DEFAULT_SETTINGS.theme.mode,
    theme: pickEarlyTheme(DEFAULT_SETTINGS.theme),
    pageToggles: { ...DEFAULT_SETTINGS.pageToggles },
    hostCss: buildHostThemeCss(DEFAULT_SETTINGS, systemPrefersDark),
  };
}

export function encodeEarlyCookiePayload(
  settings: Pick<BiliUiSettings, 'enabled' | 'theme' | 'pageToggles'>,
  tsMs = Date.now(),
): string {
  const merged = mergeSettings(settings);
  const safeTs = Number.isFinite(tsMs) && tsMs >= 0 ? Math.floor(tsMs) : Date.now();
  const ts36 = safeTs.toString(36);
  const enabledBit = merged.enabled ? '1' : '0';
  const modeCode =
    merged.theme.mode === 'light' ? 'l' : merged.theme.mode === 'dark' ? 'd' : 's';
  const sourceCode = merged.theme.colorSource === 'custom' ? 'c' : 'p';
  const presetId = merged.theme.presetId;
  const hex6 = merged.theme.customAccentHex.replace(/^#/, '').toUpperCase();
  const ambientBit = merged.theme.ambientFollowAccent ? '1' : '0';
  const blurCode =
    merged.theme.glassBlurLevel === 'lite'
      ? 'l'
      : merged.theme.glassBlurLevel === 'off'
        ? 'o'
        : 's';
  const pageBits = EARLY_PAGE_ORDER.map((id) => (merged.pageToggles[id] ? '1' : '0')).join('');
  return `v1.${ts36}.${enabledBit}.${modeCode}.${sourceCode}.${presetId}.${hex6}.${ambientBit}.${blurCode}.${pageBits}`;
}

export function decodeEarlyCookiePayload(
  rawCookieValue: string,
): { tsMs: number; settings: BiliUiSettings } | null {
  if (typeof rawCookieValue !== 'string' || !EARLY_COOKIE_PAYLOAD_RE.test(rawCookieValue)) {
    return null;
  }

  const parts = rawCookieValue.split('.');
  if (parts.length !== 10) return null;

  const ts36 = parts[1];
  const enabledBit = parts[2];
  const modeCode = parts[3];
  const sourceCode = parts[4];
  const presetId = parts[5];
  const hex6 = parts[6];
  const ambientBit = parts[7];
  const blurCode = parts[8];
  const pageBits = parts[9];
  if (
    !ts36 ||
    !enabledBit ||
    !modeCode ||
    !sourceCode ||
    !presetId ||
    !hex6 ||
    !ambientBit ||
    !blurCode ||
    !pageBits
  ) {
    return null;
  }

  const tsMs = Number.parseInt(ts36, 36);
  if (!Number.isFinite(tsMs) || tsMs < 0) return null;

  const mode: ThemeMode = modeCode === 'l' ? 'light' : modeCode === 'd' ? 'dark' : 'system';
  const colorSource: ThemeColorSource = sourceCode === 'c' ? 'custom' : 'preset';
  const glassBlurLevel: GlassBlurLevel =
    blurCode === 'l' ? 'lite' : blurCode === 'o' ? 'off' : 'standard';

  const pageToggles = { ...DEFAULT_SETTINGS.pageToggles };
  for (let i = 0; i < EARLY_PAGE_ORDER.length; i++) {
    const pageId = EARLY_PAGE_ORDER[i];
    if (pageId) {
      pageToggles[pageId] = pageBits[i] === '1';
    }
  }

  const settings = mergeSettings({
    enabled: enabledBit === '1',
    theme: {
      mode,
      colorSource,
      presetId: presetId as PresetId,
      customAccentHex: `#${hex6}`,
      ambientFollowAccent: ambientBit === '1',
      glassBlurLevel,
    },
    pageToggles,
  });

  return { tsMs, settings };
}

export function readEarlyCookieFromDocument(
  doc: Document,
): { tsMs: number; settings: BiliUiSettings } | null {
  let rawCookie = '';
  try {
    rawCookie = doc.cookie || '';
  } catch {
    return null;
  }
  if (!rawCookie) return null;

  const prefix = `${EARLY_STATE_COOKIE_NAME}=`;
  let best: { tsMs: number; settings: BiliUiSettings } | null = null;
  for (const part of rawCookie.split(';')) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const val = trimmed.slice(prefix.length);
    const decoded = decodeEarlyCookiePayload(val);
    if (decoded && (!best || decoded.tsMs > best.tsMs)) {
      best = decoded;
    }
  }
  return best;
}

export function writeEarlyStatePersistence(
  doc: Document,
  win: Window,
  settings: Pick<BiliUiSettings, 'enabled' | 'theme' | 'pageToggles'>,
  snapshot: string,
  tsMs = Date.now(),
): void {
  const safeTs = Number.isFinite(tsMs) && tsMs >= 0 ? Math.floor(tsMs) : Date.now();
  try {
    win.localStorage.setItem(EARLY_STATE_STORAGE_KEY, snapshot);
    win.localStorage.setItem(EARLY_STATE_TS_STORAGE_KEY, String(safeTs));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }

  const payload = encodeEarlyCookiePayload(settings, safeTs);
  let domainSuffix = '';
  try {
    const host = win.location?.hostname?.toLowerCase() ?? '';
    if (host === 'bilibili.com' || host.endsWith('.bilibili.com')) {
      domainSuffix = '; domain=.bilibili.com';
    }
  } catch {
    domainSuffix = '';
  }

  try {
    doc.cookie = `${EARLY_STATE_COOKIE_NAME}=${payload}; path=/; max-age=31536000; SameSite=Lax${domainSuffix}`;
  } catch {
    // Ignore restricted cookie contexts
  }
}

function readLocalStorageEarlySettings(
  win: Window,
): { tsMs: number; settings: BiliUiSettings; rawSnapshot: string } | null {
  let rawSnapshot: string | null = null;
  let rawTs: string | null = null;
  try {
    rawSnapshot = win.localStorage.getItem(EARLY_STATE_STORAGE_KEY);
    rawTs = win.localStorage.getItem(EARLY_STATE_TS_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!rawSnapshot) return null;

  try {
    const parsed = JSON.parse(rawSnapshot) as Partial<EarlyStateSnapshot>;
    if (
      parsed &&
      typeof parsed.enabled === 'boolean' &&
      parsed.pageToggles &&
      typeof parsed.pageToggles === 'object'
    ) {
      const settings = mergeSettings({
        enabled: parsed.enabled,
        theme: parsed.theme ?? { mode: parsed.mode },
        pageToggles: parsed.pageToggles,
      });
      const parsedTs = rawTs !== null ? Number(rawTs) : 0;
      const tsMs = Number.isFinite(parsedTs) && parsedTs >= 0 ? parsedTs : 0;
      return { tsMs, settings, rawSnapshot };
    }
  } catch {
    return null;
  }
  return null;
}

export function readBestEarlySettings(
  doc?: Document,
  win?: Window,
  systemPrefersDark = false,
): { settings: BiliUiSettings; rawSnapshot: string } | null {
  const cookieCandidate = doc ? readEarlyCookieFromDocument(doc) : null;
  const localCandidate = win ? readLocalStorageEarlySettings(win) : null;

  if (!cookieCandidate && !localCandidate) {
    return null;
  }

  if (cookieCandidate && (!localCandidate || cookieCandidate.tsMs > localCandidate.tsMs)) {
    return {
      settings: cookieCandidate.settings,
      rawSnapshot: serializeEarlyState(cookieCandidate.settings, systemPrefersDark),
    };
  }

  if (localCandidate) {
    return {
      settings: localCandidate.settings,
      rawSnapshot: localCandidate.rawSnapshot,
    };
  }

  return null;
}

export function clearDocumentTheme(doc: Document): void {
  const html = doc.documentElement;
  html.removeAttribute('data-bui-active');
  html.removeAttribute('data-bui-page');
  html.removeAttribute('data-bui-theme');
  html.removeAttribute('data-bui-fullscreen');
  html.removeAttribute('data-bui-wallpaper');
  html.removeAttribute('data-bui-native-peek');
  html.removeAttribute('data-bui-moments-ready');
  doc.getElementById(EARLY_STYLE_ELEMENT_ID)?.remove();
  doc.getElementById('bui-wallpaper-layer')?.remove();
  for (const id of EARLY_PAGE_STYLE_IDS_TO_CLEAR) {
    doc.getElementById(id)?.remove();
  }
}

export function applyEarlyStateToDocument(
  doc: Document,
  urlStr: string,
  rawSnapshot: string | null,
  systemPrefersDark = false,
): boolean {
  const pageId = resolveBiliPage(urlStr);
  if (!pageId) {
    clearDocumentTheme(doc);
    return false;
  }

  const snapshot = parseSnapshot(rawSnapshot, systemPrefersDark);
  const { active } = isPageEnabled(urlStr, {
    enabled: snapshot.enabled,
    pageToggles: snapshot.pageToggles,
  });

  if (!active) {
    clearDocumentTheme(doc);
    return false;
  }

  const html = doc.documentElement;
  html.dataset.buiActive = 'true';
  html.dataset.buiPage = pageId;
  html.dataset.buiTheme = resolveColorMode(snapshot.mode, systemPrefersDark);

  let styleEl = doc.getElementById(EARLY_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = EARLY_STYLE_ELEMENT_ID;
    (doc.head || html).appendChild(styleEl);
  }
  if (styleEl.textContent !== snapshot.hostCss) {
    styleEl.textContent = snapshot.hostCss;
  }
  return true;
}

/**
 * Applies validated live BiliUiSettings directly to the host document in a single
 * buildHostThemeCss pass and returns the compact early-state snapshot string.
 */
export function applyLiveSettingsToDocument(
  doc: Document,
  urlStr: string,
  settings: BiliUiSettings,
  systemPrefersDark = false,
): { active: boolean; snapshot: string } {
  const hostCss = buildHostThemeCss(settings, systemPrefersDark);
  const snapshotObj: EarlyStateSnapshot = {
    enabled: settings.enabled,
    mode: settings.theme.mode,
    theme: pickEarlyTheme(settings.theme),
    pageToggles: { ...settings.pageToggles },
    hostCss,
  };
  const snapshot = JSON.stringify(snapshotObj);

  const pageId = resolveBiliPage(urlStr);
  if (!pageId) {
    clearDocumentTheme(doc);
    return { active: false, snapshot };
  }

  const { active } = isPageEnabled(urlStr, {
    enabled: settings.enabled,
    pageToggles: settings.pageToggles,
  });
  if (!active) {
    clearDocumentTheme(doc);
    return { active: false, snapshot };
  }

  const html = doc.documentElement;
  html.dataset.buiActive = 'true';
  html.dataset.buiPage = pageId;
  html.dataset.buiTheme = resolveColorMode(settings.theme.mode, systemPrefersDark);

  let styleEl = doc.getElementById(EARLY_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = EARLY_STYLE_ELEMENT_ID;
    (doc.head || html).appendChild(styleEl);
  }
  if (styleEl.textContent !== hostCss) {
    styleEl.textContent = hostCss;
  }
  return { active: true, snapshot };
}
