import { isPageEnabled } from '../../src/adapters/registry';
import {
  COMMENTS_SHADOW_STYLE_ATTR,
  extractVideoIdentityKey,
  findVideoAuthorPanel,
  syncVideoHeaderClearance,
  tagVideoDomStructure,
  tryTriggerAutoWidescreen,
  untagVideoDomStructure,
} from '../../src/adapters/video/video-adapter';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import {
  findCommentsHostInComposedPath,
  findNearestCommentShadowHostInComposedPath,
  injectCommentsShadowSubtree,
} from '../../src/utils/comments-shadow';
import { isPlayerFullscreen, isPlayerWidescreen } from '../../src/utils/dom';
import { createReactShadowBridge } from '../../src/utils/react-shadow-ui';
import VideoOverlay from './VideoOverlay';
import './style.css';

const AUTO_WIDE_MAX_ATTEMPTS = 16;
const AUTO_WIDE_MAX_CLICKS = 3;
const AUTO_WIDE_INTERVAL_MS = 300;
const PLAYER_SCREEN_RE =
  /(?:bilibili-player|bpx-player-container|bpx-player-ctrl-wide|bpx-state-widescreen|mode-widescreen|mode-webfullscreen|mode-fullscreen|player-full-win|webscreen-fix|squirtle)/i;
const COMMENTS_HOVER_THROTTLE_MS = 180;

