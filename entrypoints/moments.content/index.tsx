import {
  ensureMomentsStyleInjected,
  hasMomentsVideoTab,
  isMomentsDetailRoute,
  markMomentsReadyIfHydrated,
  MOMENTS_COMMENTS_SHADOW_ATTR,
  readActiveMomentsTabLabel,
  tagMomentsDomStructure,
  untagMomentsDomStructure,
} from '../../src/adapters/moments/moments-adapter';
import { isPageEnabled } from '../../src/adapters/registry';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import {
  findCommentsHostInComposedPath,
  findNearestCommentShadowHostInComposedPath,
  injectCommentsShadowSubtree,
} from '../../src/utils/comments-shadow';
import { createReactShadowBridge } from '../../src/utils/react-shadow-ui';
import MomentsOverlay from './MomentsOverlay';
import momentsOverlayCss from './style.css?inline';

export default defineContentScript({
  matches: ['*://t.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'manual',
  async main(ctx) {
    const store = useSettingsStore();
    void store.ready();
    if (ctx.isInvalid) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const bridge = createReactShadowBridge(
      {
        currentUrl: window.location.href,
        systemPrefersDark: mediaQuery.matches,
        nativeTabLabel: readActiveMomentsTabLabel(document),
        hasVideoTab: hasMomentsVideoTab(document),
        isDetailRoute: isMomentsDetailRoute(window.location.href),
      },
      'bui-moments-shadow-tokens',
    );

    let momentsActive = false;
    let momentsNativePeek = false;
    let pendingCommentsShadow = false;
    let commentsShadowTimer: number | null = null;
    let commentsShadowLateTimer: number | null = null;
    let popoverTagTimer: number | null = null;
    let lateHydrationTimer: number | null = null;
    let commentsRafId: number | null = null;
    let lastCommentsHoverAt = 0;
    let rafId: number | null = null;
    let observerConnected = false;
    let mounted = false;

    const COMMENTS_HOVER_THROTTLE_MS = 180;

    const scheduleTag = (includeCommentsShadow = true) => {
      if (includeCommentsShadow) {
        pendingCommentsShadow = true;
      }
      if (!momentsActive || momentsNativePeek || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (momentsActive && !momentsNativePeek) {
          const runCommentsShadow = pendingCommentsShadow;
          pendingCommentsShadow = false;
          tagMomentsDomStructure(document, { includeCommentsShadow: runCommentsShadow });
          const label = readActiveMomentsTabLabel(document);
          const curUrl = bridge.getState().currentUrl;
          bridge.setState({
            ...(label !== null ? { nativeTabLabel: label } : {}),
            hasVideoTab: hasMomentsVideoTab(document),
            isDetailRoute: isMomentsDetailRoute(curUrl),
          });
        }
      });
    };

    const onNativeTabClick = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const target = e.target instanceof Element ? e.target : null;
      const tab = target?.closest<HTMLElement>('.bili-dyn-list-tabs__item');
      if (!tab) return;
      const label = (tab.textContent ?? '').trim();
      if (label) {
        bridge.setState({ nativeTabLabel: label });
      }
    };

    const onPopoverTriggerInteraction = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const target = e.target instanceof Element ? e.target : null;
      const hasOpenPopover = document.querySelector('[data-bui-moments-popover="true"]') !== null;
      if (!hasOpenPopover && !target?.closest('.bili-dyn-publishing, .bili-dyn-item')) return;
      scheduleTag(false);
      if (popoverTagTimer !== null) {
        window.clearTimeout(popoverTagTimer);
      }
      popoverTagTimer = window.setTimeout(() => {
        popoverTagTimer = null;
        if (momentsActive && !momentsNativePeek) {
          scheduleTag(false);
        }
      }, 80);
    };

    const onPopoverEscape = (e: KeyboardEvent) => {
      if (!momentsActive || momentsNativePeek || e.key !== 'Escape') return;
      if (document.querySelector('[data-bui-moments-popover="true"]') === null) return;
      scheduleTag(false);
      if (popoverTagTimer !== null) {
        window.clearTimeout(popoverTagTimer);
      }
      popoverTagTimer = window.setTimeout(() => {
        popoverTagTimer = null;
        if (momentsActive && !momentsNativePeek) {
          scheduleTag(false);
        }
      }, 80);
    };

    const scheduleCommentsShadowPass = (commentsHost: Element, includeDelayed = true) => {
      if (commentsRafId !== null) {
        window.cancelAnimationFrame(commentsRafId);
      }
      commentsRafId = window.requestAnimationFrame(() => {
        commentsRafId = null;
        if (momentsActive && !momentsNativePeek) {
          injectCommentsShadowSubtree(commentsHost, document, MOMENTS_COMMENTS_SHADOW_ATTR);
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
        if (momentsActive && !momentsNativePeek) {
          injectCommentsShadowSubtree(commentsHost, document, MOMENTS_COMMENTS_SHADOW_ATTR);
        }
      }, 80);
      commentsShadowLateTimer = window.setTimeout(() => {
        commentsShadowLateTimer = null;
        if (momentsActive && !momentsNativePeek) {
          injectCommentsShadowSubtree(commentsHost, document, MOMENTS_COMMENTS_SHADOW_ATTR);
        }
      }, 260);
    };

    const onCommentsInteraction = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const commentsHost = findCommentsHostInComposedPath(e);
      if (!commentsHost) return;
      scheduleCommentsShadowPass(commentsHost, true);
    };

    const onCommentsPointerOver = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const now = Date.now();
      if (now - lastCommentsHoverAt < COMMENTS_HOVER_THROTTLE_MS) return;
      const commentsHost = findNearestCommentShadowHostInComposedPath(e);
      if (!commentsHost) return;
      lastCommentsHoverAt = now;
      scheduleCommentsShadowPass(commentsHost, false);
    };

    const domObserver = new MutationObserver((records) => {
      let needsTag = false;
      let needsCommentsShadow = false;

      for (const rec of records) {
        if (
          rec.target instanceof Element &&
          rec.target.closest('[contenteditable], .bili-rich-textarea')
        ) {
          continue;
        }
        needsTag = true;
        if (rec.target instanceof Element && rec.target.closest('bili-comments')) {
          needsCommentsShadow = true;
          continue;
        }
        for (const node of Array.from(rec.addedNodes)) {
          if (
            node instanceof Element &&
            (node.tagName.toLowerCase() === 'bili-comments' || node.querySelector('bili-comments'))
          ) {
            needsCommentsShadow = true;
            break;
          }
        }
      }

      if (needsTag) {
        scheduleTag(needsCommentsShadow);
      }
    });

    const connectRuntime = () => {
      if (observerConnected) return;
      if (document.body) {
        domObserver.observe(document.body, { childList: true, subtree: true });
      }
      document.addEventListener('click', onNativeTabClick, true);
      document.addEventListener('click', onPopoverTriggerInteraction, true);
      document.addEventListener('focusin', onPopoverTriggerInteraction, true);
      document.addEventListener('keydown', onPopoverEscape, true);
      document.addEventListener('click', onCommentsInteraction, true);
      document.addEventListener('focusin', onCommentsInteraction, true);
      document.addEventListener('pointerover', onCommentsPointerOver, true);
      if (lateHydrationTimer !== null) {
        window.clearTimeout(lateHydrationTimer);
      }
      lateHydrationTimer = window.setTimeout(() => {
        lateHydrationTimer = null;
        scheduleTag(false);
      }, 400);
      observerConnected = true;
    };

    const disconnectRuntime = () => {
      if (observerConnected) {
        domObserver.disconnect();
        document.removeEventListener('click', onNativeTabClick, true);
        document.removeEventListener('click', onPopoverTriggerInteraction, true);
        document.removeEventListener('focusin', onPopoverTriggerInteraction, true);
        document.removeEventListener('keydown', onPopoverEscape, true);
        document.removeEventListener('click', onCommentsInteraction, true);
        document.removeEventListener('focusin', onCommentsInteraction, true);
        document.removeEventListener('pointerover', onCommentsPointerOver, true);
        observerConnected = false;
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
      if (popoverTagTimer !== null) {
        window.clearTimeout(popoverTagTimer);
        popoverTagTimer = null;
      }
      if (lateHydrationTimer !== null) {
        window.clearTimeout(lateHydrationTimer);
        lateHydrationTimer = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleActiveChange = (active: boolean, peek: boolean) => {
      momentsActive = active;
      momentsNativePeek = peek;
      if (!active || peek) {
        disconnectRuntime();
      } else {
        connectRuntime();
        scheduleTag(true);
      }
    };

    const initialRoute = isPageEnabled(bridge.getState().currentUrl, store.settings.value);
    if (
      initialRoute.pageId === 'moments' &&
      initialRoute.active &&
      document.documentElement.dataset.buiMomentsNative !== 'true'
    ) {
      momentsActive = true;
      ensureMomentsStyleInjected(document);
      tagMomentsDomStructure(document, { includeCommentsShadow: false });
      markMomentsReadyIfHydrated(document);
      connectRuntime();
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-moments-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      css: momentsOverlayCss.replaceAll(':root', ':host'),
      isolateEvents: true,
      onMount(container, shadow) {
        return bridge.mountRoot(
          container,
          shadow,
          (state, updateShadowTokens) => (
            <MomentsOverlay
              currentUrl={state.currentUrl}
              systemPrefersDark={state.systemPrefersDark}
              nativeTabLabel={state.nativeTabLabel}
              hasVideoTab={state.hasVideoTab}
              isDetailRoute={state.isDetailRoute}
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
      const shouldMount = route.pageId === 'moments' && route.active;
      if (shouldMount) {
        if (document.documentElement.dataset.buiMomentsNative !== 'true') {
          momentsActive = true;
          momentsNativePeek = false;
          ensureMomentsStyleInjected(document);
          tagMomentsDomStructure(document, { includeCommentsShadow: false });
          markMomentsReadyIfHydrated(document, true);
          connectRuntime();
        } else {
          momentsNativePeek = true;
          disconnectRuntime();
        }
        if (!mounted) {
          ui.mount();
          mounted = true;
        }
      } else {
        momentsActive = false;
        momentsNativePeek = false;
        disconnectRuntime();
        if (mounted) {
          ui.remove();
          mounted = false;
          untagMomentsDomStructure(document);
        }
      }
    };

    const unsubSettings = store.subscribe(syncMount);
    syncMount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      bridge.setState({
        currentUrl: newUrl.href,
        isDetailRoute: isMomentsDetailRoute(newUrl.href),
      });
      syncMount();
      scheduleTag(true);
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      bridge.setState({ systemPrefersDark: e.matches });
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      momentsActive = false;
      unsubSettings();
      disconnectRuntime();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (mounted) {
        ui.remove();
        mounted = false;
        untagMomentsDomStructure(document);
      }
    });
  },
});
