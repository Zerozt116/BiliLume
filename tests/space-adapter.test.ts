import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SpaceOverlay from '../entrypoints/space.content/SpaceOverlay';
import {
  applySpaceCardInjectedDate,
  buildSpaceStyleCss,
  clearSpaceDomTags,
  createSpaceMasterpieceDateHydrator,
  extractBvidFromUrl,
  extractExistingCardDateText,
  findSpaceMasterpieceCards,
  formatSpaceCardDate,
  lookupSamePageDateByBvid,
  removeSpaceInjectedDates,
  SPACE_INJECTED_DATE_ATTR,
  SPACE_STYLE_ELEMENT_ID,
  tagSpaceDomStructure,
  untagSpaceDomStructure,
} from '../src/adapters/space/space-adapter';

afterEach(() => {
  cleanup();
  untagSpaceDomStructure(document);
  document.documentElement.removeAttribute('data-bui-native-peek');
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

describe('tagSpaceDomStructure', () => {
  it('tags new VUI Space DOM hero, banner, navbar, and video grid without reparenting nodes', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="header-banner top-img"></div>
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-detail">UP Name</div>
        </div>
        <div class="nav-bar">
          <div class="vui_tabs"><span>投稿</span><span>合集</span></div>
        </div>
        <main class="space-main">
          <div class="video-list">
            <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1AAA111222">V1</a></div>
            <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1BBB333444">V2</a></div>
          </div>
        </main>
      </div>
    `;

    const upinfo = document.querySelector('.upinfo')!;
    const originalParent = upinfo.parentElement;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.top-img')?.getAttribute('data-bui-space-banner')).toBe('true');
    expect(upinfo.getAttribute('data-bui-space-hero')).toBe('true');
    expect(upinfo.parentElement).toBe(originalParent);
    expect(document.querySelector('.nav-bar')?.getAttribute('data-bui-space-navbar')).toBe('true');
    expect(document.querySelector('.video-list')?.getAttribute('data-bui-space-grid')).toBe('true');
  });

  it('tags legacy Space DOM (.h, #navigator, .cube-list > .small-item) accurately', () => {
    document.body.innerHTML = `
      <div id="app" class="s-space">
        <div class="h"><div class="h-inner"></div></div>
        <div id="navigator"><div class="n-inner"></div></div>
        <div id="page-video">
          <ul class="cube-list">
            <li class="small-item"><a class="cover" href="//www.bilibili.com/video/BV1LEG111222"></a></li>
            <li class="small-item"><a class="cover" href="//www.bilibili.com/video/BV1LEG333444"></a></li>
          </ul>
        </div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.h')?.getAttribute('data-bui-space-hero')).toBe('true');
    expect(document.querySelector('#navigator')?.getAttribute('data-bui-space-navbar')).toBe('true');
    expect(document.querySelector('.cube-list')?.getAttribute('data-bui-space-grid')).toBe('true');
  });

  it('removes all space tags, native-peek flag, and injected style on untagSpaceDomStructure', () => {
    document.documentElement.dataset.buiSpaceNative = 'true';
    const style = document.createElement('style');
    style.id = SPACE_STYLE_ELEMENT_ID;
    document.head.appendChild(style);

    untagSpaceDomStructure(document);

    expect(document.documentElement.dataset.buiSpaceNative).toBeUndefined();
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.querySelector('[data-bui-space-hero]')).toBeNull();
    expect(document.querySelector('[data-bui-space-navbar]')).toBeNull();
    expect(document.querySelector('[data-bui-space-grid]')).toBeNull();
  });
});

