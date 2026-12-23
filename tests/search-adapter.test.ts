import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SearchOverlay from '../entrypoints/search.content/SearchOverlay';
import {
  buildSearchStyleCss,
  clearSearchDomTags,
  extractSearchKeywordFromUrl,
  SEARCH_STYLE_ELEMENT_ID,
  tagSearchDomStructure,
  untagSearchDomStructure,
} from '../src/adapters/search/search-adapter';

afterEach(() => {
  cleanup();
  untagSearchDomStructure(document);
  document.documentElement.removeAttribute('data-bui-search-native');
  document.documentElement.removeAttribute('data-bui-native-peek');
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('extractSearchKeywordFromUrl', () => {
  it('decodes search keyword from search.bilibili.com URLs and returns null for other hosts', () => {
    expect(
      extractSearchKeywordFromUrl(
        'https://search.bilibili.com/all?keyword=Vue3%20%E6%95%99%E7%A8%8B&from_source=webtop_search',
      ),
    ).toBe('Vue3 教程');

    expect(extractSearchKeywordFromUrl('https://search.bilibili.com/video')).toBe('');
    expect(extractSearchKeywordFromUrl('https://www.bilibili.com/')).toBeNull();
    expect(extractSearchKeywordFromUrl('not-a-url')).toBeNull();
  });
});

describe('tagSearchDomStructure & untagSearchDomStructure', () => {
  it('marks .video-list as search grid and tags entire ad grid cell wrappers without touching real videos', () => {
    document.body.innerHTML = `
      <div class="search-page-video">
        <div class="video-list row" id="grid">
          <div class="col_3" id="cell-real">
            <div class="bili-video-card">
              <a href="https://www.bilibili.com/video/BV1xx411c7mD">Normal Video</a>
            </div>
          </div>
          <div class="col_3" id="cell-ad-badge">
            <div class="bili-video-card">
              <span class="bili-video-card__info--ad">广告</span>
              <a href="https://www.bilibili.com/video/BV1ad411c7mD">Promoted Video</a>
            </div>
          </div>
          <div class="col_3" id="cell-cm-link">
            <div class="bili-video-card">
              <a href="https://cm.bilibili.com/promo/123">CM Banner</a>
            </div>
          </div>
          <div class="col_3" id="cell-game-link">
            <div class="bili-video-card">
              <a href="https://game.bilibili.com/xyz">Game Ad</a>
            </div>
          </div>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);

    expect(document.getElementById('grid')?.getAttribute('data-bui-search-grid')).toBe('true');
    expect(document.getElementById('cell-real')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('cell-ad-badge')?.getAttribute('data-bui-search-ad')).toBe('true');
    expect(document.getElementById('cell-cm-link')?.getAttribute('data-bui-search-ad')).toBe('true');
    expect(document.getElementById('cell-game-link')?.getAttribute('data-bui-search-ad')).toBe('true');

    const styleEl = document.createElement('style');
    styleEl.id = SEARCH_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
    document.documentElement.dataset.buiSearchNative = 'true';

    untagSearchDomStructure(document);

    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.hasAttribute('data-bui-search-native')).toBe(false);
    expect(document.querySelector('[data-bui-search-grid]')).toBeNull();
    expect(document.querySelector('[data-bui-search-ad]')).toBeNull();
  });

  it('tags outer header/search-input wrappers and empty pre-tabs spacers without hiding tabs or results', () => {
    document.body.innerHTML = `
      <div id="i_cecream">
        <div id="bili-header-container" style="height: 64px; background: #fff;">
          <div class="bili-header">Native Header</div>
        </div>
        <div class="search-layout">
          <div id="empty-spacer" style="height: 64px; background: #fff;"></div>
          <div class="search-header" id="search-header">
            <div class="search-top-wrapper" id="search-input-outer">
              <div class="search-input-container">
                <div class="search-input-wrap"><input /></div>
              </div>
            </div>
            <div class="i_wrapper" id="tabs-wrap">
              <div class="vui_tabs">综合 视频</div>
            </div>
          </div>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);

    expect(
      document.getElementById('bili-header-container')?.getAttribute('data-bui-search-hidden-header'),
    ).toBe('true');
    expect(
      document.getElementById('empty-spacer')?.getAttribute('data-bui-search-hidden-header'),
    ).toBe('true');
    expect(
      document.getElementById('search-input-outer')?.getAttribute('data-bui-search-hidden-header'),
    ).toBe('true');
    expect(
      document.getElementById('search-header')?.getAttribute('data-bui-search-hidden-header'),
    ).toBeNull();
    expect(
      document.getElementById('tabs-wrap')?.getAttribute('data-bui-search-hidden-header'),
    ).toBeNull();

    untagSearchDomStructure(document);
    expect(document.querySelector('[data-bui-search-hidden-header]')).toBeNull();
  });

  it('never hides .search-header during early hydration before tabs mount and clears stale ad tags on recycled Vue cells', () => {
    document.body.innerHTML = `
      <div id="i_cecream">
        <div class="search-layout">
          <div class="search-header" id="early-header">
            <div class="search-input-container"><input /></div>
          </div>
          <div class="video-list">
            <div class="col_3" id="recycled-cell">
              <div class="bili-video-card"><a href="https://cm.bilibili.com/ad/1">Ad</a></div>
            </div>
          </div>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);
    expect(
      document.getElementById('early-header')?.getAttribute('data-bui-search-hidden-header'),
    ).toBeNull();
    expect(document.getElementById('recycled-cell')?.getAttribute('data-bui-search-ad')).toBe(
      'true',
    );

    // Simulate Vue pagination recycling #recycled-cell into an organic video card
    const cell = document.getElementById('recycled-cell')!;
    cell.innerHTML =
      '<div class="bili-video-card"><a href="https://www.bilibili.com/video/BV1ORG111">Organic</a></div>';
    tagSearchDomStructure(document);
    expect(cell.getAttribute('data-bui-search-ad')).toBeNull();
  });

  it('recovers empty pre-hydration container when zero-result .search-nodata mounts later', () => {
    document.body.innerHTML = `
      <div id="i_cecream">
        <div class="search-layout">
          <div id="hydration-slot"></div>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);
    expect(document.getElementById('hydration-slot')?.dataset.buiSearchHiddenHeader).toBe('true');

    document.getElementById('hydration-slot')!.innerHTML =
      '<div class="search-nodata">没有找到相关内容</div>';
    tagSearchDomStructure(document);
    expect(
      document.getElementById('hydration-slot')?.hasAttribute('data-bui-search-hidden-header'),
    ).toBe(false);
  });

  it('hides standalone ad banners in .search-all-list without hiding direct-child result grids or cards', () => {
    document.body.innerHTML = `
      <div class="search-all-list">
        <div class="promo-banner" id="standalone-ad">
          <a href="https://cm.bilibili.com/banner/99">Ad Banner</a>
        </div>
        <div class="video-list" id="direct-video-list">
          <div class="col_3" id="inner-ad-cell">
            <div class="bili-video-card"><a href="https://cm.bilibili.com/ad/2">Ad Card</a></div>
          </div>
          <div class="col_3" id="inner-real-cell">
            <div class="bili-video-card"><a href="https://www.bilibili.com/video/BV1REAL001">Real</a></div>
          </div>
        </div>
        <div class="media-card" id="direct-media-card">
          <a href="https://game.bilibili.com/promo">Official Game Link</a>
        </div>
        <div class="b-user-info-card" id="direct-user-card">
          <a href="https://game.bilibili.com/user-game">UP Game Link</a>
        </div>
        <div class="bili-live-card" id="direct-live-card">
          <a href="https://cm.bilibili.com/live-promo">Live Promo</a>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);

    expect(document.getElementById('standalone-ad')?.getAttribute('data-bui-search-ad')).toBe(
      'true',
    );
    expect(document.getElementById('direct-video-list')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('direct-video-list')?.getAttribute('data-bui-search-grid')).toBe(
      'true',
    );
    expect(document.getElementById('inner-ad-cell')?.getAttribute('data-bui-search-ad')).toBe(
      'true',
    );
    expect(document.getElementById('inner-real-cell')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('direct-media-card')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('direct-user-card')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('direct-live-card')?.getAttribute('data-bui-search-ad')).toBeNull();
  });

  it('keeps cards with both commercial and real video links unless an explicit ad marker is present', () => {
    document.body.innerHTML = `
      <div class="video-list">
        <div class="col_3" id="mixed-organic">
          <div class="bili-video-card">
            <a href="https://www.bilibili.com/video/BV1MIX0001">Game Review</a>
            <a href="https://game.bilibili.com/detail/123">Game Tag</a>
          </div>
        </div>
        <div class="col_3" id="mixed-explicit-ad">
          <div class="bili-video-card">
            <span class="bili-video-card__info--ad">广告</span>
            <a href="https://www.bilibili.com/video/BV1MIX0002">Sponsored</a>
            <a href="https://game.bilibili.com/detail/456">Sponsor Link</a>
          </div>
        </div>
      </div>
    `;

    tagSearchDomStructure(document);

    expect(document.getElementById('mixed-organic')?.getAttribute('data-bui-search-ad')).toBeNull();
    expect(document.getElementById('mixed-explicit-ad')?.getAttribute('data-bui-search-ad')).toBe(
      'true',
    );
  });

  it('clearSearchDomTags preserves native-peek flags and style element, and untagSearchDomStructure checks ownedPeek', () => {
    document.body.innerHTML = `
      <div id="i_cecream">
        <div id="hdr-wrap"><div class="bili-header">Header</div></div>
        <div class="video-list" id="grid">
          <div class="col_3" id="ad-cell">
            <div class="bili-video-card"><a href="https://cm.bilibili.com/1">Ad</a></div>
          </div>
        </div>
      </div>
    `;

    const style = document.createElement('style');
    style.id = SEARCH_STYLE_ELEMENT_ID;
    document.head.appendChild(style);
    document.documentElement.dataset.buiSearchNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';

    tagSearchDomStructure(document);
    clearSearchDomTags(document);

    expect(document.querySelector('[data-bui-search-grid]')).toBeNull();
    expect(document.querySelector('[data-bui-search-ad]')).toBeNull();
    expect(document.querySelector('[data-bui-search-hidden-header]')).toBeNull();
    expect(document.documentElement.dataset.buiSearchNative).toBe('true');
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).not.toBeNull();

    // Owned by Search -> untag removes both data-bui-search-native and data-bui-native-peek
    untagSearchDomStructure(document);
    expect(document.documentElement.hasAttribute('data-bui-search-native')).toBe(false);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).toBeNull();

    // Owned by another adapter -> untag preserves data-bui-native-peek
    document.documentElement.dataset.buiNativePeek = 'true';
    untagSearchDomStructure(document);
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
  });
});

describe('SearchOverlay Native Peek', () => {
  it('synchronously toggles Native Peek, removes/restores style and tags, and notifies onActiveChange', () => {
    document.body.innerHTML = `
      <div class="search-page-video">
        <div class="video-list" id="search-grid">
          <div class="col_3" id="search-ad">
            <div class="bili-video-card"><a href="https://cm.bilibili.com/promo">Ad</a></div>
          </div>
          <div class="col_3" id="search-real">
            <div class="bili-video-card"><a href="https://www.bilibili.com/video/BV1SRCH01">Real</a></div>
          </div>
        </div>
      </div>
    `;

    const onActiveChange = vi.fn();
    const updateShadowTokens = vi.fn();
    const { getByRole } = render(
      React.createElement(SearchOverlay, {
        currentUrl: 'https://search.bilibili.com/all?keyword=test',
        systemPrefersDark: false,
        updateShadowTokens,
        onActiveChange,
      }),
    );

    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.getElementById('search-grid')?.getAttribute('data-bui-search-grid')).toBe(
      'true',
    );
    expect(document.getElementById('search-ad')?.getAttribute('data-bui-search-ad')).toBe('true');

    onActiveChange.mockClear();
    const btn = getByRole('button');
    fireEvent.click(btn);

    expect(onActiveChange).toHaveBeenCalledWith(true, true, expect.any(Boolean));
    expect(document.documentElement.dataset.buiSearchNative).toBe('true');
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.querySelector('[data-bui-search-grid]')).toBeNull();
    expect(document.querySelector('[data-bui-search-ad]')).toBeNull();

    onActiveChange.mockClear();
    fireEvent.click(btn);

    expect(onActiveChange).toHaveBeenCalledWith(true, false, expect.any(Boolean));
    expect(document.documentElement.hasAttribute('data-bui-search-native')).toBe(false);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
    expect(document.getElementById(SEARCH_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.getElementById('search-grid')?.getAttribute('data-bui-search-grid')).toBe(
      'true',
    );
    expect(document.getElementById('search-ad')?.getAttribute('data-bui-search-ad')).toBe('true');
  });
});

describe('buildSearchStyleCss', () => {
  it('emits scoped frosted filter capsules, 4/5-col grid, ad cell hiding, and dark-mode keyword accent', () => {
    const css = buildSearchStyleCss();
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"])',
    );
    expect(css).toContain('.search-input');
    expect(css).toContain('.search-fixed-header');
    expect(css).not.toContain('.search-header {\n  display: none !important;');
    expect(css).toContain('.vui_tabs');
    expect(css).toContain('.search-conditions');
    expect(css).toContain('repeat(4, minmax(0, 1fr))');
    expect(css).toContain('repeat(5, minmax(0, 1fr))');
    expect(css).toContain('repeat(6, minmax(0, 1fr))');
    expect(css).toContain('@media (min-width: 1600px)');
    expect(css).toContain('@media (min-width: 2160px)');
    expect(css).toContain('[data-bui-search-grid="true"] > *');
    expect(css).toContain('[data-bui-search-ad="true"]');
    expect(css).toContain('[data-bui-search-hidden-header="true"]');
    expect(css).toContain(':not(.vui_tabs):not(.search-conditions):not(.conditions-order):not(.more-conditions)');
    expect(css).toContain('.search-layout .search-conditions');
    expect(css).toContain('max-width: var(--bui-container-max, 2560px) !important');
    expect(css).toContain('var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))');
    expect(css).not.toContain('1480px');
    expect(css).not.toContain('1740px');
    expect(css).toContain('padding: 10px 20px !important');
    expect(css).toContain('.bili-video-card__skeleton.hide');
    expect(css).toContain('#i_cecream .bili-video-card');
    expect(css).toContain('.bili-video-card__wrap');
    expect(css).toContain('padding: 8px !important');
    expect(css).toContain('padding: 9px 4px 4px !important');
    expect(css).toContain('.bili-video-card__info');
    expect(css).toContain('em.keyword');
    expect(css).toContain('color: var(--bui-accent) !important');
    expect(css).toContain('#i_cecream :is(.media-card, .b-user-info-card) .bili-video-card');
    expect(css).toContain('.__scale-wrap:not(.bili-video-card__image):not(.bili-video-card__image *)');
    expect(css).toContain('.bili-video-card__cover:not(.bili-video-card__image *):not(.bili-video-card__image--wrap *)');
    expect(css).not.toContain(
      'html[data-bui-active="true"][data-bui-page="search"]:not([data-bui-search-native="true"]) .bili-video-card__cover,\n',
    );
  });
});
