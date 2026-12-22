import { afterEach, describe, expect, it } from 'vitest';
import {
  buildSearchStyleCss,
  extractSearchKeywordFromUrl,
  SEARCH_STYLE_ELEMENT_ID,
  tagSearchDomStructure,
  untagSearchDomStructure,
} from '../src/adapters/search/search-adapter';

afterEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-search-native');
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
  });
});
