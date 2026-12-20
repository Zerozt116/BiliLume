import type { BiliUiSettings, GlassBlurLevel } from '../stores/settings-schema';
import { normalizeHex } from '../stores/settings-schema';
import {
  hexToRgb,
  oklchToHex,
  oklchToRgb,
  pickReadableForeground,
  rgbToOklch,
  wcagContrastRatio,
} from './oklch';
import { getPresetHex } from './presets';

export interface DerivedPalette {
  accentHex: string;
  accentFg: '#FFFFFF' | '#111318';
  vars: Record<string, string>;
}

const BLUR_PX_MAP: Record<GlassBlurLevel, string> = {
  standard: '16px',
  lite: '8px',
  off: '0px',
};

export function resolveSeedHex(theme: BiliUiSettings['theme']): string {
  if (theme.colorSource === 'custom') {
    return normalizeHex(theme.customAccentHex) ?? '#FB7299';
  }
  return getPresetHex(theme.presetId);
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function rgbaStr(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Derives a contrast-safe, OKLCH-clamped frosted-glass token set from any seed HEX.
 */
export function deriveThemePalette(
  seedHex: string,
  mode: 'light' | 'dark',
  options: {
    ambientFollowAccent: boolean;
    glassBlurLevel: GlassBlurLevel;
  },
): DerivedPalette {
  const rgb = hexToRgb(seedHex);
  const base = rgbToOklch(rgb.r, rgb.g, rgb.b);

  // Clamp lightness per mode so extreme pale/dark custom picks never break visibility
  const [minL, maxL] = mode === 'light' ? [0.48, 0.66] : [0.64, 0.78];
  let accentL = clamp(base.l, minL, maxL);
  const accentC = clamp(base.c, 0, 0.26);
  const accentH = base.h;

  // Guarantee >= 4.5:1 WCAG contrast against chosen foreground (#FFFFFF or #111318)
  let accentRgb = oklchToRgb(accentL, accentC, accentH);
  let accentFg = pickReadableForeground(accentRgb);
  let contrast = wcagContrastRatio(accentRgb, hexToRgb(accentFg));

  for (let step = 0; step < 12 && contrast < 4.5; step++) {
    accentL =
      accentFg === '#FFFFFF'
        ? clamp(accentL - 0.025, 0.36, maxL)
        : clamp(accentL + 0.025, minL, 0.88);
    accentRgb = oklchToRgb(accentL, accentC, accentH);
    accentFg = pickReadableForeground(accentRgb);
    contrast = wcagContrastRatio(accentRgb, hexToRgb(accentFg));
  }

  const accentHex = oklchToHex(accentL, accentC, accentH);
  const hoverL = mode === 'light' ? clamp(accentL - 0.05, 0.34, 0.7) : clamp(accentL + 0.05, 0.55, 0.88);
  const accentHoverHex = oklchToHex(hoverL, accentC, accentH);

  const ambientHex1 = oklchToHex(mode === 'light' ? 0.76 : 0.62, Math.min(accentC, 0.16), accentH);
  const ambientHex2 = oklchToHex(
    mode === 'light' ? 0.78 : 0.6,
    Math.min(accentC, 0.14),
    (accentH + 35) % 360,
  );

  const isLight = mode === 'light';
  const ambient1 = options.ambientFollowAccent
    ? rgbaStr(ambientHex1, isLight ? 0.24 : 0.25)
    : isLight
      ? 'rgba(148, 163, 184, 0.14)'
      : 'rgba(148, 163, 184, 0.10)';
  const ambient2 = options.ambientFollowAccent
    ? rgbaStr(ambientHex2, isLight ? 0.2 : 0.21)
    : isLight
      ? 'rgba(203, 213, 225, 0.12)'
      : 'rgba(100, 116, 139, 0.08)';

  const blurPx = BLUR_PX_MAP[options.glassBlurLevel];
  const offBlur = options.glassBlurLevel === 'off';

  const vars: Record<string, string> = {
    '--bui-accent': accentHex,
    '--bui-accent-fg': accentFg,
    '--bui-accent-hover': accentHoverHex,
    '--bui-accent-soft': rgbaStr(accentHex, isLight ? 0.14 : 0.2),
    '--bui-accent-border': rgbaStr(accentHex, isLight ? 0.34 : 0.42),
    '--bui-accent-glow': rgbaStr(accentHex, isLight ? 0.34 : 0.44),

    '--bui-bg-canvas': isLight ? '#F3F5FB' : '#0D1017',
    '--bui-glass-bg': isLight
      ? offBlur
        ? 'rgba(255, 255, 255, 0.94)'
        : 'rgba(255, 255, 255, 0.68)'
      : offBlur
        ? 'rgba(22, 26, 35, 0.95)'
        : 'rgba(24, 29, 40, 0.66)',
    '--bui-glass-bg-elevated': isLight
      ? offBlur
        ? 'rgba(255, 255, 255, 0.98)'
        : 'rgba(255, 255, 255, 0.84)'
      : offBlur
        ? 'rgba(28, 33, 45, 0.98)'
        : 'rgba(28, 34, 48, 0.82)',
    '--bui-glass-border': isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(255, 255, 255, 0.13)',
    '--bui-glass-blur': blurPx,
    '--bui-glass-shadow': isLight
      ? '0 8px 28px rgba(15, 23, 42, 0.08)'
      : '0 10px 32px rgba(0, 0, 0, 0.42)',

    '--bui-text-1': isLight ? '#181B24' : '#F1F5F9',
    '--bui-text-2': isLight ? '#525A6B' : '#9CA8BE',
    '--bui-text-3': isLight ? '#858E9F' : '#6D788D',
    '--bui-divider': isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.10)',
    '--bui-btn-secondary-bg': isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.10)',
    '--bui-btn-secondary-border': isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.22)',

    '--bui-ambient-1': ambient1,
    '--bui-ambient-2': ambient2,
    '--bui-shell-offset': '72px',
  };

  return { accentHex, accentFg, vars };
}