export default defineContentScript({
  matches: ['*://www.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const store = useSettingsStore();
    void store.ready();
    if (ctx.isInvalid) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const bridge = createReactShadowBridge(
      {
        currentUrl: window.location.href,
        isFullscreen: isPlayerFullscreen(document),
        systemPrefersDark: mediaQuery.matches,
      },
      'bui-video-shadow-tokens',
    );

    let videoActive = false;
    let videoNativePeek = false;
    let autoWidescreenEnabled = false;
    let prevAutoWideSetting = false;
    let appliedAutoWideKey = '';
    let autoWideTimer: number | null = null;
    let commentsShadowTimer: number | null = null;
    let commentsShadowLateTimer: number | null = null;
    let commentsRafId: number | null = null;
    let lastCommentsHoverAt = 0;
    let rafId: number | null = null;
    let fsRafId: number | null = null;
    let observerConnected = false;
    let upPanelObserver: ResizeObserver | null = null;
    let observedUpPanel: HTMLElement | null = null;
    let mounted = false;

    const disconnectUpPanelObserver = () => {
      if (upPanelObserver) {
        upPanelObserver.disconnect();
        upPanelObserver = null;
      }
      observedUpPanel = null;
    };

    const syncUpPanelResizeObserver = () => {
      if (!videoActive || videoNativePeek) {
        disconnectUpPanelObserver();
        return;
      }
      const panel = findVideoAuthorPanel(document);
      if (panel === observedUpPanel) return;
      if (upPanelObserver) {
        upPanelObserver.disconnect();
      }
      observedUpPanel = panel;
      if (panel && typeof ResizeObserver !== 'undefined') {
        if (!upPanelObserver) {
          upPanelObserver = new ResizeObserver(() => {
            if (videoActive && !videoNativePeek) {
              syncVideoHeaderClearance(document);
            }
          });
        }
        upPanelObserver.observe(panel);
      }
    };

    function clearAutoWideTimer() {
      if (autoWideTimer !== null) {
        window.clearTimeout(autoWideTimer);
        autoWideTimer = null;
      }
    }

    function scheduleAutoWidescreenCheck(forceCurrentVideo = false) {
      clearAutoWideTimer();
      if (!videoActive || videoNativePeek || !autoWidescreenEnabled) return;

      const key = extractVideoIdentityKey(bridge.getState().currentUrl);
      if (!key) return;
      if (forceCurrentVideo) {
        appliedAutoWideKey = '';
      }
      if (appliedAutoWideKey === key) return;

      let attempts = 0;
      let clickCount = 0;
      const runAttempt = () => {
        autoWideTimer = null;
        if (!videoActive || videoNativePeek || !autoWidescreenEnabled) return;
        const latestKey = extractVideoIdentityKey(bridge.getState().currentUrl);
        if (!latestKey || latestKey !== key || appliedAutoWideKey === key) return;

        const res = tryTriggerAutoWidescreen(document);
        if (res === 'already-wide') {
          appliedAutoWideKey = key;
          return;
        }
        if (res === 'triggered') {
          clickCount += 1;
          if (isPlayerWidescreen(document) || clickCount >= AUTO_WIDE_MAX_CLICKS) {
            appliedAutoWideKey = key;
            return;
          }
        }
        attempts += 1;
        if (attempts < AUTO_WIDE_MAX_ATTEMPTS) {
          autoWideTimer = window.setTimeout(runAttempt, AUTO_WIDE_INTERVAL_MS);
        }
      };

      runAttempt();
    }

    const cancelPendingVideoWork = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (commentsRafId !== null) {
        window.cancelAnimationFrame(commentsRafId);
        commentsRafId = null;
      }
      if (commentsShadowTimer !== null) {
        window.clearTimeout(commentsShadowTimer);
        commentsShadowTimer = null;
      }
      if (commentsShadowLateTimer !== null) {
        window.clearTimeout(commentsShadowLateTimer);
        commentsShadowLateTimer = null;
      }
    };

    const scheduleTag = () => {
      if (
        !videoActive ||
        videoNativePeek ||
        document.documentElement.dataset.buiVideoNative === 'true' ||
        rafId !== null
      ) {
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (
          videoActive &&
          !videoNativePeek &&
          document.documentElement.dataset.buiVideoNative !== 'true'
        ) {
          tagVideoDomStructure(document);
          syncUpPanelResizeObserver();
        }
      });
    };

    const syncFullscreenNow = () => {
      if (!videoActive) return;
      bridge.setState({ isFullscreen: isPlayerFullscreen(document) });
      if (!videoNativePeek) {
        syncVideoHeaderClearance(document);
      }
    };

    const scheduleFullscreenSync = () => {
      if (!videoActive || fsRafId !== null) return;
      fsRafId = window.requestAnimationFrame(() => {
        fsRafId = null;
        syncFullscreenNow();
      });
    };

    const domObserver = new MutationObserver((records) => {
      let needsScreenSync = false;
      let needsTagSync = false;

      for (const rec of records) {
        if (rec.type === 'attributes') {
          if (
            rec.attributeName === 'data-screen' ||
            rec.target === document.body ||
            rec.target === document.documentElement ||
            (rec.target instanceof Element &&
              PLAYER_SCREEN_RE.test(`${rec.target.id} ${String(rec.target.className)}`))
          ) {
            needsScreenSync = true;
          }
          continue;
        }

        if (rec.type === 'childList') {
          if (
            rec.target instanceof Element &&
            rec.target.closest('#bilibili-player, .bpx-player-container')
          ) {
            continue;
          }
          needsTagSync = true;
        }
      }

      if (needsScreenSync) scheduleFullscreenSync();
      if (needsTagSync && !videoNativePeek) scheduleTag();
    });

    const scheduleCommentsShadowPass = (commentsHost: Element, includeDelayed = true) => {
      if (commentsRafId !== null) {
        window.cancelAnimationFrame(commentsRafId);
      }
      commentsRafId = window.requestAnimationFrame(() => {
        commentsRafId = null;
        if (
          videoActive &&
          !videoNativePeek &&
          document.documentElement.dataset.buiVideoNative !== 'true'
        ) {
          injectCommentsShadowSubtree(commentsHost, document, COMMENTS_SHADOW_STYLE_ATTR);
        }
      });
      if (!includeDelayed) return;
      if (commentsShadowTimer !== null) {
        window.clearTimeout(commentsShadowTimer);
      }
      if (commentsShadowLateTimer !== null) {
        window.clearTimeout(commentsShadowLateTimer);
      }
      commentsShadowTimer = window.setTimeout(() => {
        commentsShadowTimer = null;
        if (
          videoActive &&
          !videoNativePeek &&
          document.documentElement.dataset.buiVideoNative !== 'true'
        ) {
          injectCommentsShadowSubtree(commentsHost, document, COMMENTS_SHADOW_STYLE_ATTR);
        }
      }, 80);
      commentsShadowLateTimer = window.setTimeout(() => {
        commentsShadowLateTimer = null;
        if (
          videoActive &&
          !videoNativePeek &&
          document.documentElement.dataset.buiVideoNative !== 'true'
        ) {
          injectCommentsShadowSubtree(commentsHost, document, COMMENTS_SHADOW_STYLE_ATTR);
        }
      }, 260);
    };

    const onCommentsInteraction = (e: Event) => {
      if (!videoActive || videoNativePeek) return;
      const commentsHost = findCommentsHostInComposedPath(e);
      if (!commentsHost) return;
      scheduleCommentsShadowPass(commentsHost, true);
    };

    const onCommentsPointerOver = (e: Event) => {
      if (!videoActive || videoNativePeek) return;
      const now = Date.now();
      if (now - lastCommentsHoverAt < COMMENTS_HOVER_THROTTLE_MS) return;
      const commentsHost = findNearestCommentShadowHostInComposedPath(e);
      if (!commentsHost) return;
      lastCommentsHoverAt = now;
      scheduleCommentsShadowPass(commentsHost, false);
    };

    const connectObserver = () => {
      if (observerConnected || !document.body) return;
      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'data-screen'],
      });
      document.addEventListener('click', onCommentsInteraction, true);
      document.addEventListener('focusin', onCommentsInteraction, true);
      document.addEventListener('pointerover', onCommentsPointerOver, true);
      observerConnected = true;
    };

    const disconnectObserver = () => {
      if (observerConnected) {
        domObserver.disconnect();
        document.removeEventListener('click', onCommentsInteraction, true);
        document.removeEventListener('focusin', onCommentsInteraction, true);
        document.removeEventListener('pointerover', onCommentsPointerOver, true);
        observerConnected = false;
      }
      cancelPendingVideoWork();
      disconnectUpPanelObserver();
      if (fsRafId !== null) {
        window.cancelAnimationFrame(fsRafId);
        fsRafId = null;
      }
    };

    const handleActiveChange = (active: boolean, peek: boolean, autoWidescreen: boolean) => {
      const turnedOnNow = !prevAutoWideSetting && autoWidescreen;
      prevAutoWideSetting = autoWidescreen;
      videoActive = active;
      videoNativePeek = peek;
      autoWidescreenEnabled = autoWidescreen;

      if (!active || peek) {
        clearAutoWideTimer();
        cancelPendingVideoWork();
        disconnectUpPanelObserver();
      } else {
        scheduleTag();
        scheduleAutoWidescreenCheck(turnedOnNow);
      }
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-video-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      isolateEvents: true,
      onMount(container, shadow) {
        return bridge.mountRoot(
          container,
          shadow,
          (state, updateShadowTokens) => (
            <VideoOverlay
              currentUrl={state.currentUrl}
              isFullscreen={state.isFullscreen}
              systemPrefersDark={state.systemPrefersDark}
              updateShadowTokens={updateShadowTokens}
              onActiveChange={handleActiveChange}
            />
          ),
          buildShadowTokenCss(store.settings.value, bridge.getState().systemPrefersDark),
        );
      },
      onRemove(root) {
        root?.unmount();
      },
    });
    if (ctx.isInvalid) return;

    const syncMount = () => {
      const route = isPageEnabled(bridge.getState().currentUrl, store.settings.value);
      const shouldMount = route.pageId === 'video' && route.active;
      if (shouldMount) {
        connectObserver();
        if (!mounted) {
          ui.mount();
          mounted = true;
        }
        syncFullscreenNow();
      } else {
        videoActive = false;
        videoNativePeek = false;
        appliedAutoWideKey = '';
        clearAutoWideTimer();
        disconnectObserver();
        if (mounted) {
          ui.remove();
          mounted = false;
          untagVideoDomStructure(document);
        }
      }
    };

    const unsubSettings = store.subscribe(syncMount);
    syncMount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      bridge.setState({ currentUrl: newUrl.href });
      syncMount();
      syncFullscreenNow();
      scheduleTag();
      scheduleAutoWidescreenCheck(false);
    });

    ctx.addEventListener(document, 'fullscreenchange', syncFullscreenNow);

    const onMediaChange = (e: MediaQueryListEvent) => {
      bridge.setState({ systemPrefersDark: e.matches });
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      videoActive = false;
      unsubSettings();
      clearAutoWideTimer();
      disconnectObserver();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (mounted) {
        ui.remove();
        mounted = false;
        untagVideoDomStructure(document);
      }
    });
  },
});
