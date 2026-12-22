import type { BiliUiSettings, GlassBlurLevel } from '../stores/settings-schema';
import { normalizeHex } from '../stores/settings-schema';
import {
  hexToRgb,
  oklchToHex,
  oklchToRgb,
  pickReadableForeground,
  rgbToOklch,
  wcagContrastRatio,
  WHITE_FIRST_MIN_CONTRAST,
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
  const [minL, maxL] = mode === 'light' ? [0.48, 0.66] : [0.62, 0.72];
  let accentL = clamp(base.l, minL, maxL);
  const accentC = clamp(base.c, 0, 0.26);
  const accentH = base.h;

  // White-first foreground for saturated accents; dark foreground fallback for pale yellow/lime/near-white picks
  const isPaleCustomPick =
    base.l >= 0.8 && ((base.h >= 65 && base.h <= 135) || base.c < 0.05);

  let accentRgb = oklchToRgb(accentL, accentC, accentH);
  let accentFg: '#FFFFFF' | '#111318';

  if (isPaleCustomPick) {
    accentFg = '#111318';
    const darkFgRgb = hexToRgb(accentFg);
    for (let step = 0; step < 12 && wcagContrastRatio(accentRgb, darkFgRgb) < 4.5; step++) {
      accentL = clamp(accentL + 0.025, minL, 0.88);
      accentRgb = oklchToRgb(accentL, accentC, accentH);
    }
  } else {
    const whiteRgb = hexToRgb('#FFFFFF');
    const floorL = mode === 'light' ? 0.42 : 0.6;
    for (
      let step = 0;
      step < 10 && wcagContrastRatio(accentRgb, whiteRgb) < WHITE_FIRST_MIN_CONTRAST;
      step++
    ) {
      accentL = clamp(accentL - 0.015, floorL, maxL);
      accentRgb = oklchToRgb(accentL, accentC, accentH);
    }
    accentFg = pickReadableForeground(accentRgb);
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
        : 'rgba(20, 25, 36, 0.76)',
    '--bui-glass-bg-elevated': isLight
      ? offBlur
        ? 'rgba(255, 255, 255, 0.98)'
        : 'rgba(255, 255, 255, 0.84)'
      : offBlur
        ? 'rgba(28, 33, 45, 0.98)'
        : 'rgba(26, 32, 46, 0.86)',
    '--bui-glass-border': isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(255, 255, 255, 0.13)',
    '--bui-glass-blur': blurPx,
    '--bui-glass-filter': offBlur ? 'none' : `blur(${blurPx})`,
    '--bui-glass-shadow': isLight
      ? '0 8px 28px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.92)'
      : '0 10px 32px rgba(0,0,0,.44),inset 0 1px 0 rgba(255,255,255,.12)',

    '--bui-text-1': isLight ? '#181B24' : '#F1F5F9',
    '--bui-text-2': isLight ? '#525A6B' : '#C2CEE0',
    '--bui-text-3': isLight ? '#858E9F' : '#97A6BE',
    '--bui-divider': isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.10)',
    '--bui-btn-secondary-bg': isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.10)',
    '--bui-btn-secondary-border': isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.22)',
    '--bui-popover-bg': isLight ? 'rgba(250, 251, 255, 0.97)' : 'rgba(26, 31, 44, 0.97)',
    '--bui-popover-subtle': isLight ? 'rgba(240, 243, 250, 0.98)' : 'rgba(19, 23, 34, 0.98)',
    '--bui-popover-hover': isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.11)',

    '--bui-ambient-1': ambient1,
    '--bui-ambient-2': ambient2,
    '--bui-shell-offset': '72px',
    '--bui-container-max': '2560px',
    '--bui-page-gutter': 'clamp(20px, 2.8vw, 56px)',
  };

  return { accentHex, accentFg, vars };
}

