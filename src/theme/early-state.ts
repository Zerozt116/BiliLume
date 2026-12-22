import { isPageEnabled, resolveBiliPage } from '../adapters/registry';
import type { BiliUiSettings, PageId, ThemeMode } from '../stores/settings-schema';
import { DEFAULT_SETTINGS, mergeSettings } from '../stores/settings-schema';
import { buildHostThemeCss, resolveColorMode } from './tokens';

export const EARLY_STATE_STORAGE_KEY = 'bui:early-state-v1';
export const EARLY_STYLE_ELEMENT_ID = 'bui-early-tokens';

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

export function clearDocumentTheme(doc: Document): void {
  const html = doc.documentElement;
  html.removeAttribute('data-bui-active');
  html.removeAttribute('data-bui-page');
  html.removeAttribute('data-bui-theme');
  html.removeAttribute('data-bui-fullscreen');
  html.removeAttribute('data-bui-wallpaper');
  html.removeAttribute('data-bui-native-peek');
  doc.getElementById(EARLY_STYLE_ELEMENT_ID)?.remove();
  doc.getElementById('bui-wallpaper-layer')?.remove();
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
