import { cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoOverlay from '../entrypoints/video.content/VideoOverlay';
import {
  buildVideoStyleCss,
  clearVideoHeaderClearance,
  COMMENTS_SHADOW_STYLE_ATTR,
  extractVideoIdentityKey,
  findVideoAuthorPanel,
  removeVideoCommentsShadowStyles,
  syncVideoHeaderClearance,
  tagVideoDomStructure,
  tryTriggerAutoWidescreen,
  untagVideoDomStructure,
  VIDEO_HEADER_MIN_H_VAR,
  VIDEO_STYLE_ELEMENT_ID,
} from '../src/adapters/video/video-adapter';
import {
  findCommentsHostInComposedPath,
  findNearestCommentShadowHostInComposedPath,
  injectCommentsShadowStyles,
} from '../src/utils/comments-shadow';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-video-native');
  document.documentElement.removeAttribute('data-bui-native-peek');
  document.documentElement.style.removeProperty(VIDEO_HEADER_MIN_H_VAR);
  document.body.className = '';
});

describe('extractVideoIdentityKey', () => {
  it('extracts stable per-video/episode key and ignores tracking query params', () => {
    expect(
      extractVideoIdentityKey('https://www.bilibili.com/video/BV1xx411c7mD/?p=2&spm_id_from=333.1007'),
    ).toBe('BV1xx411c7mD:p=2');

    expect(
      extractVideoIdentityKey('https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc123'),
    ).toBe('BV1xx411c7mD:p=1');

    expect(
      extractVideoIdentityKey('https://www.bilibili.com/video/av170001/?p=3&from_source=webtop'),
    ).toBe('av170001:p=3');
  });

  it('extracts stable key for /list/* playlist routes including /list/watchlater', () => {
    const key1 = extractVideoIdentityKey(
      'https://www.bilibili.com/list/watchlater?bvid=BV1ab411c7mD&oid=123&spm_id_from=333',
    );
    const key2 = extractVideoIdentityKey(
      'https://www.bilibili.com/list/watchlater?bvid=BV1ab411c7mD&oid=123&vd_source=xyz',
    );
    expect(key1).toBe('/list/watchlater:bvid=BV1ab411c7mD:oid=123:p=1');
    expect(key1).toBe(key2);
  });

  it('returns empty string for non-video URLs', () => {
    expect(extractVideoIdentityKey('https://www.bilibili.com/')).toBe('');
    expect(extractVideoIdentityKey('https://space.bilibili.com/12345')).toBe('');
    expect(extractVideoIdentityKey('not-a-url')).toBe('');
  });
});

