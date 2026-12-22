import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';
import {
  hexToRgb,
  oklchToHex,
  pickReadableForeground,
  rgbToOklch,
  wcagContrastRatio,
} from '../src/theme/oklch';
import { PRESET_THEMES } from '../src/theme/presets';
import { buildHostThemeCss, deriveThemePalette, resolveSeedHex } from '../src/theme/tokens';

describe('PRESET_THEMES', () => {
  it('defines all 6 spec presets with exact hex codes', () => {
    const byId = Object.fromEntries(PRESET_THEMES.map((p) => [p.id, p.hex]));
    expect(byId).toEqual({
      sakura: '#FB7299',
      aurora: '#38BDF8',
      mint: '#10B981',
      violet: '#8B5CF6',
      amber: '#F59E0B',
      mist: '#64748B',
    });
  });
});

describe('OKLCH color conversions', () => {
  it('roundtrips standard sRGB hex colors within +/-1 per channel', () => {
    const samples = ['#FB7299', '#38BDF8', '#10B981', '#8B5CF6', '#FFFFFF', '#000000'];
    for (const hex of samples) {
      const orig = hexToRgb(hex);
      const oklch = rgbToOklch(orig.r, orig.g, orig.b);
      const back = hexToRgb(oklchToHex(oklch.l, oklch.c, oklch.h));
      expect(Math.abs(back.r - orig.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(back.g - orig.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(back.b - orig.b)).toBeLessThanOrEqual(1);
    }
  });

  it('picks readable foreground (#FFFFFF or #111318) with high WCAG contrast', () => {
    expect(pickReadableForeground(hexToRgb('#1E293B'))).toBe('#FFFFFF');
    expect(pickReadableForeground(hexToRgb('#FDE047'))).toBe('#111318');
  });
});

describe('deriveThemePalette & custom theme color safety', () => {
  it('uses crisp white (#FFFFFF) foreground across all 6 presets in both light and dark modes', () => {
    for (const preset of PRESET_THEMES) {
      for (const mode of ['light', 'dark'] as const) {
        const palette = deriveThemePalette(preset.hex, mode, {
          ambientFollowAccent: true,
          glassBlurLevel: 'standard',
        });
        expect(palette.accentFg).toBe('#FFFFFF');
        const contrast = wcagContrastRatio(hexToRgb(palette.accentHex), hexToRgb('#FFFFFF'));
        expect(contrast).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it('clamps extreme pale yellow in light mode and falls back to readable dark foreground >= 4.5:1', () => {
    const palette = deriveThemePalette('#FFFF99', 'light', {
      ambientFollowAccent: true,
      glassBlurLevel: 'standard',
    });
    const accentRgb = hexToRgb(palette.accentHex);
    const oklch = rgbToOklch(accentRgb.r, accentRgb.g, accentRgb.b);
    expect(oklch.l).toBeGreaterThanOrEqual(0.46);
    expect(oklch.l).toBeLessThanOrEqual(0.68);
    expect(palette.accentFg).toBe('#111318');

    const contrast = wcagContrastRatio(accentRgb, hexToRgb(palette.accentFg));
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  });

  it('clamps extreme dark custom color in dark mode so accent stays visible and readable', () => {
    const palette = deriveThemePalette('#08020F', 'dark', {
      ambientFollowAccent: true,
      glassBlurLevel: 'lite',
    });
    const accentRgb = hexToRgb(palette.accentHex);
    const oklch = rgbToOklch(accentRgb.r, accentRgb.g, accentRgb.b);
    expect(oklch.l).toBeGreaterThanOrEqual(0.6);
    expect(oklch.l).toBeLessThanOrEqual(0.74);
    expect(palette.vars['--bui-glass-blur']).toBe('8px');
    expect(palette.accentFg).toBe('#FFFFFF');

    const contrast = wcagContrastRatio(accentRgb, hexToRgb(palette.accentFg));
    expect(contrast).toBeGreaterThanOrEqual(2.5);
  });

  it('switches ambient glow tokens based on ambientFollowAccent and blur levels', () => {
    const linked = deriveThemePalette('#38BDF8', 'dark', {
      ambientFollowAccent: true,
      glassBlurLevel: 'standard',
    });
    const neutral = deriveThemePalette('#38BDF8', 'dark', {
      ambientFollowAccent: false,
      glassBlurLevel: 'off',
    });

    expect(linked.vars['--bui-glass-blur']).toBe('16px');
    expect(neutral.vars['--bui-glass-blur']).toBe('0px');
    expect(linked.vars['--bui-ambient-1']).not.toBe(neutral.vars['--bui-ambient-1']);
    expect(linked.vars['--bui-btn-secondary-bg']).toBeTruthy();
    expect(linked.vars['--bui-btn-secondary-border']).toBeTruthy();
    expect(linked.vars['--bui-container-max']).toBe('2560px');
    expect(linked.vars['--bui-page-gutter']).toBe('clamp(20px, 2.8vw, 56px)');
  });

  it('maintains WCAG AA+ contrast for dark-mode primary, secondary, and tertiary text on frosted and nested surfaces', () => {
    const dark = deriveThemePalette('#FB7299', 'dark', {
      ambientFollowAccent: true,
      glassBlurLevel: 'standard',
    });
    const darkCardSurface = hexToRgb('#141922');
    const nestedQuoteSurface = hexToRgb('#2B313F');

    const text1 = hexToRgb(dark.vars['--bui-text-1']!);
    const text2 = hexToRgb(dark.vars['--bui-text-2']!);
    const text3 = hexToRgb(dark.vars['--bui-text-3']!);

    expect(wcagContrastRatio(text1, darkCardSurface)).toBeGreaterThanOrEqual(12);
    expect(wcagContrastRatio(text2, nestedQuoteSurface)).toBeGreaterThanOrEqual(7.0);
    expect(wcagContrastRatio(text3, nestedQuoteSurface)).toBeGreaterThanOrEqual(4.5);
  });
});

async function readRepoFile(relPath: string): Promise<string> {
  const fsMod = 'node:fs';
  const pathMod = 'node:path';
  const urlMod = 'node:url';
  const fs = (await import(/* @vite-ignore */ fsMod)) as {
    readFileSync(p: string, enc: 'utf8'): string;
  };
  const path = (await import(/* @vite-ignore */ pathMod)) as {
    resolve(...parts: string[]): string;
    dirname(p: string): string;
  };
  const { fileURLToPath } = (await import(/* @vite-ignore */ urlMod)) as {
    fileURLToPath(url: string): string;
  };
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return fs.readFileSync(path.resolve(rootDir, relPath), 'utf8');
}

describe('wide-screen fluid layout consistency across Shadow UI stylesheets', () => {
  it('aligns shell topbar, home, and library stylesheets to shared container tokens and 5/6-col grid ladder', async () => {
    const shellCss = await readRepoFile('entrypoints/shell.content/style.css');
    const homeCss = await readRepoFile('entrypoints/home.content/style.css');
    const libraryCss = await readRepoFile('entrypoints/library.content/style.css');

    for (const css of [shellCss, homeCss, libraryCss]) {
      expect(css).toContain('var(--bui-container-max, 2560px)');
      expect(css).toContain('var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))');
      expect(css).not.toContain('max-width: 1480px');
      expect(css).not.toContain('max-width: 1740px');
    }

    expect(shellCss).toContain('@media (min-width: 1600px)');
    expect(shellCss).toContain('max-width: 560px');
    expect(shellCss).toContain('@media (min-width: 2160px)');
    expect(shellCss).toContain('max-width: 640px');

    for (const gridCss of [homeCss, libraryCss]) {
      expect(gridCss).toContain('@media (min-width: 1600px)');
      expect(gridCss).toContain('repeat(5, minmax(0, 1fr))');
      expect(gridCss).toContain('@media (min-width: 2160px)');
      expect(gridCss).toContain('repeat(6, minmax(0, 1fr))');
    }
  });
});

describe('resolveSeedHex & buildHostThemeCss', () => {
  it('resolves preset vs custom seed hex cleanly', () => {
    expect(resolveSeedHex(DEFAULT_SETTINGS.theme)).toBe('#FB7299');
    expect(
      resolveSeedHex({
        ...DEFAULT_SETTINGS.theme,
        colorSource: 'custom',
        customAccentHex: '#00D4AA',
      }),
    ).toBe('#00D4AA');
  });

  it('emits Bilibili native variable bridges and scopes header hiding to active non-fullscreen state', () => {
    const css = buildHostThemeCss({
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        mode: 'dark',
        colorSource: 'custom',
        customAccentHex: '#8B5CF6',
      },
    });

    expect(css).toContain('--bui-accent:');
    expect(css).toContain('--brand_pink: var(--bui-accent)');
    expect(css).toContain('--Lb5: var(--bui-accent)');
    expect(css).toContain('html[data-bui-active="true"]');
    expect(css).toContain('[data-bui-fullscreen="true"]');
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="home"]:not([data-bui-home-native="true"]) #i_cecream',
    );
    expect(css).toContain('--vui_bg1: var(--bui-glass-bg-elevated)');
    expect(css).toContain('--bg1_float: var(--bui-glass-bg-elevated)');
    expect(css).toContain('--bui-popover-bg:');
    expect(css).toContain('--bui-popover-subtle:');
    expect(css).toContain('--bui-popover-hover:');
    expect(css).toContain('--graph_bg_regular: var(--bui-glass-bg)');
    expect(css).toContain('--text4: var(--bui-text-3)');
    expect(css).toContain('--brand_pink_thin: var(--bui-accent-soft)');
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="space"]:not([data-bui-space-native="true"])',
    );
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"])',
    );
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"])',
    );
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"])',
    );
    expect(css).toContain('#bili-header-container');
    expect(css).toContain('.search-input-container');
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"])',
    );
  });
});
