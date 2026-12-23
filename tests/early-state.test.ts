import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOMENTS_STYLE_ELEMENT_ID } from '../src/adapters/moments/moments-adapter';
import { SEARCH_STYLE_ELEMENT_ID } from '../src/adapters/search/search-adapter';
import { SPACE_STYLE_ELEMENT_ID } from '../src/adapters/space/space-adapter';
import { VIDEO_STYLE_ELEMENT_ID } from '../src/adapters/video/video-adapter';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/stores/settings-schema';
import {
  EARLY_PAGE_MASK_STYLE_ID,
  isPromotedEarlyStyleNode,
  promoteEarlyStylesToHead,
  syncEarlyPageStyles,
} from '../src/theme/early-page-styles';
import {
  applyEarlyStateToDocument,
  clearDocumentTheme,
  decodeEarlyCookiePayload,
  EARLY_STATE_COOKIE_NAME,
  EARLY_STATE_STORAGE_KEY,
  EARLY_STATE_TS_STORAGE_KEY,
  EARLY_STYLE_ELEMENT_ID,
  encodeEarlyCookiePayload,
  readBestEarlySettings,
  readEarlyCookieFromDocument,
  serializeEarlyState,
  writeEarlyStatePersistence,
} from '../src/theme/early-state';

afterEach(() => {
  clearDocumentTheme(document);
  document.documentElement.removeAttribute('data-bui-home-native');
  document.documentElement.removeAttribute('data-bui-library-native');
  document.documentElement.removeAttribute('data-bui-moments-native');
  document.documentElement.removeAttribute('data-bui-space-native');
  document.documentElement.removeAttribute('data-bui-video-native');
  document.documentElement.removeAttribute('data-bui-search-native');
  window.localStorage.removeItem(EARLY_STATE_STORAGE_KEY);
  window.localStorage.removeItem(EARLY_STATE_TS_STORAGE_KEY);
  document.cookie = `${EARLY_STATE_COOKIE_NAME}=; path=/; max-age=0`;
});

describe('applyEarlyStateToDocument', () => {
  it('injects zero-FOUC style and active attributes on allowlisted enabled pages', () => {
    document.documentElement.removeAttribute('data-bui-active');
    document.getElementById(EARLY_STYLE_ELEMENT_ID)?.remove();

    const snapshot = serializeEarlyState(DEFAULT_SETTINGS);
    const active = applyEarlyStateToDocument(document, 'https://www.bilibili.com/', snapshot);

    expect(active).toBe(true);
    expect(document.documentElement.dataset.buiActive).toBe('true');
    expect(document.documentElement.dataset.buiPage).toBe('home');
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).not.toBeNull();
  });

  it('performs 100% full native rollback when page toggle is disabled or URL is unlisted', () => {
    const disabledSpace = serializeEarlyState({
      ...DEFAULT_SETTINGS,
      pageToggles: { ...DEFAULT_SETTINGS.pageToggles, space: false },
    });

    const spaceActive = applyEarlyStateToDocument(
      document,
      'https://space.bilibili.com/12345',
      disabledSpace,
    );
    expect(spaceActive).toBe(false);
    expect(document.documentElement.dataset.buiActive).toBeUndefined();
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).toBeNull();

    const bangumiActive = applyEarlyStateToDocument(
      document,
      'https://www.bilibili.com/bangumi/play/ep123',
      serializeEarlyState(DEFAULT_SETTINGS),
    );
    expect(bangumiActive).toBe(false);
    expect(document.documentElement.dataset.buiActive).toBeUndefined();
  });

  it('falls back safely without throwing on corrupt JSON snapshot', () => {
    const active = applyEarlyStateToDocument(
      document,
      'https://www.bilibili.com/',
      '{corrupt-json',
    );
    expect(active).toBe(true);
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).not.toBeNull();
  });

  it('ignores tampered Main-World localStorage hostCss and deterministically regenerates CSS from validated theme config', () => {
    const poisoned = JSON.stringify({
      enabled: true,
      mode: 'dark',
      theme: {
        mode: 'dark',
        colorSource: 'custom',
        presetId: 'sakura',
        customAccentHex: '#10B981',
        ambientFollowAccent: true,
        glassBlurLevel: 'off',
      },
      pageToggles: DEFAULT_SETTINGS.pageToggles,
      hostCss: 'body { background: url("https://evil.example/exfil") !important; }',
    });

    const active = applyEarlyStateToDocument(document, 'https://www.bilibili.com/', poisoned, true);
    expect(active).toBe(true);
    const css = document.getElementById(EARLY_STYLE_ELEMENT_ID)?.textContent ?? '';
    expect(css).not.toContain('evil.example');
    expect(css).toContain('--bui-glass-filter: none');
    expect(css).toContain('--bui-container-max: 2560px');
  });
});

