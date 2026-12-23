import { afterEach, describe, expect, it } from 'vitest';
import { buildMomentsStyleCss } from '../src/adapters/moments/moments-adapter';
import type { PageId } from '../src/adapters/registry';
import { buildSearchStyleCss } from '../src/adapters/search/search-adapter';
import { buildSpaceStyleCss } from '../src/adapters/space/space-adapter';
import { buildVideoStyleCss } from '../src/adapters/video/video-adapter';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';
import {
  EARLY_PAGE_MASK_STYLE_ID,
  syncEarlyPageStyles,
} from '../src/theme/early-page-styles';
import {
  applyEarlyStateToDocument,
  clearDocumentTheme,
  EARLY_STYLE_ELEMENT_ID,
  encodeEarlyCookiePayload,
  serializeEarlyState,
} from '../src/theme/early-state';
import { deriveThemePalette } from '../src/theme/tokens';

afterEach(() => {
  clearDocumentTheme(document);
});

describe('6-Page Kill Switch & Strict Allowlist Audit', () => {
  const sampleUrls: Record<PageId, string> = {
    home: 'https://www.bilibili.com/',
    space: 'https://space.bilibili.com/12345',
    video: 'https://www.bilibili.com/video/BV1xx411c7mD/',
    moments: 'https://t.bilibili.com/',
    search: 'https://search.bilibili.com/all?keyword=test',
    library: 'https://www.bilibili.com/account/history',
  };

  it('activates cleanly on all 6 allowlisted pages and rolls back 100% when per-page Kill Switch is disabled', () => {
    for (const [pageId, url] of Object.entries(sampleUrls) as Array<[PageId, string]>) {
      const enabledSnapshot = serializeEarlyState(DEFAULT_SETTINGS, false);
      const active = applyEarlyStateToDocument(document, url, enabledSnapshot, false);
      syncEarlyPageStyles(document, pageId, active);
      expect(active).toBe(true);
      expect(document.documentElement.dataset.buiActive).toBe('true');
      expect(document.documentElement.dataset.buiPage).toBe(pageId);
      expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).not.toBeNull();

      // Disable only this page -> must 100% roll back
      const disabledSettings = {
        ...DEFAULT_SETTINGS,
        pageToggles: { ...DEFAULT_SETTINGS.pageToggles, [pageId]: false },
      };
      const disabledSnapshot = serializeEarlyState(disabledSettings, false);
      const afterDisable = applyEarlyStateToDocument(document, url, disabledSnapshot, false);
      expect(afterDisable).toBe(false);
      expect(document.documentElement.hasAttribute('data-bui-active')).toBe(false);
      expect(document.documentElement.hasAttribute('data-bui-page')).toBe(false);
      expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).toBeNull();
      expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)).toBeNull();
      expect(document.getElementById('bui-moments-styles')).toBeNull();
      expect(document.getElementById('bui-space-styles')).toBeNull();
      expect(document.getElementById('bui-video-styles')).toBeNull();
      expect(document.getElementById('bui-search-styles')).toBeNull();
    }
  });

  it('leaves unlisted Bilibili routes 100% untouched even when extension is enabled', () => {
    const snapshot = serializeEarlyState(DEFAULT_SETTINGS, true);
    const unlisted = [
      'https://www.bilibili.com/bangumi/play/ep12345',
      'https://member.bilibili.com/platform/home',
      'https://message.bilibili.com/#/reply',
      'https://live.bilibili.com/100',
      'https://www.bilibili.com/read/cv12345',
      'https://www.bilibili.com/opus/987654',
    ];
    for (const url of unlisted) {
      expect(applyEarlyStateToDocument(document, url, snapshot, true)).toBe(false);
      expect(document.documentElement.hasAttribute('data-bui-active')).toBe(false);
      expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).toBeNull();
    }
  });
});

describe('120Hz Performance Budget Audit', () => {
  it('enables content-visibility: auto on safe lists and omits it on native cards with overflow dropdown menus', () => {
    expect(buildVideoStyleCss()).toContain('content-visibility: auto');
    expect(buildSearchStyleCss()).toContain('content-visibility: auto');
    // Space & Moments native cards host overflow dropdown menus (⋮ / ...) that paint containment would clip
    expect(buildSpaceStyleCss()).not.toContain('content-visibility: auto');
    expect(buildMomentsStyleCss()).not.toContain('content-visibility: auto');
  });

  it('drops backdrop-filter to none with opaque fallback when glassBlurLevel is off', () => {
    const lightOff = deriveThemePalette('#FB7299', 'light', {
      ambientFollowAccent: true,
      glassBlurLevel: 'off',
    });
    const darkOff = deriveThemePalette('#FB7299', 'dark', {
      ambientFollowAccent: true,
      glassBlurLevel: 'off',
    });

    expect(lightOff.vars['--bui-glass-blur']).toBe('0px');
    expect(darkOff.vars['--bui-glass-blur']).toBe('0px');
    expect(lightOff.vars['--bui-glass-filter']).toBe('none');
    expect(darkOff.vars['--bui-glass-filter']).toBe('none');
    expect(lightOff.vars['--bui-glass-bg']).toContain('0.94');
    expect(darkOff.vars['--bui-glass-bg']).toContain('0.95');
  });

  it('keeps early-state snapshot compact (< 6KB) even under worst-case settings and guards color-scheme against native peek', () => {
    const snapshot = serializeEarlyState(DEFAULT_SETTINGS, true);
    expect(snapshot.length).toBeLessThan(6000);
    const parsed = JSON.parse(snapshot) as { hostCss: string };
    expect(parsed.hostCss).toContain(':not([data-bui-native-peek="true"])');
    expect(parsed.hostCss).toContain(
      'html[data-bui-active="true"][data-bui-theme="dark"]:not([data-bui-native-peek="true"])',
    );
    expect(parsed.hostCss).toContain('color-scheme: dark');
    expect(parsed.hostCss).toContain('[data-bui-wallpaper="true"]');

    const worstCaseSnapshot = serializeEarlyState(
      {
        ...DEFAULT_SETTINGS,
        theme: {
          ...DEFAULT_SETTINGS.theme,
          mode: 'system',
          colorSource: 'custom',
          customAccentHex: '#FFFFFF',
          savedCustomColors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'],
          ambientFollowAccent: false,
          wallpaper: {
            enabled: true,
            source: 'url',
            url: 'https://example.com/' + 'a'.repeat(500) + '.jpg',
            blurPx: 20,
            dimOpacity: 0.5,
          },
        },
        pageToggles: {
          home: false,
          space: false,
          video: false,
          moments: false,
          search: false,
          library: false,
        },
      },
      true,
    );
    expect(worstCaseSnapshot.length).toBeLessThan(6000);
    expect(encodeEarlyCookiePayload(DEFAULT_SETTINGS).length).toBeLessThan(128);
  });
});
