import { describe, expect, it } from 'vitest';
import { isPageEnabled, resolveBiliPage } from '../src/adapters/registry';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';

describe('resolveBiliPage', () => {
  it('resolves homepage routes on www.bilibili.com', () => {
    expect(resolveBiliPage('https://www.bilibili.com/')).toBe('home');
    expect(resolveBiliPage('https://www.bilibili.com')).toBe('home');
    expect(resolveBiliPage('https://www.bilibili.com/index.html?spm_id_from=333.1007')).toBe('home');
  });

  it('resolves media library routes without colliding with watchlater video player', () => {
    expect(resolveBiliPage('https://www.bilibili.com/history')).toBe('library');
    expect(resolveBiliPage('https://www.bilibili.com/history?tab=favorites')).toBe('library');
    expect(resolveBiliPage('https://www.bilibili.com/account/history')).toBe('library');
    expect(resolveBiliPage('https://www.bilibili.com/account/history?tab=video')).toBe('library');
    expect(resolveBiliPage('https://www.bilibili.com/watchlater/#/list')).toBe('library');
    expect(resolveBiliPage('https://www.bilibili.com/watchlater/')).toBe('library');
  });

  it('resolves video player routes including /list/watchlater', () => {
    expect(resolveBiliPage('https://www.bilibili.com/video/BV1xx411c7mD/')).toBe('video');
    expect(resolveBiliPage('https://www.bilibili.com/list/watchlater?bvid=BV1xx411c7mD')).toBe('video');
    expect(resolveBiliPage('https://www.bilibili.com/list/ml123456')).toBe('video');
  });

  it('resolves space routes including public favlists under space.bilibili.com', () => {
    expect(resolveBiliPage('https://space.bilibili.com/12345')).toBe('space');
    expect(resolveBiliPage('https://space.bilibili.com/12345/video')).toBe('space');
    expect(resolveBiliPage('https://space.bilibili.com/12345/favlist?fid=99')).toBe('space');
  });

  it('resolves moments and search subdomains', () => {
    expect(resolveBiliPage('https://t.bilibili.com/')).toBe('moments');
    expect(resolveBiliPage('https://t.bilibili.com/123456789')).toBe('moments');
    expect(resolveBiliPage('https://search.bilibili.com/all?keyword=vue')).toBe('search');
  });

  it('returns null for unlisted Bilibili routes and non-Bilibili URLs (strict allowlist)', () => {
    expect(resolveBiliPage('https://www.bilibili.com/bangumi/play/ep123456')).toBeNull();
    expect(resolveBiliPage('https://member.bilibili.com/platform/home')).toBeNull();
    expect(resolveBiliPage('https://message.bilibili.com/#/reply')).toBeNull();
    expect(resolveBiliPage('https://live.bilibili.com/100')).toBeNull();
    expect(resolveBiliPage('https://www.bilibili.com/read/cv12345')).toBeNull();
    expect(resolveBiliPage('https://www.bilibili.com/opus/987654')).toBeNull();
    expect(resolveBiliPage('https://example.com/')).toBeNull();
    expect(resolveBiliPage('not-a-valid-url')).toBeNull();
  });
});

describe('isPageEnabled', () => {
  it('activates only when global enabled and per-page toggle are both true', () => {
    expect(isPageEnabled('https://space.bilibili.com/123', DEFAULT_SETTINGS)).toEqual({
      pageId: 'space',
      active: true,
    });

    expect(
      isPageEnabled('https://space.bilibili.com/123', {
        ...DEFAULT_SETTINGS,
        enabled: false,
      }),
    ).toEqual({
      pageId: 'space',
      active: false,
    });

    expect(
      isPageEnabled('https://space.bilibili.com/123', {
        ...DEFAULT_SETTINGS,
        pageToggles: { ...DEFAULT_SETTINGS.pageToggles, space: false },
      }),
    ).toEqual({
      pageId: 'space',
      active: false,
    });

    expect(isPageEnabled('https://www.bilibili.com/bangumi/play/ep1', DEFAULT_SETTINGS)).toEqual({
      pageId: null,
      active: false,
    });
  });
});