function serializeVars(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join('');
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
  _systemPrefersDark = false,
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

  const nativeBridge = [
    '--brand_pink: var(--bui-accent);',
    '--Pi5: var(--bui-accent);',
    '--Pi6: var(--bui-accent-hover);',
    '--brand_blue: var(--bui-accent);',
    '--Lb5: var(--bui-accent);',
    '--Lb5_u: var(--bui-accent);',
    '--Lb6: var(--bui-accent-hover);',
    '--bg1: var(--bui-bg-canvas);',
    '--bg2: var(--bui-glass-bg);',
    '--bg3: var(--bui-glass-bg-elevated);',
    '--bg1_float: var(--bui-glass-bg-elevated);',
    '--bg2_float: var(--bui-glass-bg);',
    '--vui_bg1: var(--bui-glass-bg-elevated);',
    '--vui_bg2: var(--bui-glass-bg);',
    '--vui_bg3: var(--bui-bg-canvas);',
    '--graph_bg_regular: var(--bui-glass-bg);',
    '--graph_bg_thin: var(--bui-glass-bg);',
    '--graph_bg_thick: var(--bui-glass-bg-elevated);',
    '--text1: var(--bui-text-1);',
    '--text2: var(--bui-text-2);',
    '--text3: var(--bui-text-3);',
    '--text4: var(--bui-text-3);',
    '--graph_weak: var(--bui-text-3);',
    '--graph_icon: var(--bui-text-2);',
    '--line_regular: var(--bui-divider);',
    '--line_light: var(--bui-divider);',
    '--line_bold: var(--bui-divider);',
    '--brand_pink_thin: var(--bui-accent-soft);',
  ].join('');

  const sharedVars: Record<string, string> = {};
  const lightOnlyVars: Record<string, string> = {};
  const darkOnlyVars: Record<string, string> = {};
  for (const [k, lightVal] of Object.entries(lightPalette.vars)) {
    const darkVal = darkPalette.vars[k];
    if (darkVal === lightVal) {
      sharedVars[k] = lightVal;
    } else {
      lightOnlyVars[k] = lightVal;
      if (darkVal !== undefined) {
        darkOnlyVars[k] = darkVal;
      }
    }
  }

  return `html[data-bui-active="true"]{${serializeVars(sharedVars)}}
html[data-bui-active="true"][data-bui-theme="light"]:not([data-bui-native-peek="true"]){${serializeVars(lightOnlyVars)}color-scheme: light;}
html[data-bui-active="true"][data-bui-theme="dark"]:not([data-bui-native-peek="true"]){${serializeVars(darkOnlyVars)}color-scheme: dark;}
html[data-bui-active="true"]:not([data-bui-native-peek="true"]){${nativeBridge}background-color:var(--bui-bg-canvas)!important;background-image:none!important;color:var(--bui-text-1);}
html[data-bui-active="true"]:not([data-bui-native-peek="true"]) body{background:radial-gradient(circle at 12% 10%,var(--bui-ambient-1),transparent 44%),radial-gradient(circle at 88% 16%,var(--bui-ambient-2),transparent 46%),var(--bui-bg-canvas)!important;background-attachment:fixed!important;min-height:100vh!important;color:var(--bui-text-1);padding-top:var(--bui-shell-offset)!important;}
html[data-bui-active="true"][data-bui-wallpaper="true"]:not([data-bui-native-peek="true"]) body{background:transparent!important;}
html[data-bui-native-peek="true"] #bui-wallpaper-layer{display:none!important;}
html[data-bui-active="true"][data-bui-fullscreen="true"] body{padding-top:0!important;}
html[data-bui-active="true"]:not([data-bui-native-peek="true"]) :is(.bili-header,#biliMainHeader,#bili-header-container,.bili-header-container,#biliHeader,.bili-header-placeholder,.international-header,.mini-header){display:none!important;}
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) #i_cecream,
html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) :is(.bili-feed4,.palette-button-wrap){display:none!important;}
html[data-bui-active="true"][data-bui-page="space"]:not([data-bui-space-native="true"]) #navigator-fixed{display:none!important;}
html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"]) :is(#slide_ad,.slide-ad-exp,.ad-report,.ad-floor-exp,.pop-live-small-mode,.fixed-sidenav-storage,.palette-button-wrap){display:none!important;}
html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"]) :is(.bili-dyn-home--member>aside.left,.bili-dyn-home--member>aside.right,.bili-dyn-search-trendings,.bili-dyn-banner,#app .bg:not(main *),#app .bgc:not(main *)){display:none!important;}
html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) :is(.search-input,.search-input-wrap,.search-input-container,.search-center,.search-fixed-header,.search-sticky-header){display:none!important;}
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) :is(#app,#i_cecream,.bili-history,.history-wrap,.watch-later-list,.palette-button-wrap){display:none!important;}`;
}
