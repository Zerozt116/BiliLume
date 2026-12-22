import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildMomentsStyleCss,
  clearMomentsItemTags,
  hasMomentsVideoTab,
  isMomentsDetailRoute,
  MOMENTS_COMMENTS_SHADOW_ATTR,
  MOMENTS_STYLE_ELEMENT_ID,
  readActiveMomentsTabLabel,
  removeMomentsCommentsShadowStyles,
  tagMomentsDomStructure,
  toggleMomentsVideoOnlyFilter,
  untagMomentsDomStructure,
} from '../src/adapters/moments/moments-adapter';

afterEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-moments-native');
  document.documentElement.removeAttribute('data-bui-moments-video-only');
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
    expect(document.getElementById('selector-2')?.getAttribute('data-bui-moments-topic-row')).toBe('true');
    expect(document.getElementById('empty-2')?.hasAttribute('data-bui-moments-topic-pill')).toBe(false);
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
      ':is(.bili-dyn-publishing, .bili-dyn-up-list, .bili-dyn-list-tabs, .bili-dyn-item) :is(.bili-modal, .vui_dialog, .vui_popover-content, .bili-dyn-more__menu, [role="dialog"])',
    );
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
});