describe('extractBvidFromUrl & buildSpaceStyleCss', () => {
  it('extracts BV IDs from space video card links and ignores non-video URLs', () => {
    expect(extractBvidFromUrl('//www.bilibili.com/video/BV1xx411c7mD/?spm_id_from=333')).toBe(
      'BV1xx411c7mD',
    );
    expect(extractBvidFromUrl('https://www.bilibili.com/video/BV19K4y1Z7aa')).toBe('BV19K4y1Z7aa');
    expect(extractBvidFromUrl('https://space.bilibili.com/12345/favlist')).toBeNull();
    expect(extractBvidFromUrl('')).toBeNull();
  });

  it('emits scoped compact layout, sticky 68px navbar, 4/5-col grid, and dark-mode modal styles', () => {
    const css = buildSpaceStyleCss();
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="space"]:not([data-bui-space-native="true"])',
    );
    expect(css).toContain('top: 68px !important');
    expect(css).toContain('var(--bui-container-max, 2560px)');
    expect(css).toContain('var(--bui-page-gutter, clamp(20px, 2.8vw, 56px))');
    expect(css).toContain(
      ':is(.space-main, .wrapper) :is(.wrapper, #page-index, #page-video, #page-fav, #page-series-index)',
    );
    expect(css).toContain('repeat(4, minmax(0, 1fr))');
    expect(css).toContain('repeat(5, minmax(0, 1fr))');
    expect(css).toContain('repeat(6, minmax(0, 1fr))');
    expect(css).not.toContain('1480px');
    expect(css).not.toContain('1440px');
    expect(css).not.toContain('1740px');
    expect(css).toContain('.vui_dialog');
    expect(css).toContain('.relation-modal');
    expect(css).toContain('.bili-modal');
    expect(css).toContain('-webkit-text-fill-color: var(--bui-text-2) !important');
    expect(css).toContain('#h-sign');
    expect(css).toContain('a[href*="message.bilibili.com"]');
    expect(css).toContain('var(--bui-btn-secondary-border)');
    expect(css).toContain('[data-bui-space-btn="secondary"]');
    expect(css).toContain('fill: currentColor !important');
    expect(css).toContain('svg[fill="none"]');
    expect(css).toContain('var(--bui-glass-bg-elevated)');
    expect(css).toContain(':not([data-bui-space-btn="primary"])');
    expect(css).toContain(':not([data-bui-space-btn="secondary"])');
    expect(css).toContain('[data-bui-space-btn="primary"] *');
    expect(css).toContain('border-radius: 8px !important');
    expect(css).toContain(':is(div, span, button, a)');
    expect(css).toContain('.vui_popover-content');
    expect(css).toContain('[data-bui-space-banner="true"] > :is(img, picture, video, canvas)');
    expect(css).toContain('.bili-video-card__wrap');
    expect(css).toContain('.bili-video-card__image--wrap');
    expect(css).toContain('.__scale-wrap:not(.bili-video-card__image):not(.bili-video-card__image *)');
    expect(css).toContain('.bili-video-card__cover:not(.bili-video-card__image *):not(.bili-video-card__image--wrap *)');
    expect(css).toContain('height: auto !important');
    expect(css).toContain('.bui-space-card-date');
    expect(css).not.toContain('max-height: 112px !important;\n  overflow: hidden !important;');
  });

  it('tags "视角：我自己" split-span button and adjacent icon-only T-shirt button inside popover wrappers outside [class*=header]', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="s-space-top">
          <div class="ops-bar">
            <div class="vui_popover">
              <div class="view-select">
                <span>视角：</span><span>我自己</span>
                <svg fill="none"><path stroke="#fff"/></svg>
              </div>
            </div>
            <div class="vui_popover">
              <div class="skin-icon-btn">
                <svg fill="none"><path stroke="#fff"/></svg>
              </div>
            </div>
          </div>
          <div class="upinfo-wrap">
            <div class="upinfo"><div class="bili-avatar"></div></div>
          </div>
        </div>
        <div class="nav-bar"></div>
        <main class="space-main"></main>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.view-select')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
    expect(document.querySelector('.skin-icon-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
    expect(document.querySelector('.ops-bar')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.querySelector('.vui_popover')?.getAttribute('data-bui-space-btn')).toBeNull();

    // Direct text node variant ("视角: 新访客")
    document.body.innerHTML = `
      <div id="app">
        <div class="s-space-top">
          <div class="ops-bar">
            <div class="view-select">视角: 新访客 <svg></svg></div>
            <div class="skin-icon-btn"><svg></svg></div>
          </div>
          <div class="upinfo"><div class="bili-avatar"></div></div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.view-select')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
    expect(document.querySelector('.skin-icon-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
  });

  it('tags own-space 视角 / 换肤 banner pills and UP-space 发消息 + icon-only 更多(...) button', () => {
    // 1. Own space: 视角 & 换肤 pills inside top banner
    document.body.innerHTML = `
      <div id="app">
        <div class="header-v3">
          <div class="top-img">
            <div class="banner-tools">
              <div class="tool-pill"><svg><path fill="#fff"/></svg><span>视角</span></div>
              <div class="tool-pill"><svg><path fill="#fff"/></svg><span>换肤</span></div>
            </div>
          </div>
          <div class="upinfo">
            <div class="bili-avatar"></div>
            <div class="upinfo-detail">Me</div>
          </div>
        </div>
        <div class="nav-bar"><div class="vui_tabs"></div></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    const pills = document.querySelectorAll('.tool-pill');
    expect(pills[0]?.getAttribute('data-bui-space-btn')).toBe('secondary');
    expect(pills[1]?.getAttribute('data-bui-space-btn')).toBe('secondary');
    expect(document.querySelector('.banner-tools')?.getAttribute('data-bui-space-btn')).toBeNull();

    // 2. UP space: + 关注 (primary), 发消息 (secondary), icon-only 更多(...) (secondary)
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-btn-panel">
            <div class="follow-btn">+ 关注</div>
            <a class="msg-link" href="//message.bilibili.com/#/whisper/mid123">发消息</a>
            <div class="vui_popover-wrap">
              <div class="more-icon-trigger"><svg><circle cx="5" cy="12" r="2" fill="#FFFFFF"/></svg></div>
            </div>
          </div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.follow-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'primary',
    );
    expect(document.querySelector('.msg-link')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
    const moreTagged =
      document.querySelector('.more-icon-trigger')?.getAttribute('data-bui-space-btn') ===
        'secondary' ||
      document.querySelector('.vui_popover-wrap')?.getAttribute('data-bui-space-btn') ===
        'secondary';
    expect(moreTagged).toBe(true);

    untagSpaceDomStructure(document);
    expect(document.querySelector('[data-bui-space-btn]')).toBeNull();
  });

  it('walks up past .bili-avatar to tag full hashed-class profile header container, never .bili-avatar itself', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="space-header__wrap">
          <div class="avatar-col"><div class="bili-avatar"></div></div>
          <div class="info-col">
            <span class="nick">Tiu</span>
            <input id="h-sign" value="我的签名" />
            <div class="user-sign__text">签名内容</div>
          </div>
        </div>
        <div class="nav-bar"><div class="vui_tabs"></div></div>
        <main class="space-main"></main>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.querySelector('.bili-avatar')?.getAttribute('data-bui-space-hero')).toBeNull();
    expect(
      document.querySelector('.space-header__wrap')?.getAttribute('data-bui-space-hero'),
    ).toBe('true');
  });

  it('handles UP follow button with follower count, 2-child popover wrapper, charge button, and live Follow/Unfollow toggling', () => {
    // 1. Unfollowed "+ 关注 682.3万" (split spans, no --pink/--blue) + 充电 + 发消息
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-btn-panel">
            <button class="vui_button follow-btn" id="follow-btn">
              <span>+</span><span>关注</span><span>682.3万</span>
            </button>
            <div class="charge-btn" id="charge-btn">充电</div>
            <a href="//message.bilibili.com/#/whisper/mid999" id="msg-btn">发消息</a>
          </div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    const followBtn = document.getElementById('follow-btn') as HTMLElement;
    expect(followBtn.getAttribute('data-bui-space-btn')).toBe('primary');
    expect(followBtn.querySelector('[data-bui-space-btn]')).toBeNull();
    expect(document.getElementById('charge-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );
    expect(document.getElementById('msg-btn')?.getAttribute('data-bui-space-btn')).toBe('secondary');

    // Simulate live click: "+ 关注 682.3万" -> "已关注"
    followBtn.innerHTML = '<span>已关注</span><span>682.3万</span>';
    tagSpaceDomStructure(document);
    expect(followBtn.getAttribute('data-bui-space-btn')).toBe('secondary');
    expect(followBtn.querySelector('[data-bui-space-btn]')).toBeNull();

    // Simulate unfollow back to "+ 关注"
    followBtn.innerHTML = '<span>+ 关注</span>';
    tagSpaceDomStructure(document);
    expect(followBtn.getAttribute('data-bui-space-btn')).toBe('primary');

    // 2. Followed button inside 2-child .vui_popover with hidden dropdown menu
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-btn-panel">
            <div class="vui_popover" id="pop-wrap">
              <button class="vui_button vui_button--blue" id="followed-btn">
                <span>已关注</span><span>682.3万</span>
              </button>
              <div class="vui_popover-content" id="pop-menu">设置分组 取消关注</div>
            </div>
            <a href="//message.bilibili.com/#/whisper/mid999">发消息</a>
          </div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.getElementById('pop-wrap')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('pop-menu')?.getAttribute('data-bui-space-btn')).toBeNull();
    const followedBtn = document.getElementById('followed-btn') as HTMLElement;
    expect(followedBtn.getAttribute('data-bui-space-btn')).toBe('secondary');
    expect(followedBtn.querySelector('[data-bui-space-btn]')).toBeNull();
  });

  it('unwraps nested .vui_popover > .follow-btn > button.vui_button, pure-div pills, and <a><button> message links without tagging outer wrappers', () => {
    // 1. Nested .vui_popover > .follow-btn > button.vui_button.vui_button--blue + popover menu
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-btn-panel">
            <div class="vui_popover" id="outer-pop">
              <div class="follow-btn" id="mid-wrap">
                <button class="vui_button vui_button--blue" id="inner-follow-btn">
                  <svg><path d="M12 5v14"/></svg>
                  <span>关注</span>
                </button>
              </div>
              <div class="vui_popover-content" id="inner-pop-menu">设置分组</div>
            </div>
            <a href="//message.bilibili.com/#/whisper/mid999" id="msg-anchor">
              <button class="vui_button" id="msg-inner-btn">发消息</button>
            </a>
          </div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.getElementById('outer-pop')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('mid-wrap')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('inner-pop-menu')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('inner-follow-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'primary',
    );
    expect(document.getElementById('msg-anchor')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('msg-inner-btn')?.getAttribute('data-bui-space-btn')).toBe(
      'secondary',
    );

    // 2. Pure-div nested .space-follow-btn > .vui_popover > .follow-pill > (svg + span) + popover menu
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="upinfo-btn-panel">
            <div class="space-follow-btn" id="div-outer">
              <div class="vui_popover" id="div-pop">
                <div class="follow-pill" id="div-pill">
                  <svg><path d="M12 5v14"/></svg>
                  <span>+ 关注</span>
                </div>
                <div class="vui_popover-content" id="div-pop-menu">设置分组</div>
              </div>
            </div>
            <a href="//message.bilibili.com/#/whisper/mid999">发消息</a>
          </div>
        </div>
        <div class="nav-bar"></div>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(document.getElementById('div-outer')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('div-pop')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('div-pop-menu')?.getAttribute('data-bui-space-btn')).toBeNull();
    expect(document.getElementById('div-pill')?.getAttribute('data-bui-space-btn')).toBe('primary');
  });

  it('tags single-video known grids and 1-child cell-wrapped card grids', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo"><div class="bili-avatar"></div></div>
        <main class="space-main">
          <div class="video-list" id="single-grid">
            <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1ONE111222">Only 1</a></div>
          </div>
          <div class="custom-grid" id="wrapped-grid">
            <div class="cell-wrap"><div class="bili-video-card"><a href="//www.bilibili.com/video/BV1WRP1">W1</a></div></div>
            <div class="cell-wrap"><div class="bili-video-card"><a href="//www.bilibili.com/video/BV1WRP2">W2</a></div></div>
          </div>
        </main>
      </div>
    `;

    tagSpaceDomStructure(document);
    expect(document.getElementById('single-grid')?.getAttribute('data-bui-space-grid')).toBe('true');
    expect(document.getElementById('wrapped-grid')?.getAttribute('data-bui-space-grid')).toBe('true');
  });

  it('detects Representative Works ("代表作") cards missing dates, reuses same-page dates or injects formatted dates, and cleans up on untag', () => {
    const nowMs = new Date(2026, 11, 20, 12, 0, 0).getTime();
    expect(formatSpaceCardDate(Math.floor((nowMs - 30_000) / 1000), nowMs)).toBe('刚刚');
    expect(formatSpaceCardDate(Math.floor((nowMs - 2 * 3600_000) / 1000), nowMs)).toBe('2小时前');
    expect(
      formatSpaceCardDate(Math.floor(new Date(2026, 4, 3, 10, 0, 0).getTime() / 1000), nowMs),
    ).toBe('05-03');
    expect(
      formatSpaceCardDate(Math.floor(new Date(2024, 9, 15, 10, 0, 0).getTime() / 1000), nowMs),
    ).toBe('2024-10-15');

    document.body.innerHTML = `
      <div id="app">
        <main class="space-main">
          <section class="hashed-sec-1">
            <div class="sec-head"><span>代表作</span></div>
            <div class="sec-list">
              <div class="bili-video-card" id="rep-missing-same-page">
                <div class="bili-video-card__wrap">
                  <div class="bili-video-card__cover"><a href="//www.bilibili.com/video/BV1REP001"></a></div>
                  <div class="bili-video-card__details">
                    <h3 class="bili-video-card__title"><a href="//www.bilibili.com/video/BV1REP001">代表作 1</a></h3>
                  </div>
                </div>
              </div>
              <div class="bili-video-card" id="rep-missing-api">
                <div class="bili-video-card__wrap">
                  <div class="bili-video-card__cover"><a href="//www.bilibili.com/video/BV1REP002"></a></div>
                  <div class="bili-video-card__details">
                    <h3 class="bili-video-card__title"><a href="//www.bilibili.com/video/BV1REP002">代表作 2</a></h3>
                  </div>
                </div>
              </div>
              <div class="bili-video-card" id="rep-has-native-date">
                <div class="bili-video-card__wrap">
                  <div class="bili-video-card__cover"><a href="//www.bilibili.com/video/BV1REP003"></a></div>
                  <div class="bili-video-card__details">
                    <h3 class="bili-video-card__title"><a href="//www.bilibili.com/video/BV1REP003">代表作 3</a></h3>
                    <div class="bili-video-card__subtitle"><span>2025-08-01</span></div>
                  </div>
                </div>
              </div>
            </div>
          </section>
          <section class="hashed-sec-2">
            <div class="sec-head"><span>视频</span></div>
            <div class="video-list">
              <div class="bili-video-card" id="sub-video-1">
                <a href="//www.bilibili.com/video/BV1REP001">代表作 1</a>
                <div class="bili-video-card__subtitle"><span>2025-11-20</span></div>
              </div>
            </div>
          </section>
        </main>
      </div>
    `;

    const found = findSpaceMasterpieceCards(document);
    expect(found.map((f) => f.bvid)).toEqual(['BV1REP001', 'BV1REP002', 'BV1REP003']);

    const card1 = document.getElementById('rep-missing-same-page')!;
    const card2 = document.getElementById('rep-missing-api')!;
    const card3 = document.getElementById('rep-has-native-date')!;

    expect(extractExistingCardDateText(card1)).toBeNull();
    expect(extractExistingCardDateText(card2)).toBeNull();
    expect(extractExistingCardDateText(card3)).toBe('2025-08-01');

    // Same-page lookup finds BV1REP001 date from the "视频" section
    const samePageDate = lookupSamePageDateByBvid(document, 'BV1REP001', card1);
    expect(samePageDate).toBe('2025-11-20');
    applySpaceCardInjectedDate(card1, 'BV1REP001', samePageDate!);
    applySpaceCardInjectedDate(card2, 'BV1REP002', '2024-10-15');
    // Card 3 already has a native date -> must NOT inject a duplicate
    applySpaceCardInjectedDate(card3, 'BV1REP003', '2025-08-01');

    expect(card1.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)?.textContent).toBe(
      '2025-11-20',
    );
    expect(card2.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)?.textContent).toBe(
      '2024-10-15',
    );
    expect(card3.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)).toBeNull();

    // Clean rollback removes all injected dates
    removeSpaceInjectedDates(document);
    expect(document.querySelector(`[${SPACE_INJECTED_DATE_ATTR}]`)).toBeNull();
  });

  it('cleans up stale Representative Works dates on SPA VDOM card recycling, guards stale async callbacks, and negative-caches failures', async () => {
    document.body.innerHTML = `
      <div id="app">
        <main class="space-main">
          <section class="masterpiece-section">
            <div class="sec-head"><span>代表作</span></div>
            <div class="bili-video-card" id="recycled-card">
              <div class="bili-video-card__wrap">
                <div class="bili-video-card__details">
                  <h3 class="bili-video-card__title"><a id="card-link" href="//www.bilibili.com/video/BV1UPA0001">UP A Video</a></h3>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    `;

    let nowMs = 1_760_000_000_000;
    let resolveA!: (v: number | null) => void;
    const fetchPubdate = vi.fn((bvid: string) => {
      if (bvid === 'BV1UPA0001') {
        return new Promise<number | null>((resolve) => {
          resolveA = resolve;
        });
      }
      if (bvid === 'BV1UPB0002') {
        return Promise.resolve(1_750_000_000);
      }
      return Promise.resolve(null);
    });

    const hydrator = createSpaceMasterpieceDateHydrator({
      fetchPubdate,
      now: () => nowMs,
      negativeTtlMs: 300_000,
    });

    // 1. Start fetching BV1UPA0001, then simulate Vue SPA recycling the same DOM card to BV1UPB0002
    hydrator.sync(document);
    const link = document.getElementById('card-link') as HTMLAnchorElement;
    link.setAttribute('href', '//www.bilibili.com/video/BV1UPB0002');
    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));

    const card = document.getElementById('recycled-card')!;
    const injectedAfterB = card.querySelector<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}="true"]`);
    expect(injectedAfterB?.dataset.buiBvid).toBe('BV1UPB0002');

    // Stale BV1UPA0001 promise resolves late -> must NOT overwrite BV1UPB0002
    resolveA(1_700_000_000);
    await new Promise((r) => setTimeout(r, 0));
    expect(
      card.querySelector<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)?.dataset.buiBvid,
    ).toBe('BV1UPB0002');

    // 2. Recycling to a failing BVID removes old BV1UPB0002 date and negative-caches the failure
    link.setAttribute('href', '//www.bilibili.com/video/BV1FAIL003');
    hydrator.sync(document);
    expect(card.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)).toBeNull();
    await new Promise((r) => setTimeout(r, 0));

    const failCallsBefore = fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1FAIL003').length;
    hydrator.sync(document);
    hydrator.sync(document);
    const failCallsAfter = fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1FAIL003').length;
    expect(failCallsBefore).toBe(1);
    expect(failCallsAfter).toBe(1);

    // After negative TTL expires, retry is allowed
    nowMs += 301_000;
    hydrator.sync(document);
    expect(fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1FAIL003').length).toBe(2);
  });

  it('keeps injected date stable on .rep-video cards without thrashing and ignores date words inside video descriptions', async () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="rep-video" id="rep-card">
          <a href="//www.bilibili.com/video/BV1REP0001">代表作</a>
          <div class="rep-info">
            <p class="bili-video-card__desc">昨天刚录制的测试视频</p>
          </div>
        </div>
      </div>
    `;
    const card = document.getElementById('rep-card')!;
    expect(extractExistingCardDateText(card)).toBeNull();

    const fetchPubdate = vi.fn().mockResolvedValue(1_700_000_000);
    const hydrator = createSpaceMasterpieceDateHydrator({
      fetchPubdate,
      now: () => 1_700_100_000_000,
    });

    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));
    const injectedBefore = card.querySelector<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}="true"]`);
    expect(injectedBefore).not.toBeNull();

    // Repeated sync() calls must keep the exact same DOM node (zero remove/re-append loop)
    hydrator.sync(document);
    hydrator.sync(document);
    const injectedAfter = card.querySelector<HTMLElement>(`[${SPACE_INJECTED_DATE_ATTR}="true"]`);
    expect(injectedAfter).toBe(injectedBefore);
  });

  it('tags icon-only skin and more buttons next to 2-child .vui_popover wrappers', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo">
          <div class="bili-avatar"></div>
          <div class="ops-bar">
            <div class="vui_popover">
              <button class="vui_button" id="view-btn">视角：我自己</button>
              <div class="vui_popover-content"><ul><li>访客视角</li></ul></div>
            </div>
            <button id="skin-btn"><svg><path d="M0 0h10v10z"/></svg></button>
          </div>
        </div>
      </div>
    `;

    tagSpaceDomStructure(document);
    expect(document.getElementById('view-btn')?.dataset.buiSpaceBtn).toBe('secondary');
    expect(document.getElementById('skin-btn')?.dataset.buiSpaceBtn).toBe('secondary');
  });

  it('clearSpaceDomTags clears structural tags and injected dates while preserving native-peek flags and style element', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo"><div class="bili-avatar"></div></div>
        <div class="nav-bar"></div>
        <main class="space-main">
          <div class="video-list">
            <div class="bili-video-card" id="c1"><a href="//www.bilibili.com/video/BV1CLR001">V1</a></div>
            <div class="bili-video-card" id="c2"><a href="//www.bilibili.com/video/BV1CLR002">V2</a></div>
          </div>
        </main>
      </div>
    `;
    const style = document.createElement('style');
    style.id = SPACE_STYLE_ELEMENT_ID;
    document.head.appendChild(style);
    document.documentElement.dataset.buiSpaceNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';

    tagSpaceDomStructure(document);
    applySpaceCardInjectedDate(document.getElementById('c1')!, 'BV1CLR001', '2025-01-02');

    clearSpaceDomTags(document);

    expect(document.querySelector('[data-bui-space-hero]')).toBeNull();
    expect(document.querySelector('[data-bui-space-navbar]')).toBeNull();
    expect(document.querySelector('[data-bui-space-grid]')).toBeNull();
    expect(document.querySelector(`[${SPACE_INJECTED_DATE_ATTR}]`)).toBeNull();
    expect(document.documentElement.dataset.buiSpaceNative).toBe('true');
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).not.toBeNull();
  });

  it('untagSpaceDomStructure removes data-bui-native-peek only when owned by data-bui-space-native', () => {
    // 1. Owned by Space -> removes both flags
    document.documentElement.dataset.buiSpaceNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
    untagSpaceDomStructure(document);
    expect(document.documentElement.hasAttribute('data-bui-space-native')).toBe(false);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);

    // 2. Owned by another adapter -> preserves data-bui-native-peek
    document.documentElement.dataset.buiNativePeek = 'true';
    untagSpaceDomStructure(document);
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
  });

  it('skips grid tagging for single horizontal masterpiece card while tagging multi-card masterpiece grids', () => {
    document.body.innerHTML = `
      <div id="app">
        <main class="space-main">
          <section class="masterpiece-section">
            <div class="video-list" id="single-masterpiece-grid">
              <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1SOLO001">Solo</a></div>
            </div>
          </section>
          <section class="representative-section">
            <div class="video-list" id="multi-masterpiece-grid">
              <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1MUL001">M1</a></div>
              <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1MUL002">M2</a></div>
            </div>
          </section>
        </main>
      </div>
    `;

    tagSpaceDomStructure(document);

    expect(
      document.getElementById('single-masterpiece-grid')?.getAttribute('data-bui-space-grid'),
    ).toBeNull();
    expect(
      document.getElementById('multi-masterpiece-grid')?.getAttribute('data-bui-space-grid'),
    ).toBe('true');
  });

  it('guards createSpaceMasterpieceDateHydrator with isActive deactivation and maxCacheEntries LRU eviction', async () => {
    document.body.innerHTML = `
      <div id="app">
        <main class="space-main">
          <section class="masterpiece-section">
            <div class="bili-video-card" id="lru-card">
              <div class="bili-video-card__details">
                <a id="lru-link" href="//www.bilibili.com/video/BV1LRU0001">V1</a>
              </div>
            </div>
          </section>
        </main>
      </div>
    `;

    let active = false;
    let resolveDeferred!: (v: number | null) => void;
    const fetchPubdate = vi.fn((bvid: string) => {
      if (bvid === 'BV1INACT01') {
        return new Promise<number | null>((resolve) => {
          resolveDeferred = resolve;
        });
      }
      return Promise.resolve(1_740_000_000);
    });

    const hydrator = createSpaceMasterpieceDateHydrator({
      fetchPubdate,
      isActive: () => active,
      now: () => 1_760_000_000_000,
      maxCacheEntries: 2,
    });

    const link = document.getElementById('lru-link') as HTMLAnchorElement;
    const card = document.getElementById('lru-card')!;

    // 1. Inactive before sync -> does not fetch
    hydrator.sync(document);
    expect(fetchPubdate).not.toHaveBeenCalled();

    // 2. Deactivated while fetch is in-flight -> does not inject date on resolve
    active = true;
    link.setAttribute('href', '//www.bilibili.com/video/BV1INACT01');
    hydrator.sync(document);
    active = false;
    resolveDeferred(1_740_000_000);
    await new Promise((r) => setTimeout(r, 0));
    expect(card.querySelector(`[${SPACE_INJECTED_DATE_ATTR}="true"]`)).toBeNull();

    // 3. LRU eviction with maxCacheEntries = 2:
    // Fill [BV1LRU0001, BV1LRU0002], touch BV1LRU0001 (so BV1LRU0002 is oldest), insert BV1LRU0003 -> evicts BV1LRU0002
    active = true;
    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0001');
    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));

    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0002');
    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));

    // Touch BV1LRU0001 -> hits cache, promotes to MRU
    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0001');
    hydrator.sync(document);
    expect(fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1LRU0001').length).toBe(1);

    // Insert BV1LRU0003 -> evicts BV1LRU0002
    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0003');
    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));

    // BV1LRU0001 still cached (no new fetch)
    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0001');
    hydrator.sync(document);
    expect(fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1LRU0001').length).toBe(1);

    // BV1LRU0002 was evicted -> triggers a second fetch
    link.setAttribute('href', '//www.bilibili.com/video/BV1LRU0002');
    hydrator.sync(document);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchPubdate.mock.calls.filter((c) => c[0] === 'BV1LRU0002').length).toBe(2);
  });
});