describe('tagVideoDomStructure & untagVideoDomStructure', () => {
  it('tags live/game/commercial clutter cards in right sidebar while preserving real video cards', () => {
    document.body.innerHTML = `
      <div class="recommend-list-v1">
        <div class="rec-list">
          <div class="video-page-card-small" id="real-video">
            <a href="https://www.bilibili.com/video/BV1xx411c7mD">Real Video</a>
          </div>
          <div class="video-page-card-small" id="live-clutter">
            <a href="https://live.bilibili.com/12345">Live Room</a>
          </div>
          <div class="video-page-card-small" id="game-clutter">
            <a href="https://game.bilibili.com/promo">Game Promo</a>
          </div>
          <div class="video-page-card-small" id="cm-clutter">
            <a href="https://cm.bilibili.com/ad/999">Ad</a>
          </div>
          <div class="video-page-card-small" id="list-video">
            <a href="https://www.bilibili.com/list/ml123?bvid=BV1xx411c7mD">Playlist Video</a>
          </div>
        </div>
      </div>
    `;

    tagVideoDomStructure(document);

    expect(document.getElementById('real-video')?.getAttribute('data-bui-video-clutter')).toBeNull();
    expect(document.getElementById('list-video')?.getAttribute('data-bui-video-clutter')).toBeNull();
    expect(document.getElementById('live-clutter')?.getAttribute('data-bui-video-clutter')).toBe('true');
    expect(document.getElementById('game-clutter')?.getAttribute('data-bui-video-clutter')).toBe('true');
    expect(document.getElementById('cm-clutter')?.getAttribute('data-bui-video-clutter')).toBe('true');

    untagVideoDomStructure(document);
    expect(document.getElementById('live-clutter')?.getAttribute('data-bui-video-clutter')).toBeNull();
  });

  it('injects idempotent transparent + notice-hiding style into open <bili-comments> ShadowRoot and cleans up on untag', () => {
    const commentsEl = document.createElement('bili-comments');
    const shadow = commentsEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div id="notice">Activity</div><div id="contents">Comments</div>';
    const boxEl = document.createElement('bili-comment-box');
    const boxShadow = boxEl.attachShadow({ mode: 'open' });
    const emojiPickerEl = document.createElement('bili-comment-emoji-picker');
    const emojiShadow = emojiPickerEl.attachShadow({ mode: 'open' });
    emojiShadow.innerHTML = '<div id="picker"><div id="tabs"></div></div>';
    boxShadow.appendChild(emojiPickerEl);
    shadow.appendChild(boxEl);
    document.body.appendChild(commentsEl);

    const styleEl = document.createElement('style');
    styleEl.id = VIDEO_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
    document.documentElement.dataset.buiVideoNative = 'true';

    tagVideoDomStructure(document);
    tagVideoDomStructure(document);

    const injectedStyles = shadow.querySelectorAll(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`);
    expect(injectedStyles.length).toBe(1);
    expect(injectedStyles[0]?.textContent).toContain('bili-comments-notice');
    expect(injectedStyles[0]?.textContent).toContain('background: transparent !important');
    const boxStyles = boxShadow.querySelectorAll(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`);
    expect(boxStyles.length).toBe(1);
    expect(boxStyles[0]?.textContent).toContain('--bui-popover-bg');
    const emojiStyles = emojiShadow.querySelectorAll(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`);
    expect(emojiStyles.length).toBe(1);
    expect(emojiStyles[0]?.textContent).toContain('background-color: var(--bui-popover-bg');
    expect(emojiStyles[0]?.textContent).not.toContain('overflow: hidden;\n}\n#picker');

    // Leaf UI controls (<bili-text-button>) must NOT receive :host { background: transparent }
    const leafBtn = document.createElement('bili-text-button');
    const leafShadow = leafBtn.attachShadow({ mode: 'open' });
    boxShadow.appendChild(leafBtn);

    // Popover wrapper (<bili-popover>) & user card (<bili-user-profile>) receive tailored ShadowRoot CSS
    const popoverEl = document.createElement('bili-popover');
    const popoverShadow = popoverEl.attachShadow({ mode: 'open' });
    boxShadow.appendChild(popoverEl);

    const profileEl = document.createElement('bili-user-profile');
    const profileShadow = profileEl.attachShadow({ mode: 'open' });
    shadow.appendChild(profileEl);

    tagVideoDomStructure(document);
    expect(leafShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(popoverShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)?.textContent).toContain(
      '--bg1:',
    );
    expect(profileShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)?.textContent).not.toContain(
      '#header',
    );
    expect(
      findCommentsHostInComposedPath({ composedPath: () => [emojiPickerEl, boxEl, commentsEl] } as unknown as Event),
    ).toBe(commentsEl);

    untagVideoDomStructure(document);
    expect(shadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(boxShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(emojiShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(popoverShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(profileShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).toBeNull();
    expect(document.documentElement.hasAttribute('data-bui-video-native')).toBe(false);
  });

  it('clears stale clutter tags when Vue recycles a sidebar slot into a real video and removes ShadowRoot styles on Native Peek', () => {
    document.body.innerHTML = `
      <div class="recommend-list-v1">
        <div class="video-page-card-small" id="slot">
          <a href="https://live.bilibili.com/100">Live</a>
        </div>
      </div>
    `;
    const commentsEl = document.createElement('bili-comments');
    const shadow = commentsEl.attachShadow({ mode: 'open' });
    document.body.appendChild(commentsEl);

    tagVideoDomStructure(document);
    expect(document.getElementById('slot')?.getAttribute('data-bui-video-clutter')).toBe('true');
    expect(shadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)).not.toBeNull();

    // Vue recycles #slot into a real video
    document.getElementById('slot')!.innerHTML =
      '<a href="https://www.bilibili.com/video/BV1REAL111">Real</a>';
    tagVideoDomStructure(document);
    expect(document.getElementById('slot')?.getAttribute('data-bui-video-clutter')).toBeNull();

    // Native Peek removes <bili-comments> ShadowRoot style
    removeVideoCommentsShadowStyles(document);
    expect(shadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
  });
});

describe('tryTriggerAutoWidescreen', () => {
  it('returns pending when widescreen button is not yet mounted', () => {
    document.body.innerHTML = '<div id="bilibili-player"></div>';
    expect(tryTriggerAutoWidescreen(document)).toBe('pending');
  });

  it('clicks .bpx-player-ctrl-wide once in normal mode and returns triggered', () => {
    document.body.innerHTML = `
      <div id="bilibili-player">
        <div class="bpx-player-container" data-screen="normal">
          <button class="bpx-player-ctrl-wide" type="button">Wide</button>
        </div>
      </div>
    `;
    const btn = document.querySelector('.bpx-player-ctrl-wide') as HTMLButtonElement;
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    expect(tryTriggerAutoWidescreen(document)).toBe('triggered');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('returns already-wide without clicking when player is already widescreen or fullscreen', () => {
    document.body.innerHTML = `
      <div id="bilibili-player">
        <div class="bpx-player-container" data-screen="wide">
          <button class="bpx-player-ctrl-wide" type="button">Wide</button>
        </div>
      </div>
    `;
    const btn = document.querySelector('.bpx-player-ctrl-wide') as HTMLButtonElement;
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    expect(tryTriggerAutoWidescreen(document)).toBe('already-wide');
    expect(onClick).not.toHaveBeenCalled();

    const container = document.querySelector('.bpx-player-container') as HTMLElement;
    container.setAttribute('data-screen', 'web');
    expect(tryTriggerAutoWidescreen(document)).toBe('already-wide');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('clicks .squirtle-video-widescreen fallback and skips when document.fullscreenElement is active', () => {
    document.body.innerHTML = `
      <div id="bilibili-player">
        <div class="bpx-player-container" data-screen="normal">
          <button class="squirtle-video-widescreen" type="button">Wide</button>
        </div>
      </div>
    `;
    const btn = document.querySelector('.squirtle-video-widescreen') as HTMLButtonElement;
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    expect(tryTriggerAutoWidescreen(document)).toBe('triggered');
    expect(onClick).toHaveBeenCalledTimes(1);

    const player = document.getElementById('bilibili-player') as HTMLElement;
    const prevDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => player,
    });
    try {
      expect(tryTriggerAutoWidescreen(document)).toBe('already-wide');
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      if (prevDescriptor) {
        Object.defineProperty(document, 'fullscreenElement', prevDescriptor);
      } else {
        delete (document as unknown as Record<string, unknown>).fullscreenElement;
      }
    }
  });
});

describe('buildVideoStyleCss', () => {
  it('emits scoped cinema rounded frame, accent sync, frosted cards, clutter hiding, and dark-mode modal styles', () => {
    const css = buildVideoStyleCss();
    expect(css).toContain(
      'html[data-bui-active="true"][data-bui-page="video"]:not([data-bui-video-native="true"])',
    );
    expect(css).toContain('border-radius: 0 0 16px 16px !important');
    expect(css).toContain('border-radius: 0 0 15px 15px !important');
    expect(css).toContain('border-top-left-radius: 0 !important');
    expect(css).toContain('border-top-right-radius: 0 !important');
    expect(css).toContain('border-radius: 16px !important');
    expect(css).toContain('border-radius: 0 !important');
    expect(css).toContain('border-radius: 10px !important');
    expect(css).toContain('--bpx-primary-color: var(--bui-accent) !important');
    expect(css).toContain('.bpx-player-progress-schedule-current');
    expect(css).toContain('.video-like.on');
    expect(css).toContain('--bg1: transparent');
    expect(css).toContain('--bg1_float: var(--bui-popover-bg)');
    expect(css).toContain('.comment-emoji-box');
    expect(css).toContain('background: var(--bui-popover-bg) !important');
    expect(css).toContain('.video-pod');
    expect(css).toContain('.recommend-list-v1');
    expect(css).toContain('[data-bui-video-clutter="true"]');
    expect(css).toContain('.collection-m-exp');
    expect(css).toContain('.coin-operated-m-exp');
    expect(css).toContain('.up-detail-top .send-msg');
    expect(css).toContain('#v_upinfo a[href*="message.bilibili.com"]');
    expect(css).toContain('height: 24px !important');
    expect(css).toContain('padding: 0 10px !important');
    expect(css).toContain('border-radius: 999px !important');
    expect(css).toContain('width: 13px !important');
    const sendMsgBlock = css.slice(
      css.indexOf('/* Author panel "发消息" compact frosted capsule button'),
      css.indexOf('/* Danmaku List Collapse Box */'),
    );
    expect(sendMsgBlock).not.toContain('backdrop-filter:');
    expect(css).toContain('min-height: var(--bui-video-header-min-h, 114px) !important');
    expect(css).toContain('.up-info-container');
    expect(css).toContain(':is(#v_desc, .video-desc-container) :is(#v_desc, .video-desc-container)');
    expect(css).toContain(':is(#v_tag, .video-tag-container) :is(#v_tag, .video-tag-container)');
    expect(css).toContain(
      ':is(.video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1) :is(.video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1)',
    );
    expect(css).toContain('#v_desc, .video-desc-container, #v_tag, .video-tag-container');
    expect(css).toContain(
      '.membersinfo-upcard-wrap, .video-pod, #multi_page, .multi-page-v1, .base-video-sections-v1, .action-list-container, .playlist-video-action-list-container, .recommend-list-v1, .recommend-list-container',
    );
    const firstResetIdx = css.indexOf('/* Prevent nested backdrop-filter');
    const firstResetEnd = css.indexOf('}', firstResetIdx);
    const firstResetBlock = css.slice(firstResetIdx, firstResetEnd);
    expect(firstResetBlock.indexOf('-webkit-backdrop-filter: none !important')).toBeGreaterThan(-1);
    expect(firstResetBlock.indexOf('-webkit-backdrop-filter: none !important')).toBeLessThan(
      firstResetBlock.indexOf('backdrop-filter: none !important'),
    );
    const secondResetIdx = css.lastIndexOf(':is(.vui_popover-content, .van-popover');
    const secondResetEnd = css.indexOf('}', secondResetIdx);
    const secondResetBlock = css.slice(secondResetIdx, secondResetEnd);
    expect(secondResetBlock.indexOf('-webkit-backdrop-filter: none !important')).toBeGreaterThan(-1);
    expect(secondResetBlock.indexOf('-webkit-backdrop-filter: none !important')).toBeLessThan(
      secondResetBlock.indexOf('backdrop-filter: none !important'),
    );
  });

  it('never emits width, height, padding, or position geometry overrides on #playerWrap, #bilibili-player, or .bpx-player-container', () => {
    const css = buildVideoStyleCss();
    const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
    const playerTargetRe = /(?:#playerWrap|#bilibili-player|\.bpx-player-container)(?:[:\[.#][^\s,>+~]*)?$/;
    const forbiddenGeometryRe = /(?:^|;)\s*(?:width|height|padding(?:-(?:top|right|bottom|left))?|position)\s*:/i;

    let match: RegExpExecArray | null;
    while ((match = ruleRe.exec(css)) !== null) {
      const selectorText = match[1] ?? '';
      const body = match[2] ?? '';
      const selectors = selectorText.split(',').map((s) => s.trim());
      const targetsPlayerContainer = selectors.some((sel) => playerTargetRe.test(sel));
      if (targetsPlayerContainer) {
        expect(body).not.toMatch(forbiddenGeometryRe);
      }
    }
  });

  it('preserves data-bui-native-peek owned by Homepage or Library when untagVideoDomStructure runs', () => {
    document.documentElement.dataset.buiHomeNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';

    untagVideoDomStructure(document);
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');

    // Only removes data-bui-native-peek when video itself owned native peek
    document.documentElement.removeAttribute('data-bui-home-native');
    document.documentElement.dataset.buiVideoNative = 'true';
    untagVideoDomStructure(document);
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
  });
});

describe('syncVideoHeaderClearance (widescreen author panel clearance)', () => {
  it('prioritizes right-column author panels and resolves outer .up-panel-container', () => {
    document.body.innerHTML = `
      <div class="left-container">
        <div class="up-panel-container" id="left-decoy"></div>
      </div>
      <div class="right-container">
        <div class="up-panel-container" id="outer-panel">
          <div id="v_upinfo" class="up-info-container"></div>
        </div>
      </div>
    `;
    expect(findVideoAuthorPanel(document)?.id).toBe('outer-panel');
  });

  it('caps tall joint-UP clearance at 120px in normal mode, expands in widescreen, and dispatches resize on rollback', () => {
    document.body.innerHTML = `
      <div id="bilibili-player">
        <div class="bpx-player-container" data-screen="normal"></div>
      </div>
      <div class="right-container">
        <div class="right-container-inner">
          <div class="top-notice" id="notice">Notice</div>
          <div class="up-panel-container" id="outer-panel">
            <div id="v_upinfo" class="up-info-container"></div>
          </div>
        </div>
      </div>
    `;
    const player = document.getElementById('bilibili-player') as HTMLElement;
    const container = player.querySelector('.bpx-player-container') as HTMLElement;
    const panel = document.getElementById('outer-panel') as HTMLElement;
    const notice = document.getElementById('notice') as HTMLElement;
    vi.spyOn(notice, 'getBoundingClientRect').mockReturnValue({ height: 0 } as DOMRect);
    const panelRectSpy = vi
      .spyOn(panel, 'getBoundingClientRect')
      .mockReturnValue({ height: 220 } as DOMRect);

    const onResize = vi.fn();
    window.addEventListener('resize', onResize);

    // Normal mode caps tall Joint-UP panel clearance at 120px and does not dispatch resize
    expect(syncVideoHeaderClearance(document)).toBe(120);
    expect(document.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR)).toBe('120px');
    expect(onResize).not.toHaveBeenCalled();

    // Entering widescreen applies full author panel height and dispatches resize
    player.classList.add('mode-widescreen');
    container.setAttribute('data-screen', 'wide');
    panelRectSpy.mockReturnValue({ height: 110.2 } as DOMRect);
    expect(syncVideoHeaderClearance(document)).toBe(111);
    expect(document.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR)).toBe('111px');
    expect(onResize).toHaveBeenCalledTimes(1);

    // Repeating with the same height does not dispatch redundant resize events
    expect(syncVideoHeaderClearance(document)).toBe(111);
    expect(onResize).toHaveBeenCalledTimes(1);

    // Joint-UP expansion + visible preceding sibling updates clearance
    panelRectSpy.mockReturnValue({ height: 164 } as DOMRect);
    vi.spyOn(notice, 'getBoundingClientRect').mockReturnValue({ height: 16 } as DOMRect);
    expect(syncVideoHeaderClearance(document)).toBe(180);
    expect(document.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR)).toBe('180px');
    expect(onResize).toHaveBeenCalledTimes(2);

    // Out-of-bounds heights (> 480) clear the variable and dispatch resize in widescreen
    panelRectSpy.mockReturnValue({ height: 600 } as DOMRect);
    expect(syncVideoHeaderClearance(document)).toBeNull();
    expect(document.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR)).toBe('');
    expect(onResize).toHaveBeenCalledTimes(3);

    // Explicit cleanup on Native Peek / untag in widescreen also dispatches resize
    panelRectSpy.mockReturnValue({ height: 120 } as DOMRect);
    vi.spyOn(notice, 'getBoundingClientRect').mockReturnValue({ height: 0 } as DOMRect);
    expect(syncVideoHeaderClearance(document)).toBe(120);
    expect(onResize).toHaveBeenCalledTimes(4);
    clearVideoHeaderClearance(document);
    expect(document.documentElement.style.getPropertyValue(VIDEO_HEADER_MIN_H_VAR)).toBe('');
    expect(onResize).toHaveBeenCalledTimes(5);

    window.removeEventListener('resize', onResize);
  });
});

describe('comments-shadow depth limit, heuristics, and nearest shadow host lookup', () => {
  it('enforces MAX_SHADOW_DEPTH (6), matches heuristic bili-* hosts, and skips excluded leaf controls', () => {
    const root = document.createElement('bili-comments');
    let currentShadow = root.attachShadow({ mode: 'open' });
    const chainShadows: ShadowRoot[] = [currentShadow];

    // Create nested shadow hosts from depth 1 through depth 7
    for (let depth = 1; depth <= 7; depth += 1) {
      const host = document.createElement(depth >= 6 ? 'bili-popover' : 'bili-comment-thread-renderer');
      const shadow = host.attachShadow({ mode: 'open' });
      currentShadow.appendChild(host);
      chainShadows.push(shadow);
      currentShadow = shadow;
    }

    // Heuristic bili-* hosts and excluded leaf controls attached at depth 1
    const emotePanel = document.createElement('bili-custom-emote-panel');
    const emoteShadow = emotePanel.attachShadow({ mode: 'open' });
    const userCard = document.createElement('bili-custom-user-card-v2');
    const userCardShadow = userCard.attachShadow({ mode: 'open' });
    const dropdown = document.createElement('bili-custom-dropdown');
    const dropdownShadow = dropdown.attachShadow({ mode: 'open' });

    const excludedBtn = document.createElement('bili-emoji-button');
    const excludedBtnShadow = excludedBtn.attachShadow({ mode: 'open' });
    const excludedIcon = document.createElement('bili-menu-icon');
    const excludedIconShadow = excludedIcon.attachShadow({ mode: 'open' });
    const excludedAvatar = document.createElement('bili-user-avatar');
    const excludedAvatarShadow = excludedAvatar.attachShadow({ mode: 'open' });

    chainShadows[0]?.append(emotePanel, userCard, dropdown, excludedBtn, excludedIcon, excludedAvatar);
    document.body.appendChild(root);

    injectCommentsShadowStyles(document, COMMENTS_SHADOW_STYLE_ATTR);

    // Depth 0..6 receive injected style; depth 7 is past MAX_SHADOW_DEPTH
    expect(chainShadows[6]?.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)).not.toBeNull();
    expect(chainShadows[7]?.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)).toBeNull();

    // Heuristic matches
    expect(emoteShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)?.textContent).toContain(
      '#tabs',
    );
    expect(userCardShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)?.textContent).toContain(
      '#card',
    );
    expect(dropdownShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}="true"]`)?.textContent).toContain(
      '#popover',
    );

    // Excluded leaf controls never receive injected shadow CSS
    expect(excludedBtnShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(excludedIconShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
    expect(excludedAvatarShadow.querySelector(`style[${COMMENTS_SHADOW_STYLE_ATTR}]`)).toBeNull();
  });

  it('findNearestCommentShadowHostInComposedPath returns innermost open-shadow comment host and falls back to <bili-comments>', () => {
    const commentsEl = document.createElement('bili-comments');
    commentsEl.attachShadow({ mode: 'open' });
    const boxEl = document.createElement('bili-comment-box');
    boxEl.attachShadow({ mode: 'open' });
    const emojiEl = document.createElement('bili-comment-emoji-picker');
    emojiEl.attachShadow({ mode: 'open' });
    const leafBtn = document.createElement('bili-text-button');
    leafBtn.attachShadow({ mode: 'open' });
    const innerSpan = document.createElement('span');
    const outsideEl = document.createElement('bili-popover');
    outsideEl.attachShadow({ mode: 'open' });

    expect(
      findNearestCommentShadowHostInComposedPath({
        composedPath: () => [innerSpan, emojiEl, boxEl, commentsEl],
      } as unknown as Event),
    ).toBe(emojiEl);

    // Skips excluded leaf control and returns enclosing box host
    expect(
      findNearestCommentShadowHostInComposedPath({
        composedPath: () => [innerSpan, leafBtn, boxEl, commentsEl],
      } as unknown as Event),
    ).toBe(boxEl);

    // Falls back to <bili-comments> when no inner open-shadow host is in path
    expect(
      findNearestCommentShadowHostInComposedPath({
        composedPath: () => [innerSpan, commentsEl],
      } as unknown as Event),
    ).toBe(commentsEl);

    // Returns null outside <bili-comments>
    expect(
      findNearestCommentShadowHostInComposedPath({
        composedPath: () => [innerSpan, outsideEl, document.body],
      } as unknown as Event),
    ).toBeNull();
  });
});

describe('VideoOverlay synchronous Native Peek', () => {
  it('synchronously invokes onActiveChange, removes style on peek ON, and restores style on peek OFF', () => {
    const onActiveChange = vi.fn();
    const updateShadowTokens = vi.fn();
    const { getByRole } = render(
      React.createElement(VideoOverlay, {
        currentUrl: 'https://www.bilibili.com/video/BV1xx411c7mD',
        isFullscreen: false,
        systemPrefersDark: false,
        updateShadowTokens,
        onActiveChange,
      }),
    );

    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).not.toBeNull();
    expect(onActiveChange).toHaveBeenCalledWith(true, false, expect.any(Boolean));

    onActiveChange.mockClear();
    const peekBtn = getByRole('button');
    fireEvent.click(peekBtn);

    expect(onActiveChange).toHaveBeenCalledWith(true, true, expect.any(Boolean));
    expect(document.documentElement.dataset.buiVideoNative).toBe('true');
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).toBeNull();

    onActiveChange.mockClear();
    fireEvent.click(peekBtn);

    expect(onActiveChange).toHaveBeenCalledWith(true, false, expect.any(Boolean));
    expect(document.documentElement.hasAttribute('data-bui-video-native')).toBe(false);
    expect(document.getElementById(VIDEO_STYLE_ELEMENT_ID)).not.toBeNull();
  });
});
