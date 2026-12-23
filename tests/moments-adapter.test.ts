import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MomentsOverlay from '../entrypoints/moments.content/MomentsOverlay';
import {
  buildMomentsStyleCss,
  clearMomentsItemTags,
  ensureMomentsStyleInjected,
  hasMomentsVideoTab,
  isMomentsDetailRoute,
  markMomentsReadyIfHydrated,
  MOMENTS_COMMENTS_SHADOW_ATTR,
  MOMENTS_HYDRATED_SELECTOR,
  MOMENTS_READY_ATTR,
  MOMENTS_STYLE_ELEMENT_ID,
  readActiveMomentsTabLabel,
  removeMomentsCommentsShadowStyles,
  tagMomentsDomStructure,
  toggleMomentsVideoOnlyFilter,
  untagMomentsDomStructure,
} from '../src/adapters/moments/moments-adapter';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-moments-native');
  document.documentElement.removeAttribute('data-bui-native-peek');
  document.documentElement.removeAttribute('data-bui-moments-video-only');
  document.documentElement.removeAttribute(MOMENTS_READY_ATTR);
});

describe('tagMomentsDomStructure & untagMomentsDomStructure', () => {
  it('tags non-video dynamic items and untags if a video card hydrates later', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-list__items">
        <div class="bili-dyn-list__item" id="text-post">
          <div class="bili-dyn-item"><div class="bili-rich-text">Hello</div></div>
        </div>
        <div class="bili-dyn-list__item" id="video-post">
          <div class="bili-dyn-item">
            <a class="bili-dyn-card-video" href="https://www.bilibili.com/video/BV1xx411c7mD">Video</a>
          </div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document);
    expect(document.getElementById('text-post')?.getAttribute('data-bui-moments-nonvideo')).toBe('true');
    expect(document.getElementById('video-post')?.getAttribute('data-bui-moments-nonvideo')).toBeNull();

    // Simulate lazy hydration of a video card into text-post
    const card = document.createElement('div');
    card.className = 'bili-dyn-card-video';
    document.getElementById('text-post')?.appendChild(card);

    tagMomentsDomStructure(document);
    expect(document.getElementById('text-post')?.getAttribute('data-bui-moments-nonvideo')).toBeNull();
  });

  it('tags commercial ad dynamic items and injects idempotent style into open <bili-comments> ShadowRoot', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-list__items">
        <div class="bili-dyn-list__item" id="ad-post">
          <div class="bili-dyn-item">
            <a href="https://cm.bilibili.com/promo/123">Ad</a>
          </div>
        </div>
      </div>
    `;
    const commentsEl = document.createElement('bili-comments');
    const shadow = commentsEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div id="notice">Notice</div>';
    const pickerEl = document.createElement('bili-comment-emoji-picker');
    const pickerShadow = pickerEl.attachShadow({ mode: 'open' });
    pickerShadow.innerHTML = '<div id="picker"></div>';
    shadow.appendChild(pickerEl);
    document.body.appendChild(commentsEl);

    tagMomentsDomStructure(document);
    tagMomentsDomStructure(document);

    expect(document.getElementById('ad-post')?.getAttribute('data-bui-moments-ad')).toBe('true');
    const styles = shadow.querySelectorAll(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}="true"]`);
    expect(styles.length).toBe(1);
    expect(styles[0]?.textContent).toContain('background: transparent !important');
    const pickerStyles = pickerShadow.querySelectorAll(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}="true"]`);
    expect(pickerStyles.length).toBe(1);
    expect(pickerStyles[0]?.textContent).toContain('--bui-popover-bg');

    // Recycled ad post becomes normal video post -> stale ad tag must clear
    document.getElementById('ad-post')!.innerHTML =
      '<div class="bili-dyn-item"><a class="bili-dyn-card-video" href="https://www.bilibili.com/video/BV1OK">Video</a></div>';
    tagMomentsDomStructure(document);
    expect(document.getElementById('ad-post')?.getAttribute('data-bui-moments-ad')).toBeNull();

    // Native Peek cleanup removes ShadowRoot styles recursively & clears item tags
    clearMomentsItemTags(document);
    expect(document.querySelector('[data-bui-moments-nonvideo]')).toBeNull();
    expect(document.querySelector('[data-bui-moments-ad]')).toBeNull();
    removeMomentsCommentsShadowStyles(document);
    expect(shadow.querySelector(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}]`)).toBeNull();
    expect(pickerShadow.querySelector(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}]`)).toBeNull();
  });

  it('tags composer topic pill (ignoring empty .bili-dyn-publishing__topic), publish button, expand toggles, and floating backtop wrapper', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-home--member">
        <main>
          <div class="bili-dyn-publishing">
            <div class="bili-dyn-publishing__header-row" id="topic-row">
              <div class="custom-topic-launcher" id="topic-pill">
                <i class="icon"></i><span>选择话题</span>
              </div>
              <div class="bili-dyn-publishing__topic" id="empty-topic-slot"></div>
            </div>
            <div class="bili-dyn-publishing__footer">
              <div class="bili-dyn-publishing__action launcher" id="pub-wrap">
                <button type="button" id="pub-btn">发布</button>
              </div>
            </div>
          </div>
          <div class="bili-dyn-list__item">
            <div class="dyn-card-opus__summary">
              <span id="body-span">活动最后一天！</span>
              <span id="expand-span">展开</span>
            </div>
          </div>
        </main>
      </div>
      <div class="floating-widget-shell" id="backtop-shell">
        <div class="inner-back-top" id="backtop-inner">顶部</div>
      </div>
    `;

    tagMomentsDomStructure(document);
    expect(document.getElementById('topic-row')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(document.getElementById('topic-pill')?.getAttribute('data-bui-moments-topic-pill')).toBe('true');
    expect(document.getElementById('empty-topic-slot')?.hasAttribute('data-bui-moments-topic-pill')).toBe(
      false,
    );
    expect(document.getElementById('pub-btn')?.getAttribute('data-bui-moments-pub-btn')).toBe('true');
    expect(document.getElementById('expand-span')?.getAttribute('data-bui-moments-expand')).toBe('true');
    expect(document.getElementById('body-span')?.hasAttribute('data-bui-moments-expand')).toBe(false);
    expect(document.getElementById('backtop-shell')?.getAttribute('data-bui-moments-backtop')).toBe(
      'true',
    );

    clearMomentsItemTags(document);
    expect(document.getElementById('topic-row')?.hasAttribute('data-bui-moments-topic-row')).toBe(false);
    expect(document.getElementById('topic-pill')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('pub-btn')?.hasAttribute('data-bui-moments-pub-btn')).toBe(false);
    expect(document.getElementById('expand-span')?.hasAttribute('data-bui-moments-expand')).toBe(false);
    expect(document.getElementById('backtop-shell')?.hasAttribute('data-bui-moments-backtop')).toBe(false);
  });

  it('preserves selected topic chips with # and close button, tags scheduled publish button, and protects detail-page post text containing 顶部', () => {
    expect(isMomentsDetailRoute('https://t.bilibili.com/987654321')).toBe(true);
    expect(isMomentsDetailRoute('https://t.bilibili.com/opus/123456')).toBe(true);
    expect(isMomentsDetailRoute('https://t.bilibili.com/')).toBe(false);

    document.body.innerHTML = `
      <div id="app">
        <div class="bili-dyn-detail" id="detail-root">
          <div class="bili-dyn-item" id="detail-item">
            <div class="bili-dyn-card-opus__summary">
              <div id="post-top-word">顶部</div>
              <span id="icon-expand">展开<svg></svg></span>
            </div>
          </div>
        </div>
        <div class="bili-dyn-publishing">
          <div class="bili-dyn-publishing__topic" id="selected-topic-row">
            <div class="selected-topic-chip" id="selected-chip">
              <span class="hash" id="hash-span">#</span>
              <span class="name" id="name-span">明日方舟</span>
              <button type="button" class="close" id="close-btn">×</button>
            </div>
          </div>
          <div class="bili-dyn-publishing__footer">
            <button type="button" id="scheduled-pub">定时发布</button>
          </div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document);

    // Detail post containing "顶部" must NEVER be tagged as backtop
    expect(document.getElementById('detail-root')?.hasAttribute('data-bui-moments-backtop')).toBe(false);
    expect(document.getElementById('detail-item')?.hasAttribute('data-bui-moments-backtop')).toBe(false);
    expect(document.getElementById('post-top-word')?.hasAttribute('data-bui-moments-backtop')).toBe(false);

    // Icon-bearing "展开" inside .bili-dyn-card-opus__summary on detail page is tagged
    expect(document.getElementById('icon-expand')?.getAttribute('data-bui-moments-expand')).toBe('true');

    // Selected topic chip retains data-bui-moments-topic-pill (not erased by stale hash-span) & close btn is not a pill
    expect(document.getElementById('selected-chip')?.getAttribute('data-bui-moments-topic-pill')).toBe(
      'true',
    );
    expect(
      document.getElementById('selected-chip')?.hasAttribute('data-bui-moments-topic-native-box'),
    ).toBe(false);
    expect(document.getElementById('selected-topic-row')?.getAttribute('data-bui-moments-topic-row')).toBe(
      'true',
    );
    expect(document.getElementById('hash-span')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('close-btn')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);

    // Scheduled publish button is tagged and stale pub-btn clears if text changes
    const schedBtn = document.getElementById('scheduled-pub') as HTMLElement;
    expect(schedBtn.getAttribute('data-bui-moments-pub-btn')).toBe('true');
    schedBtn.textContent = '草稿';
    tagMomentsDomStructure(document);
    expect(schedBtn.hasAttribute('data-bui-moments-pub-btn')).toBe(false);
  });

  it('treats .bili-topic-search as an atomic pill, supports bare text next to icon div, skips hidden topic search, and geometry-gates open popovers', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing">
        <div class="bili-dyn-publishing__topic" id="outer-topic-row">
          <div class="bili-topic-selector" id="topic-selector">
            <div class="bili-topic-search" id="topic-search">
              <div class="bili-topic-search__popover" id="inner-popover-wrap">
                <svg></svg>
                <input type="text" id="collapsed-input" style="display: none" />
              </div>
              <div class="bili-topic-search__body" id="inner-body">选择话题</div>
              <div class="bili-topic-search__panel" id="topic-panel">
                <div class="bili-topic-search__item" id="dropdown-item">#AI IN ALL!</div>
              </div>
            </div>
            <div class="bili-topic-selector__empty" id="empty-sibling"></div>
          </div>
        </div>
      </div>
    `;

    // Closed / relative 24x24 inner popover must NOT be tagged as open popover; open 260x220 absolute panel MUST be tagged
    const innerPopover = document.getElementById('inner-popover-wrap') as HTMLElement;
    innerPopover.style.position = 'relative';
    innerPopover.getBoundingClientRect = () =>
      ({ width: 24, height: 24, top: 0, left: 0, right: 24, bottom: 24, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const openPanel = document.getElementById('topic-panel') as HTMLElement;
    openPanel.style.position = 'absolute';
    openPanel.getBoundingClientRect = () =>
      ({ width: 260, height: 220, top: 32, left: 0, right: 260, bottom: 252, x: 0, y: 32, toJSON: () => ({}) }) as DOMRect;

    tagMomentsDomStructure(document);
    // Atomic .bili-topic-search itself is the pill — never split into topic-row + inner child
    expect(document.getElementById('topic-search')?.getAttribute('data-bui-moments-topic-pill')).toBe('true');
    expect(
      document.getElementById('topic-search')?.getAttribute('data-bui-moments-topic-native-box'),
    ).toBe('true');
    expect(document.getElementById('topic-search')?.hasAttribute('data-bui-moments-topic-row')).toBe(false);
    expect(document.getElementById('topic-selector')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(document.getElementById('outer-topic-row')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(innerPopover.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(innerPopover.hasAttribute('data-bui-moments-popover')).toBe(false);
    expect(document.getElementById('inner-body')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('collapsed-input')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('empty-sibling')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('dropdown-item')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(openPanel.getAttribute('data-bui-moments-popover')).toBe('true');

    clearMomentsItemTags(document);
    expect(openPanel.hasAttribute('data-bui-moments-popover')).toBe(false);
    expect(
      document.getElementById('topic-search')?.hasAttribute('data-bui-moments-topic-native-box'),
    ).toBe(false);

    // Bare text node next to child icon <div> + hidden .bili-topic-search skipped when topic chip is selected
    document.body.innerHTML = `
      <div class="bili-dyn-publishing">
        <div class="bili-topic-selector" id="selector-2">
          <div class="bili-topic-search" id="hidden-search" style="display: none">选择话题</div>
          <div class="topic-btn" id="bare-text-pill">
            <div class="icon"><svg></svg></div>
            选择话题
          </div>
          <div class="empty-slot" id="empty-2"></div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document);
    expect(document.getElementById('hidden-search')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
    expect(document.getElementById('bare-text-pill')?.getAttribute('data-bui-moments-topic-pill')).toBe('true');
    expect(
      document.getElementById('bare-text-pill')?.hasAttribute('data-bui-moments-topic-native-box'),
    ).toBe(false);
    expect(document.getElementById('selector-2')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(document.getElementById('empty-2')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
  });

  it('preserves native-box geometry for expanded .bili-topic-search on narrow viewports and absolute-child triggers, and tags custom composer footer rows', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing" id="narrow-composer">
        <div class="bili-dyn-publishing__topic">
          <div class="bili-topic-selector">
            <div class="bili-topic-search" id="expanded-topic-search">
              <div class="bili-topic-search__body">选择话题</div>
            </div>
          </div>
        </div>
        <div class="bili-dyn-publishing__input">
          <div class="bili-rich-textarea" contenteditable="true"></div>
        </div>
        <div class="bili-dyn-publishing__action-bar" id="custom-footer-row">
          <div class="left-icons">
            <button type="button" class="tool-icon"><svg></svg></button>
            <button type="button" class="tool-icon"><svg></svg></button>
          </div>
          <button type="button" id="custom-pub-btn">发布</button>
        </div>
      </div>
    `;

    const composer = document.getElementById('narrow-composer') as HTMLElement;
    composer.getBoundingClientRect = () =>
      ({ width: 500, height: 180, top: 0, left: 0, right: 500, bottom: 180, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const expandedSearch = document.getElementById('expanded-topic-search') as HTMLElement;
    expandedSearch.getBoundingClientRect = () =>
      ({ width: 360, height: 28, top: 12, left: 16, right: 376, bottom: 40, x: 16, y: 12, toJSON: () => ({}) }) as DOMRect;

    tagMomentsDomStructure(document);
    expect(expandedSearch.getAttribute('data-bui-moments-topic-pill')).toBe('true');
    expect(expandedSearch.getAttribute('data-bui-moments-topic-native-box')).toBe('true');
    expect(document.getElementById('custom-pub-btn')?.getAttribute('data-bui-moments-pub-btn')).toBe('true');
    expect(
      document.getElementById('custom-footer-row')?.getAttribute('data-bui-moments-composer-footer'),
    ).toBe('true');

    clearMomentsItemTags(document);
    expect(expandedSearch.hasAttribute('data-bui-moments-topic-native-box')).toBe(false);
    expect(
      document.getElementById('custom-footer-row')?.hasAttribute('data-bui-moments-composer-footer'),
    ).toBe(false);

    // Non-.bili-topic-search trigger with an internal position:absolute child also gets native-box tag
    document.body.innerHTML = `
      <div class="bili-dyn-publishing">
        <div class="bili-dyn-publishing__topic">
          <div class="custom-topic-trigger" id="custom-abs-trigger">
            <i class="icon"></i>
            <div style="position: absolute">选择话题</div>
          </div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document);
    expect(document.getElementById('custom-abs-trigger')?.getAttribute('data-bui-moments-topic-pill')).toBe(
      'true',
    );
    expect(
      document.getElementById('custom-abs-trigger')?.getAttribute('data-bui-moments-topic-native-box'),
    ).toBe('true');

    clearMomentsItemTags(document);
    expect(
      document.getElementById('custom-abs-trigger')?.hasAttribute('data-bui-moments-topic-native-box'),
    ).toBe(false);
  });

  it('reads active native moments tab label for video-only sync', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-list-tabs">
        <div class="bili-dyn-list-tabs__item">全部</div>
        <div class="bili-dyn-list-tabs__item active">专栏</div>
      </div>
    `;
    expect(readActiveMomentsTabLabel(document)).toBe('专栏');
  });

  it('toggles video-only filter attribute and clicks matching native tab when present', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-list-tabs">
        <div class="bili-dyn-list-tabs__item active" id="tab-all">全部</div>
        <div class="bili-dyn-list-tabs__item" id="tab-video">视频投稿</div>
      </div>
    `;
    const tabAll = document.getElementById('tab-all') as HTMLElement;
    const tabVideo = document.getElementById('tab-video') as HTMLElement;
    const onAllClick = vi.fn(() => {
      tabAll.classList.add('active');
      tabVideo.classList.remove('active');
    });
    const onVideoClick = vi.fn(() => {
      tabVideo.classList.add('active');
      tabAll.classList.remove('active');
    });
    tabAll.addEventListener('click', onAllClick);
    tabVideo.addEventListener('click', onVideoClick);

    toggleMomentsVideoOnlyFilter(document, true);
    expect(document.documentElement.getAttribute('data-bui-moments-video-only')).toBe('true');
    expect(onVideoClick).toHaveBeenCalledTimes(1);

    toggleMomentsVideoOnlyFilter(document, false);
    expect(document.documentElement.hasAttribute('data-bui-moments-video-only')).toBe(false);
    expect(onAllClick).toHaveBeenCalledTimes(1);
  });

  it('removes all injected styles, attributes, and shadow styles on untagMomentsDomStructure', () => {
    const styleEl = document.createElement('style');
    styleEl.id = MOMENTS_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
    document.documentElement.dataset.buiMomentsNative = 'true';
    document.documentElement.dataset.buiMomentsVideoOnly = 'true';

    document.body.innerHTML = `
      <div class="bili-dyn-list__item" data-bui-moments-nonvideo="true" data-bui-moments-ad="true"></div>
    `;
    const commentsEl = document.createElement('bili-comments');
    const shadow = commentsEl.attachShadow({ mode: 'open' });
    const shadowStyle = document.createElement('style');
    shadowStyle.setAttribute(MOMENTS_COMMENTS_SHADOW_ATTR, 'true');
    shadow.appendChild(shadowStyle);
    document.body.appendChild(commentsEl);

    untagMomentsDomStructure(document);

    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.hasAttribute('data-bui-moments-native')).toBe(false);
    expect(document.documentElement.hasAttribute('data-bui-moments-video-only')).toBe(false);
    expect(document.querySelector('[data-bui-moments-nonvideo]')).toBeNull();
    expect(document.querySelector('[data-bui-moments-ad]')).toBeNull();
    expect(shadow.querySelector(`style[${MOMENTS_COMMENTS_SHADOW_ATTR}]`)).toBeNull();
  });
});

describe('buildMomentsStyleCss', () => {
  it('emits centered 740px single-column stream, sidebar hiding, UP strip, sticky tabs, and video-only rules', () => {
    const css = buildMomentsStyleCss();
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="moments"]:not([data-bui-moments-native="true"])',
    );
    expect(css).toContain('.bili-dyn-home--member > aside.left');
    expect(css).toContain('.bili-dyn-home--member > aside.right');
    expect(css).toContain('.bili-dyn-search-trendings');
    expect(css).toContain('max-width: 740px !important');
    expect(css).toContain('max-width: 820px !important');
    expect(css).toContain('max-width: 860px !important');
    expect(css).toContain('.bili-dyn-up-list');
    expect(css).toContain('top: 68px !important');
    expect(css).toContain('height: 32px !important');
    expect(css).toContain('padding: 0 14px !important');
    expect(css).toContain('.bili-dyn-list-tabs__highlight');
    expect(css).toContain('.bili-dyn-list-tabs__item::after');
    expect(css).toContain('.bili-dyn-item');
    expect(css).toContain(':is(.bili-dyn-publishing, .bili-modal, .bili-dyn-forward) .bili-rich-textarea');
    expect(css).toContain('.bili-dyn-publishing__input:has(.bili-rich-textarea)');
    expect(css).toContain('width: fit-content !important');
    expect(css).toContain('box-sizing: border-box !important');
    expect(css).toContain('.bili-dyn-publishing:is(:hover, :focus-within)');
    expect(css).toContain('z-index: 45 !important');
    expect(css).toContain('.bili-dyn-publishing__submit');
    expect(css).toContain('.bili-dyn-publishing__footer__pub');
    expect(css).toContain('.bili-dyn-publishing .bili-button.primary');
    expect(css).toContain('.bili-dyn-up-list__window::before');
    expect(css).toContain(
      '.bili-dyn-up-list__item__face.all {\n  background-color: var(--bui-accent-soft) !important;',
    );
    expect(css).toContain('.bili-dyn-topic');
    expect(css).toContain('.dyn-card-opus__title');
    expect(css).toContain('[data-bui-moments-topic-pill="true"]');
    const nativeBoxGateSelector =
      ':not(.bili-topic-search):not([class*="topic-search"]):not([data-bui-moments-topic-native-box="true"])';
    const nativeBoxGateIdx = css.indexOf(nativeBoxGateSelector);
    expect(nativeBoxGateIdx).toBeGreaterThan(-1);
    const nativeBoxGateEnd = css.indexOf('}', nativeBoxGateIdx);
    expect(css.slice(nativeBoxGateIdx, nativeBoxGateEnd)).toContain('width: fit-content !important');
    expect(css).toContain('[data-bui-moments-composer-footer="true"]');
    expect(css).toContain('margin-top: 14px !important');
    expect(css).toContain('[data-bui-moments-popover="true"]');
    expect(css).toContain('.bili-dyn-publishing__topic:empty');
    expect(css).toContain('.bili-topic-selector:has(> div, > button, > a)');
    expect(css).not.toContain('.emoji-box, .bili-topic-search,');
    expect(css).not.toContain('.bili-topic-search__panel');
    expect(css).not.toContain('[class*="topic-panel"]');
    expect(css).not.toContain(':not([class*="search"])');
    expect(css).toContain('[data-bui-moments-pub-btn="true"]');
    expect(css).toContain('[data-bui-moments-expand="true"]');
    expect(css).toContain('[data-bui-moments-backtop="true"]');
    expect(css).toContain('.dyn-card-opus__summary__action');
    expect(css).toContain('.bili-backtop');
    expect(css).toContain('.bili-dyn-sidebar');
    expect(css).toContain(':not([class*="dyn-detail"]):not([class*="opus"])');
    expect(css).toContain('.bili-user-profile');
    expect(css).toContain('.opus-detail');
    expect(css).toContain('input:not([type="checkbox"]):not([type="radio"])');
    expect(css).toContain(':is(.bili-dyn-card-goods, .dyn-goods) > :is([class*="__header"], [class*="__head"], [class*="__title"]):first-child');
    expect(css).toContain('.bili-dyn-card-reserve');
    expect(css).toContain('.bili-dyn-publishing__emoji');
    expect(css).toContain('--bg1_float: var(--bui-popover-bg)');
    expect(css).toContain('.bili-dyn-card-video');
    expect(css).toContain('.bili-dyn-content__orig');
    expect(css).toContain('[data-bui-moments-video-only="true"] [data-bui-moments-nonvideo="true"]');
    expect(css).toContain('[data-bui-moments-ad="true"]');
    expect(css).toContain(
      ':is(.bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-item, .opus-detail__content, .bili-opus-view, .bili-modal, .vui_dialog) :is(.bili-modal, .vui_dialog, .vui_popover-content, .bili-dyn-more__menu, .bili-user-profile, .bili-user-profile-view, [role="dialog"])',
    );
    // Footer actions (转发 / 评论 / 点赞): clean backgroundless accent hover + icon micro-motion
    const actionHoverIdx = css.indexOf('.bili-dyn-action:hover {');
    expect(actionHoverIdx).toBeGreaterThan(-1);
    const actionHoverBlock = css.slice(actionHoverIdx, css.indexOf('}', actionHoverIdx));
    expect(actionHoverBlock).toContain('background: transparent !important');
    expect(actionHoverBlock).toContain('color: var(--bui-accent) !important');
    expect(actionHoverBlock).not.toContain('var(--bui-accent-soft)');
    expect(css).not.toContain('padding: 4px 12px !important');
    expect(css).toContain('transform: translateY(-1px) scale(1.08)');
    // Canvas background-skin bleed & dark-mode secondary/forwarded author typography
    expect(css).toContain('#app > :has(.bili-dyn-home--member, .bili-dyn-detail, .opus-detail, .bili-opus-view)');
    expect(css).toContain('#app :is(.bg, .bgc, .bg-img');
    expect(css).toContain('[data-bui-moments-bg="true"]');
    expect(css).toContain('.bili-dyn-time *');
    expect(css).toContain('.bili-dyn-item__desc *');
    expect(css).toContain('.bili-dyn-orig-author');
    expect(css).toContain('.bili-dyn-content__orig.reference');
    expect(css).not.toContain('.bili-dyn-content__orig,\n');
    expect(css).toContain('.bili-dyn-card-link-common');
    expect(css).toContain('[class*="bili-dyn-card-"]:not(.bili-dyn-card-goods)');
    expect(css).toContain(':not(:is(.opus-detail__content, .bili-opus-view) *)');
    // Pre-hydration opacity cloak, outer wrapper transparency, pre-member centering & skeleton glass
    expect(css).toContain(
      ':not([data-bui-moments-ready="true"]) body > :not(bili-glass-shell):not(bili-glass-moments-overlay):not(#bui-wallpaper-layer):not(script):not(style)',
    );
    expect(css).toContain('opacity: 0 !important');
    expect(css).toContain('.bili-dyn-home > aside');
    expect(css).toContain('.bili-dyn-version-control');
    expect(css).toContain('.bili-dyn-home:not(:has(.bili-dyn-home--member))');
    expect(css).toContain('[class*="item-skeleton"]');
  });

  it('gates Moments pre-hydration reveal via markMomentsReadyIfHydrated, tags bg skins synchronously, supports force failsafe, and cleans up on untag', () => {
    expect(MOMENTS_READY_ATTR).toBe('data-bui-moments-ready');
    expect(MOMENTS_HYDRATED_SELECTOR).toContain('.bili-dyn-publishing');
    expect(MOMENTS_HYDRATED_SELECTOR).toContain('.bili-dyn-item');

    // Empty #app stays cloaked
    document.body.innerHTML = '<div id="app"></div>';
    expect(markMomentsReadyIfHydrated(document)).toBe(false);
    expect(document.documentElement.hasAttribute(MOMENTS_READY_ATTR)).toBe(false);

    // Native Peek bypasses ready marking even when force=true
    document.documentElement.dataset.buiMomentsNative = 'true';
    expect(markMomentsReadyIfHydrated(document, true)).toBe(false);
    expect(document.documentElement.hasAttribute(MOMENTS_READY_ATTR)).toBe(false);
    document.documentElement.removeAttribute('data-bui-moments-native');

    // Hydrating .bili-dyn-publishing + .bgc tags [data-bui-moments-bg="true"] synchronously and reveals
    document.body.innerHTML = `
      <div id="app">
        <div class="bgc" id="early-bgc"></div>
        <div class="bili-dyn-home--member">
          <main>
            <div class="bili-dyn-publishing"></div>
          </main>
        </div>
      </div>
    `;
    expect(markMomentsReadyIfHydrated(document)).toBe(true);
    expect(document.getElementById('early-bgc')?.getAttribute('data-bui-moments-bg')).toBe('true');
    expect(document.documentElement.dataset.buiMomentsReady).toBe('true');

    // untagMomentsDomStructure cleans up data-bui-moments-ready
    untagMomentsDomStructure(document);
    expect(document.documentElement.hasAttribute(MOMENTS_READY_ATTR)).toBe(false);

    // Hydrating .bili-dyn-item also triggers reveal
    document.body.innerHTML = `
      <div id="app">
        <div class="bili-dyn-item"></div>
      </div>
    `;
    expect(markMomentsReadyIfHydrated(document)).toBe(true);
    expect(document.documentElement.dataset.buiMomentsReady).toBe('true');
    untagMomentsDomStructure(document);

    // force=true failsafe reveals even when #app is empty
    document.body.innerHTML = '<div id="app"></div>';
    expect(markMomentsReadyIfHydrated(document, true)).toBe(true);
    expect(document.documentElement.dataset.buiMomentsReady).toBe('true');
  });

  it('preserves data-bui-native-peek owned by another page while clearing it when owned by moments', () => {
    document.documentElement.dataset.buiHomeNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
    untagMomentsDomStructure(document);
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');

    document.documentElement.removeAttribute('data-bui-home-native');
    document.documentElement.dataset.buiMomentsNative = 'true';
    untagMomentsDomStructure(document);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
  });

  it('detects whether native .bili-dyn-list-tabs includes a 视频投稿 tab for single-UP sub-feed safety', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-list-tabs">
        <div class="bili-dyn-list-tabs__item active">全部</div>
      </div>
    `;
    expect(hasMomentsVideoTab(document)).toBe(false);

    document.body.innerHTML = `
      <div class="bili-dyn-list-tabs">
        <div class="bili-dyn-list-tabs__item active">全部</div>
        <div class="bili-dyn-list-tabs__item">视频投稿</div>
      </div>
    `;
    expect(hasMomentsVideoTab(document)).toBe(true);
  });

  it('handles wide single-line absolute topic labels, ignores popover internal absolute icons, and tags visible card menus', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing" id="pub-box">
        <div class="bili-dyn-publishing__topic">
          <div id="wide-abs-pill" class="custom-topic">
            <span id="wide-abs-label" style="position: absolute"># 选择话题</span>
          </div>
          <div id="normal-pill" class="custom-topic">
            <span># 热门话题</span>
            <div id="open-topic-pop" class="bili-topic-search__panel" style="position: absolute; display: block;">
              <i style="position: absolute">badge</i>
              <span>推荐话题</span>
            </div>
          </div>
        </div>
        <div class="bili-rich-textarea"></div>
        <div id="stacked-status">状态提示</div>
        <div id="pub-row"><button id="pub-submit">发布</button></div>
      </div>
      <div class="bili-dyn-list__item">
        <div class="bili-dyn-more__menu" id="card-menu" style="position: absolute; display: block;">举报</div>
      </div>
    `;

    const mockRect = (el: Element | null, rect: Partial<DOMRect>) => {
      if (!el) return;
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        x: rect.left ?? 0,
        y: rect.top ?? 0,
        top: rect.top ?? 0,
        left: rect.left ?? 0,
        bottom: (rect.top ?? 0) + (rect.height ?? 0),
        right: (rect.left ?? 0) + (rect.width ?? 0),
        width: rect.width ?? 0,
        height: rect.height ?? 0,
        toJSON: () => ({}),
      } as DOMRect);
    };

    mockRect(document.getElementById('pub-box'), { width: 680, height: 180 });
    mockRect(document.getElementById('wide-abs-label'), { width: 240, height: 28 });
    mockRect(document.getElementById('open-topic-pop'), { width: 280, height: 200 });
    mockRect(document.getElementById('stacked-status'), { top: 100, left: 0, width: 640, height: 14 });
    mockRect(document.getElementById('pub-row'), { top: 114, left: 0, width: 640, height: 32 });
    mockRect(document.getElementById('card-menu'), { width: 100, height: 48 });

    tagMomentsDomStructure(document, { includeCommentsShadow: false });

    // Wide single-line (240x28) absolute child is NOT misclassified as a popover -> preserves native box
    expect(document.getElementById('wide-abs-pill')?.dataset.buiMomentsTopicNativeBox).toBe('true');
    // Normal pill's open popover absolute child must NOT flip native-box onto the pill
    expect(document.getElementById('normal-pill')?.hasAttribute('data-bui-moments-topic-native-box')).toBe(
      false,
    );
    // Stacked status row above pub-row must NOT also get footer margin tag
    expect(document.getElementById('pub-row')?.dataset.buiMomentsComposerFooter).toBe('true');
    expect(document.getElementById('stacked-status')?.hasAttribute('data-bui-moments-composer-footer')).toBe(
      false,
    );
    // Visible .bili-dyn-more__menu is tagged as open popover
    expect(document.getElementById('card-menu')?.dataset.buiMomentsPopover).toBe('true');
  });

  it('tags decorative background skin siblings (including .bgc and nested skin wrappers) while protecting wallpaper layer, shadow hosts, modals, masks, and feed nodes', () => {
    document.body.innerHTML = `
      <div id="bui-wallpaper-layer" class="bg-wallpaper"></div>
      <div id="bili-glass-shell"></div>
      <div id="app">
        <div class="home-wrapper">
          <div id="class-bg" class="home-bg"></div>
          <div id="direct-bgc" class="bgc"></div>
          <div class="layout-shell">
            <div id="nested-bgc" class="bgc"></div>
          </div>
          <div id="fixed-bg" style="position: fixed; z-index: 4; background-color: rgb(215, 236, 232);"></div>
          <div id="modal-mask" class="bili-modal" style="position: fixed; z-index: 1000; background-color: rgba(0,0,0,0.5);"></div>
          <div id="lightbox-mask" class="viewer-mask" style="position: fixed; z-index: 5; background-color: rgba(0,0,0,0.5);"></div>
          <div class="bili-dyn-home--member" id="dyn-home">
            <main><div class="bili-dyn-item">Feed item</div></main>
          </div>
        </div>
      </div>
    `;

    const fixedBg = document.getElementById('fixed-bg') as HTMLElement;
    vi.spyOn(fixedBg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 1440,
      bottom: 900,
      width: 1440,
      height: 900,
      toJSON: () => ({}),
    } as DOMRect);

    tagMomentsDomStructure(document, { includeCommentsShadow: false });

    expect(document.getElementById('class-bg')?.dataset.buiMomentsBg).toBe('true');
    expect(document.getElementById('direct-bgc')?.dataset.buiMomentsBg).toBe('true');
    expect(document.getElementById('nested-bgc')?.dataset.buiMomentsBg).toBe('true');
    expect(fixedBg.dataset.buiMomentsBg).toBe('true');
    expect(document.getElementById('bui-wallpaper-layer')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('bili-glass-shell')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('modal-mask')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('lightbox-mask')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('dyn-home')?.hasAttribute('data-bui-moments-bg')).toBe(false);

    ensureMomentsStyleInjected(document);
    ensureMomentsStyleInjected(document);
    expect(document.querySelectorAll(`#${MOMENTS_STYLE_ELEMENT_ID}`).length).toBe(1);

    untagMomentsDomStructure(document);
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.getElementById('class-bg')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('direct-bgc')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(document.getElementById('nested-bgc')?.hasAttribute('data-bui-moments-bg')).toBe(false);
    expect(fixedBg.hasAttribute('data-bui-moments-bg')).toBe(false);
  });

  it('skips hidden publish button candidates, tags visible publish button & wrapper, and cleans data-bui-moments-pub-wrap', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing">
        <div class="bili-dyn-publishing__footer">
          <button type="button" id="hidden-pub-btn" style="display: none">发布</button>
          <div class="bili-dyn-publishing__pub-wrap" id="visible-pub-wrap">
            <button type="button" id="visible-pub-btn">发布</button>
          </div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document, { includeCommentsShadow: false });

    expect(document.getElementById('hidden-pub-btn')?.hasAttribute('data-bui-moments-pub-btn')).toBe(false);
    expect(document.getElementById('visible-pub-btn')?.getAttribute('data-bui-moments-pub-btn')).toBe('true');
    expect(document.getElementById('visible-pub-wrap')?.getAttribute('data-bui-moments-pub-wrap')).toBe('true');

    clearMomentsItemTags(document);
    expect(document.getElementById('visible-pub-btn')?.hasAttribute('data-bui-moments-pub-btn')).toBe(false);
    expect(document.getElementById('visible-pub-wrap')?.hasAttribute('data-bui-moments-pub-wrap')).toBe(false);

    tagMomentsDomStructure(document, { includeCommentsShadow: false });
    expect(document.getElementById('visible-pub-wrap')?.getAttribute('data-bui-moments-pub-wrap')).toBe('true');
    untagMomentsDomStructure(document);
    expect(document.getElementById('visible-pub-wrap')?.hasAttribute('data-bui-moments-pub-wrap')).toBe(false);
  });

  it('tags visible inline topic <input> in Step 1C while ignoring hidden inputs', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing" id="inline-composer">
        <div class="bili-dyn-publishing__topic" id="inline-topic-row">
          <div class="bili-topic-selector">
            <div class="inline-topic-box" id="inline-topic-pill">
              <i class="icon"></i>
              <input type="text" id="inline-topic-input" placeholder="输入话题" />
            </div>
          </div>
          <div class="bili-topic-selector">
            <input type="hidden" id="hidden-topic-input" value="secret" />
            <input type="text" id="display-none-input" style="display: none" />
          </div>
        </div>
      </div>
    `;

    tagMomentsDomStructure(document, { includeCommentsShadow: false });

    expect(document.getElementById('inline-topic-pill')?.getAttribute('data-bui-moments-topic-pill')).toBe('true');
    expect(document.getElementById('inline-topic-row')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(document.getElementById('hidden-topic-input')?.hasAttribute('data-bui-moments-topic-pill')).toBe(
      false,
    );
    expect(document.getElementById('display-none-input')?.hasAttribute('data-bui-moments-topic-pill')).toBe(
      false,
    );
  });

  it('tags horizontally-separate split composer footer siblings on the same row', () => {
    document.body.innerHTML = `
      <div class="bili-dyn-publishing" id="split-composer">
        <div class="bili-rich-textarea" contenteditable="true"></div>
        <div class="composer-left-tools" id="left-tools">
          <button type="button" class="tool-btn">表情</button>
        </div>
        <div class="composer-right-pub" id="right-pub">
          <button type="button" id="split-pub-btn">发布</button>
        </div>
      </div>
    `;

    const mockRect = (el: Element | null, rect: Partial<DOMRect>) => {
      if (!el) return;
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        x: rect.left ?? 0,
        y: rect.top ?? 0,
        top: rect.top ?? 0,
        left: rect.left ?? 0,
        bottom: (rect.top ?? 0) + (rect.height ?? 0),
        right: (rect.left ?? 0) + (rect.width ?? 0),
        width: rect.width ?? 0,
        height: rect.height ?? 0,
        toJSON: () => ({}),
      } as DOMRect);
    };

    mockRect(document.getElementById('split-composer'), { top: 0, left: 0, width: 640, height: 180 });
    mockRect(document.getElementById('left-tools'), { top: 130, left: 12, width: 200, height: 32 });
    mockRect(document.getElementById('right-pub'), { top: 130, left: 520, width: 100, height: 32 });

    tagMomentsDomStructure(document, { includeCommentsShadow: false });

    expect(document.getElementById('right-pub')?.getAttribute('data-bui-moments-composer-footer')).toBe('true');
    expect(document.getElementById('left-tools')?.getAttribute('data-bui-moments-composer-footer')).toBe('true');
  });
});

describe('MomentsOverlay synchronous Native Peek', () => {
  it('synchronously invokes onActiveChange, removes style on peek ON, and restores style on peek OFF', () => {
    const onActiveChange = vi.fn();
    const updateShadowTokens = vi.fn();
    const { getByText } = render(
      React.createElement(MomentsOverlay, {
        currentUrl: 'https://t.bilibili.com/',
        systemPrefersDark: false,
        nativeTabLabel: '全部',
        hasVideoTab: true,
        isDetailRoute: false,
        updateShadowTokens,
        onActiveChange,
      }),
    );

    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(onActiveChange).toHaveBeenCalledWith(true, false);

    onActiveChange.mockClear();
    fireEvent.click(getByText('原版动态'));

    expect(onActiveChange).toHaveBeenCalledWith(true, true);
    expect(document.documentElement.dataset.buiMomentsNative).toBe('true');
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).toBeNull();

    onActiveChange.mockClear();
    fireEvent.click(getByText('返回沉浸流'));

    expect(onActiveChange).toHaveBeenCalledWith(true, false);
    expect(document.documentElement.hasAttribute('data-bui-moments-native')).toBe(false);
    expect(document.getElementById(MOMENTS_STYLE_ELEMENT_ID)).not.toBeNull();
  });
});