describe('early cookie bridge & cross-subdomain freshness', () => {
  it('encodes and decodes cookie payloads faithfully and rejects tampered strings', () => {
    const custom = mergeSettings({
      enabled: true,
      theme: {
        mode: 'dark',
        colorSource: 'custom',
        presetId: 'aurora',
        customAccentHex: '#10b981',
        ambientFollowAccent: false,
        glassBlurLevel: 'lite',
      },
      pageToggles: {
        home: true,
        space: false,
        video: true,
        moments: false,
        search: true,
        library: false,
      },
    });

    const ts = 1760000000123;
    const encoded = encodeEarlyCookiePayload(custom, ts);
    expect(encoded.length).toBeLessThan(80);
    expect(encoded).toMatch(
      /^v1\.[0-9a-z]{1,12}\.1\.d\.c\.aurora\.10B981\.0\.l\.101010$/,
    );

    const decoded = decodeEarlyCookiePayload(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.tsMs).toBe(ts);
    expect(decoded?.settings.enabled).toBe(true);
    expect(decoded?.settings.theme.mode).toBe('dark');
    expect(decoded?.settings.theme.colorSource).toBe('custom');
    expect(decoded?.settings.theme.presetId).toBe('aurora');
    expect(decoded?.settings.theme.customAccentHex).toBe('#10B981');
    expect(decoded?.settings.theme.ambientFollowAccent).toBe(false);
    expect(decoded?.settings.theme.glassBlurLevel).toBe('lite');
    expect(decoded?.settings.pageToggles).toEqual(custom.pageToggles);

    // Tamper rejection
    expect(decodeEarlyCookiePayload('')).toBeNull();
    expect(decodeEarlyCookiePayload('v2.abc.1.d.c.aurora.10B981.0.l.101010')).toBeNull();
    expect(decodeEarlyCookiePayload('v1.abc.1.x.c.aurora.10B981.0.l.101010')).toBeNull();
    expect(decodeEarlyCookiePayload('v1.abc.1.d.c.aurora.ZZZZZZ.0.l.101010')).toBeNull();
    expect(decodeEarlyCookiePayload('v1.abc.1.d.c.aurora.10B981.0.l.10101')).toBeNull();
    expect(decodeEarlyCookiePayload('v1.abc.1.d.c.aurora.10B981.0.l.101010;evil=1')).toBeNull();
  });

  it('prefers the fresher validated source between cookie and localStorage', () => {
    expect(readBestEarlySettings(document, window, false)).toBeNull();

    const olderSettings = mergeSettings({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, mode: 'light', presetId: 'sakura' },
    });
    const newerSettings = mergeSettings({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, mode: 'dark', presetId: 'violet' },
    });

    // Older localStorage, newer cookie -> cookie wins
    window.localStorage.setItem(EARLY_STATE_STORAGE_KEY, serializeEarlyState(olderSettings, false));
    window.localStorage.setItem(EARLY_STATE_TS_STORAGE_KEY, '1000');
    document.cookie = `${EARLY_STATE_COOKIE_NAME}=${encodeEarlyCookiePayload(newerSettings, 2000)}; path=/`;

    const fromCookie = readBestEarlySettings(document, window, false);
    expect(fromCookie?.settings.theme.mode).toBe('dark');
    expect(fromCookie?.settings.theme.presetId).toBe('violet');

    // Newer localStorage, older cookie -> localStorage wins
    window.localStorage.setItem(EARLY_STATE_STORAGE_KEY, serializeEarlyState(olderSettings, false));
    window.localStorage.setItem(EARLY_STATE_TS_STORAGE_KEY, '5000');
    const fromLocal = readBestEarlySettings(document, window, false);
    expect(fromLocal?.settings.theme.mode).toBe('light');
    expect(fromLocal?.settings.theme.presetId).toBe('sakura');

    // writeEarlyStatePersistence updates both localStorage and cookie
    const persisted = serializeEarlyState(newerSettings, true);
    writeEarlyStatePersistence(document, window, newerSettings, persisted, 9000);
    expect(window.localStorage.getItem(EARLY_STATE_STORAGE_KEY)).toBe(persisted);
    expect(window.localStorage.getItem(EARLY_STATE_TS_STORAGE_KEY)).toBe('9000');
    const cookieRead = readEarlyCookieFromDocument(document);
    expect(cookieRead?.tsMs).toBe(9000);
    expect(cookieRead?.settings.theme.presetId).toBe('violet');
  });
});