function serializeVars(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
}

export function resolveColorMode(
  mode: BiliUiSettings['theme']['mode'],
  systemPrefersDark = false,
): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * Generates CSS variables block for both Shadow Root (:host) and Host Document (:root).
 */
export function buildShadowTokenCss(
  settings: BiliUiSettings,
  systemPrefersDark = false,
): string {
  const seedHex = resolveSeedHex(settings.theme);
  const resolved = resolveColorMode(settings.theme.mode, systemPrefersDark);
  const palette = deriveThemePalette(seedHex, resolved, {
    ambientFollowAccent: settings.theme.ambientFollowAccent,
    glassBlurLevel: settings.theme.glassBlurLevel,
  });

  return `:host {\n${serializeVars(palette.vars)}\n}`;
}

export function buildHostThemeCss(
  settings: BiliUiSettings,
  systemPrefersDark = false,
): string {
  const seedHex = resolveSeedHex(settings.theme);
  const lightPalette = deriveThemePalette(seedHex, 'light', {
    ambientFollowAccent: settings.theme.ambientFollowAccent,
    glassBlurLevel: settings.theme.glassBlurLevel,
  });
  const darkPalette = deriveThemePalette(seedHex, 'dark', {
    ambientFollowAccent: settings.theme.ambientFollowAccent,
    glassBlurLevel: settings.theme.glassBlurLevel,
  });

  const resolved = resolveColorMode(settings.theme.mode, systemPrefersDark);
  const activePalette = resolved === 'dark' ? darkPalette : lightPalette;

  const nativeBridge = `
  --brand_pink: var(--bui-accent);
  --Pi5: var(--bui-accent);
  --Pi6: var(--bui-accent-hover);
  --brand_blue: var(--bui-accent);
  --Lb5: var(--bui-accent);
  --Lb5_u: var(--bui-accent);
  --Lb6: var(--bui-accent-hover);
  --bg1: var(--bui-bg-canvas);
  --bg2: var(--bui-glass-bg);
  --bg3: var(--bui-glass-bg-elevated);
  --bg1_float: var(--bui-glass-bg-elevated);
  --bg2_float: var(--bui-glass-bg);
  --vui_bg1: var(--bui-glass-bg-elevated);
  --vui_bg2: var(--bui-glass-bg);
  --vui_bg3: var(--bui-bg-canvas);
  --graph_bg_regular: var(--bui-glass-bg);
  --graph_bg_thin: var(--bui-glass-bg);
  --graph_bg_thick: var(--bui-glass-bg-elevated);
  --text1: var(--bui-text-1);
  --text2: var(--bui-text-2);
  --text3: var(--bui-text-3);
  --text4: var(--bui-text-3);
  --graph_weak: var(--bui-text-3);
  --graph_icon: var(--bui-text-2);
  --line_regular: var(--bui-divider);
  --line_light: var(--bui-divider);
  --line_bold: var(--bui-divider);
  --brand_pink_thin: var(--bui-accent-soft);`;

  return `
html[data-bui-active="true"] {
${serializeVars(activePalette.vars)}
${nativeBridge}
  background-color: var(--bui-bg-canvas) !important;
  color: var(--bui-text-1);
}

html[data-bui-active="true"][data-bui-theme="light"] {
${serializeVars(lightPalette.vars)}
}

html[data-bui-active="true"][data-bui-theme="dark"] {
${serializeVars(darkPalette.vars)}
}

html[data-bui-active="true"] body {
  background:
    radial-gradient(circle at 12% 10%, var(--bui-ambient-1), transparent 44%),
    radial-gradient(circle at 88% 16%, var(--bui-ambient-2), transparent 46%),
    var(--bui-bg-canvas) !important;
  background-attachment: fixed !important;
  color: var(--bui-text-1);
  padding-top: var(--bui-shell-offset) !important;
}

html[data-bui-active="true"][data-bui-fullscreen="true"] body {
  padding-top: 0 !important;
}

html[data-bui-active="true"] .bili-header,
html[data-bui-active="true"] #biliMainHeader,
html[data-bui-active="true"] #bili-header-container,
html[data-bui-active="true"] .bili-header-container,
html[data-bui-active="true"] #biliHeader,
html[data-bui-active="true"] .bili-header-placeholder,
html[data-bui-active="true"] .international-header,
html[data-bui-active="true"] .mini-header {
  display: none !important;
}

/* Strictly scoped to homepage so /video/* (#i_cecream / #app) is never affected */
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) #i_cecream,
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) .bili-feed4,
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) .palette-button-wrap {
  display: none !important;
}

/* Zero-FOUC compact space banner clamp at document_start */
html[data-bui-active="true"][data-bui-page="space"]:not([data-bui-space-native="true"]) #navigator-fixed {
  display: none !important;
}

/* Zero-FOUC video page ad & floating clutter suppression at document_start */
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) #slide_ad,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .slide-ad-exp,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .ad-report,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .ad-floor-exp,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .pop-live-small-mode,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .fixed-sidenav-storage,
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) .palette-button-wrap {
  display: none !important;
}

/* Zero-FOUC moments sidebars suppression at document_start */
html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"]) .bili-dyn-home--member > aside.left,
html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"]) .bili-dyn-home--member > aside.right,
html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"]) .bili-dyn-search-trendings,
html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"]) .bili-dyn-banner {
  display: none !important;
}

/* Zero-FOUC duplicate search input suppression at document_start */
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-input,
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-input-wrap,
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-input-container,
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-center,
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-fixed-header,
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .search-sticky-header {
  display: none !important;
}

/* Strictly scoped to media library routes (/history, /account/history, /watchlater*) */
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #app,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #i_cecream,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .bili-history,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .history-wrap,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .watch-later-list,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .palette-button-wrap {
  display: none !important;
}
`.trim();
}