describe('SpaceOverlay Native Peek', () => {
  it('synchronously toggles Native Peek, removes/restores style and tags, and notifies onActiveChange', () => {
    document.body.innerHTML = `
      <div id="app">
        <div class="upinfo"><div class="bili-avatar"></div></div>
        <div class="nav-bar"></div>
        <main class="space-main">
          <div class="video-list">
            <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1OVL001">V1</a></div>
            <div class="bili-video-card"><a href="//www.bilibili.com/video/BV1OVL002">V2</a></div>
          </div>
        </main>
      </div>
    `;

    const onActiveChange = vi.fn();
    const updateShadowTokens = vi.fn();
    const { getByRole } = render(
      React.createElement(SpaceOverlay, {
        currentUrl: 'https://space.bilibili.com/12345',
        systemPrefersDark: false,
        updateShadowTokens,
        onActiveChange,
      }),
    );

    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.querySelector('.upinfo')?.getAttribute('data-bui-space-hero')).toBe('true');

    onActiveChange.mockClear();
    const btn = getByRole('button');
    fireEvent.click(btn);

    expect(onActiveChange).toHaveBeenCalledWith(true, true, expect.any(Boolean));
    expect(document.documentElement.dataset.buiSpaceNative).toBe('true');
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.querySelector('[data-bui-space-hero]')).toBeNull();
    expect(document.querySelector('[data-bui-space-grid]')).toBeNull();

    onActiveChange.mockClear();
    fireEvent.click(btn);

    expect(onActiveChange).toHaveBeenCalledWith(true, false, expect.any(Boolean));
    expect(document.documentElement.hasAttribute('data-bui-space-native')).toBe(false);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
    expect(document.getElementById(SPACE_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(document.querySelector('.upinfo')?.getAttribute('data-bui-space-hero')).toBe('true');
  });
});
