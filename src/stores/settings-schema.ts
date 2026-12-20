export type ThemeMode = 'light' | 'dark' | 'system';
export type ThemeColorSource = 'preset' | 'custom';
export type PresetId = 'sakura' | 'aurora' | 'mint' | 'violet' | 'amber' | 'mist';
export type GlassBlurLevel = 'standard' | 'lite' | 'off';
export type WallpaperSource = 'none' | 'url' | 'local';
export type PageId = 'home' | 'space' | 'video' | 'moments' | 'search' | 'library';

export interface BiliUiSettings {
  version: 1;
  enabled: boolean;
  theme: {
    mode: ThemeMode;
    colorSource: ThemeColorSource;
    presetId: PresetId;
    customAccentHex: string;
    savedCustomColors: string[];
    ambientFollowAccent: boolean;
    glassBlurLevel: GlassBlurLevel;
    wallpaper: {
      enabled: boolean;
      source: WallpaperSource;
      url: string;
      blurPx: number;
      dimOpacity: number;
    };
  };
  navigation: {
    openVideoInNewTab: boolean;
    autoHideOnScroll: boolean;
    showSearchHotwords: boolean;
  };
  pageToggles: Record<PageId, boolean>;
  features: {
    videoAutoWidescreen: boolean;
    homeHoverPreview: boolean;
    homeFilters: {
      minViews: number;
      minDurationSec: number;
      blockedKeywords: string[];
      blockedUpNames: string[];
    };
  };
}

export const MAX_SAVED_CUSTOM_COLORS = 6;

const VALID_MODES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_COLOR_SOURCES = new Set<ThemeColorSource>(['preset', 'custom']);
const VALID_PRESETS = new Set<PresetId>(['sakura', 'aurora', 'mint', 'violet', 'amber', 'mist']);
const VALID_BLUR_LEVELS = new Set<GlassBlurLevel>(['standard', 'lite', 'off']);
const VALID_WALLPAPER_SOURCES = new Set<WallpaperSource>(['none', 'url', 'local']);

export const DEFAULT_SETTINGS: BiliUiSettings = {
  version: 1,
  enabled: true,
  theme: {
    mode: 'system',
    colorSource: 'preset',
    presetId: 'sakura',
    customAccentHex: '#FB7299',
    savedCustomColors: [],
    ambientFollowAccent: true,
    glassBlurLevel: 'standard',
    wallpaper: {
      enabled: false,
      source: 'none',
      url: '',
      blurPx: 12,
      dimOpacity: 0.3,
    },
  },
  navigation: {
    openVideoInNewTab: true,
    autoHideOnScroll: false,
    showSearchHotwords: false,
  },
  pageToggles: {
    home: true,
    space: true,
    video: true,
    moments: true,
    search: true,
    library: true,
  },
  features: {
    videoAutoWidescreen: false,
    homeHoverPreview: true,
    homeFilters: {
      minViews: 0,
      minDurationSec: 0,
      blockedKeywords: [],
      blockedUpNames: [],
    },
  },
};

export function normalizeHex(input: string): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  return null;
}

export function pushSavedCustomColor(list: string[], hex: string): string[] {
  const normalized = normalizeHex(hex);
  if (!normalized) return [...list];
  const deduped = [normalized];
  for (const item of list) {
    const valid = normalizeHex(item);
    if (valid && !deduped.includes(valid)) {
      deduped.push(valid);
    }
    if (deduped.length >= MAX_SAVED_CUSTOM_COLORS) break;
  }
  return deduped;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeStringArray(value: unknown, maxLen = 100): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxLen);
}

function sanitizeSavedColors(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeHex(item);
    if (normalized && !out.includes(normalized)) {
      out.push(normalized);
    }
    if (out.length >= MAX_SAVED_CUSTOM_COLORS) break;
  }
  return out;
}

export function sanitizeWallpaperUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n\f]/.test(trimmed)) return '';
  if (trimmed === 'bui-local:wallpaper') return trimmed;
  const candidate = trimmed.startsWith('http://') ? `https://${trimmed.slice(7)}` : trimmed;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