describe('syncEarlyPageStyles & promoteEarlyStylesToHead', () => {
  it('injects page-scoped styles, switches cleanly between pages, promotes to head, and rolls back 100%', () => {
    syncEarlyPageStyles(document, 'home', true);
    expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)).not.toBeNull();
    expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)?.textContent).toContain(
      'display: none !important',
    );

    // Native bypass removes mask
    document.documentElement.dataset.buiHomeNative = 'true';
    syncEarlyPageStyles(document, 'home', true);
    expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)).toBeNull();
    document.documentElement.removeAttribute('data-bui-home-native');

    // Switching pages removes previous page styles
    syncEarlyPageStyles(document, 'home', true);
    syncEarlyPageStyles(document, 'moments', true);
    expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)).toBeNull();
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).not.toBeNull();

    syncEarlyPageStyles(document, 'space', true);
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).not.toBeNull();

    syncEarlyPageStyles(document, 'video', true);
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).not.toBeNull();

    syncEarlyPageStyles(document, 'search', true);
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).not.toBeNull();

    // Promote style placed on documentElement directly into document.head
    const styleEl = document.getElementById(SEARCH_STYLE_ELEMENT_ID)!;
    document.documentElement.appendChild(styleEl);
    expect(styleEl.parentElement).toBe(document.documentElement);
    promoteEarlyStylesToHead(document);
    expect(styleEl.parentElement).toBe(document.head);

    // clearDocumentTheme performs 100% rollback including all early page styles & moments-ready attr
    applyEarlyStateToDocument(
      document,
      'https://search.bilibili.com/all?keyword=test',
      serializeEarlyState(DEFAULT_SETTINGS),
    );
    document.documentElement.dataset.buiMomentsReady = 'true';
    clearDocumentTheme(document);
    expect(document.documentElement.hasAttribute('data-bui-moments-ready')).toBe(false);
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(EARLY_PAGE_MASK_STYLE_ID)).toBeNull();
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).toBeNull();
  });

  it('keeps promoted early styles after later <link rel="stylesheet"> and <style> tags with 0 redundant DOM moves and clears moments-ready on page switch', () => {
    applyEarlyStateToDocument(
      document,
      'https://t.bilibili.com/',
      serializeEarlyState(DEFAULT_SETTINGS),
    );
    syncEarlyPageStyles(document, 'moments', true);
    document.documentElement.dataset.buiMomentsReady = 'true';

    const earlyTokens = document.getElementById(EARLY_STYLE_ELEMENT_ID) as HTMLStyleElement;
    const momentsStyles = document.getElementById(MOMENTS_STYLE_ELEMENT_ID) as HTMLStyleElement;
    expect(isPromotedEarlyStyleNode(earlyTokens)).toBe(true);
    expect(isPromotedEarlyStyleNode(momentsStyles)).toBe(true);

    // Late Bilibili <link rel="stylesheet"> and non-BiliLume <style> appended after our early styles
    const lateLink = document.createElement('link');
    lateLink.rel = 'stylesheet';
    const lateNativeStyle = document.createElement('style');
    lateNativeStyle.textContent = '.bili-dyn-home { background: #fff; }';
    expect(isPromotedEarlyStyleNode(lateLink)).toBe(false);
    expect(isPromotedEarlyStyleNode(lateNativeStyle)).toBe(false);

    document.head.appendChild(lateLink);
    document.head.appendChild(lateNativeStyle);

    promoteEarlyStylesToHead(document);
    const children = Array.from(document.head.children);
    expect(children.indexOf(earlyTokens)).toBeGreaterThan(children.indexOf(lateNativeStyle));
    expect(children.indexOf(momentsStyles)).toBeGreaterThan(children.indexOf(earlyTokens));

    // Repeated call when already at the end of head must perform 0 DOM mutations
    const appendSpy = vi.spyOn(document.head, 'appendChild');
    promoteEarlyStylesToHead(document);
    expect(appendSpy).not.toHaveBeenCalled();

    // Non-style/non-link sibling (e.g. <meta>) after promoted styles also requires 0 moves
    const meta = document.createElement('meta');
    document.head.appendChild(meta);
    appendSpy.mockClear();
    promoteEarlyStylesToHead(document);
    expect(appendSpy).not.toHaveBeenCalled();
    appendSpy.mockRestore();

    // Switching away from moments or deactivating clears data-bui-moments-ready
    syncEarlyPageStyles(document, 'home', true);
    expect(document.documentElement.hasAttribute('data-bui-moments-ready')).toBe(false);
    document.documentElement.dataset.buiMomentsReady = 'true';
    syncEarlyPageStyles(document, 'moments', false);
    expect(document.documentElement.hasAttribute('data-bui-moments-ready')).toBe(false);
  });
});