export function mergeSettings(partial: unknown): BiliUiSettings {
  if (!isRecord(partial)) {
    return structuredClone(DEFAULT_SETTINGS);
  }

  const rawTheme = isRecord(partial.theme) ? partial.theme : {};
  const rawWallpaper = isRecord(rawTheme.wallpaper) ? rawTheme.wallpaper : {};
  const rawNav = isRecord(partial.navigation) ? partial.navigation : {};
  const rawPages = isRecord(partial.pageToggles) ? partial.pageToggles : {};
  const rawFeatures = isRecord(partial.features) ? partial.features : {};
  const rawHomeFilters = isRecord(rawFeatures.homeFilters) ? rawFeatures.homeFilters : {};

  const mode = VALID_MODES.has(rawTheme.mode as ThemeMode)
    ? (rawTheme.mode as ThemeMode)
    : DEFAULT_SETTINGS.theme.mode;

  const colorSource = VALID_COLOR_SOURCES.has(rawTheme.colorSource as ThemeColorSource)
    ? (rawTheme.colorSource as ThemeColorSource)
    : DEFAULT_SETTINGS.theme.colorSource;

  const presetId = VALID_PRESETS.has(rawTheme.presetId as PresetId)
    ? (rawTheme.presetId as PresetId)
    : DEFAULT_SETTINGS.theme.presetId;

  const customAccentHex =
    (typeof rawTheme.customAccentHex === 'string' && normalizeHex(rawTheme.customAccentHex)) ||
    DEFAULT_SETTINGS.theme.customAccentHex;

  const glassBlurLevel = VALID_BLUR_LEVELS.has(rawTheme.glassBlurLevel as GlassBlurLevel)
    ? (rawTheme.glassBlurLevel as GlassBlurLevel)
    : DEFAULT_SETTINGS.theme.glassBlurLevel;

  const wallpaperSource = VALID_WALLPAPER_SOURCES.has(rawWallpaper.source as WallpaperSource)
    ? (rawWallpaper.source as WallpaperSource)
    : DEFAULT_SETTINGS.theme.wallpaper.source;

  const rawUrl = typeof rawWallpaper.url === 'string' ? rawWallpaper.url.trim() : '';
  const safeWallpaperUrl = sanitizeWallpaperUrl(rawUrl);

  return {
    version: 1,
    enabled: typeof partial.enabled === 'boolean' ? partial.enabled : DEFAULT_SETTINGS.enabled,
    theme: {
      mode,
      colorSource,
      presetId,
      customAccentHex,
      savedCustomColors: sanitizeSavedColors(rawTheme.savedCustomColors),
      ambientFollowAccent:
        typeof rawTheme.ambientFollowAccent === 'boolean'
          ? rawTheme.ambientFollowAccent
          : DEFAULT_SETTINGS.theme.ambientFollowAccent,
      glassBlurLevel,
      wallpaper: {
        enabled:
          typeof rawWallpaper.enabled === 'boolean'
            ? rawWallpaper.enabled
            : DEFAULT_SETTINGS.theme.wallpaper.enabled,
        source: wallpaperSource,
        url: safeWallpaperUrl,
        blurPx: clamp(
          typeof rawWallpaper.blurPx === 'number'
            ? rawWallpaper.blurPx
            : DEFAULT_SETTINGS.theme.wallpaper.blurPx,
          0,
          32,
        ),
        dimOpacity: clamp(
          typeof rawWallpaper.dimOpacity === 'number'
            ? rawWallpaper.dimOpacity
            : DEFAULT_SETTINGS.theme.wallpaper.dimOpacity,
          0,
          0.85,
        ),
      },
    },
    navigation: {
      openVideoInNewTab:
        typeof rawNav.openVideoInNewTab === 'boolean'
          ? rawNav.openVideoInNewTab
          : DEFAULT_SETTINGS.navigation.openVideoInNewTab,
      autoHideOnScroll:
        typeof rawNav.autoHideOnScroll === 'boolean'
          ? rawNav.autoHideOnScroll
          : DEFAULT_SETTINGS.navigation.autoHideOnScroll,
      showSearchHotwords:
        typeof rawNav.showSearchHotwords === 'boolean'
          ? rawNav.showSearchHotwords
          : DEFAULT_SETTINGS.navigation.showSearchHotwords,
    },
    pageToggles: {
      home: typeof rawPages.home === 'boolean' ? rawPages.home : DEFAULT_SETTINGS.pageToggles.home,
      space:
        typeof rawPages.space === 'boolean' ? rawPages.space : DEFAULT_SETTINGS.pageToggles.space,
      video:
        typeof rawPages.video === 'boolean' ? rawPages.video : DEFAULT_SETTINGS.pageToggles.video,
      moments:
        typeof rawPages.moments === 'boolean'
          ? rawPages.moments
          : DEFAULT_SETTINGS.pageToggles.moments,
      search:
        typeof rawPages.search === 'boolean'
          ? rawPages.search
          : DEFAULT_SETTINGS.pageToggles.search,
      library:
        typeof rawPages.library === 'boolean'
          ? rawPages.library
          : DEFAULT_SETTINGS.pageToggles.library,
    },
    features: {
      videoAutoWidescreen:
        typeof rawFeatures.videoAutoWidescreen === 'boolean'
          ? rawFeatures.videoAutoWidescreen
          : DEFAULT_SETTINGS.features.videoAutoWidescreen,
      homeHoverPreview:
        typeof rawFeatures.homeHoverPreview === 'boolean'
          ? rawFeatures.homeHoverPreview
          : DEFAULT_SETTINGS.features.homeHoverPreview,
      homeFilters: {
        minViews: clamp(
          typeof rawHomeFilters.minViews === 'number' ? rawHomeFilters.minViews : 0,
          0,
          100_000_000,
        ),
        minDurationSec: clamp(
          typeof rawHomeFilters.minDurationSec === 'number' ? rawHomeFilters.minDurationSec : 0,
          0,
          86_400,
        ),
        blockedKeywords: sanitizeStringArray(rawHomeFilters.blockedKeywords),
        blockedUpNames: sanitizeStringArray(rawHomeFilters.blockedUpNames),
      },
    },
  };
}
