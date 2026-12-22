import { createApp, h, reactive, watch } from 'vue';
import {
  hasMomentsVideoTab,
  isMomentsDetailRoute,
  MOMENTS_COMMENTS_SHADOW_ATTR,
  readActiveMomentsTabLabel,
  tagMomentsDomStructure,
  untagMomentsDomStructure,
} from '../../src/adapters/moments/moments-adapter';
import { isPageEnabled } from '../../src/adapters/registry';
import { useSettingsStore } from '../../src/stores/settings';
import {
  findCommentsHostInComposedPath,
  injectCommentsShadowSubtree,
} from '../../src/utils/comments-shadow';
import MomentsOverlay from './MomentsOverlay.vue';
import './style.css';

export default defineContentScript({
  matches: ['*://t.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready, settings } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      systemPrefersDark: mediaQuery.matches,
      nativeTabLabel: readActiveMomentsTabLabel(document),
      hasVideoTab: hasMomentsVideoTab(document),
      isDetailRoute: isMomentsDetailRoute(window.location.href),
    });

    let momentsActive = false;
    let momentsNativePeek = false;
    let pendingCommentsShadow = false;
    let commentsShadowTimer: number | null = null;
    let commentsShadowLateTimer: number | null = null;
    let popoverTagTimer: number | null = null;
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
          if (label !== null) {
            state.nativeTabLabel = label;
          }
          state.hasVideoTab = hasMomentsVideoTab(document);
          state.isDetailRoute = isMomentsDetailRoute(state.currentUrl);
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
        state.nativeTabLabel = label;
      }
    };

    const onPopoverTriggerInteraction = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target?.closest('.bili-dyn-publishing, .bili-dyn-item')) return;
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
      const commentsHost = findCommentsHostInComposedPath(e);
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
      document.addEventListener('click', onCommentsInteraction, true);
      document.addEventListener('focusin', onCommentsInteraction, true);
      document.addEventListener('pointerover', onCommentsPointerOver, true);
      observerConnected = true;
    };

    const disconnectRuntime = () => {
      if (observerConnected) {
        domObserver.disconnect();
        document.removeEventListener('click', onNativeTabClick, true);
        document.removeEventListener('click', onPopoverTriggerInteraction, true);
        document.removeEventListener('focusin', onPopoverTriggerInteraction, true);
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
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-moments-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      onMount(container, shadow) {
        let tokenStyle = shadow.getElementById(
          'bui-moments-shadow-tokens',
        ) as HTMLStyleElement | null;
        if (!tokenStyle) {
          tokenStyle = document.createElement('style');
          tokenStyle.id = 'bui-moments-shadow-tokens';
          shadow.appendChild(tokenStyle);
        }

        const updateShadowTokens = (css: string) => {
          if (tokenStyle) tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(MomentsOverlay, {
              currentUrl: state.currentUrl,
              systemPrefersDark: state.systemPrefersDark,
              nativeTabLabel: state.nativeTabLabel,
              hasVideoTab: state.hasVideoTab,
              isDetailRoute: state.isDetailRoute,
              updateShadowTokens,
              onActiveChange(active: boolean, peek: boolean) {
                momentsActive = active;
                momentsNativePeek = peek;
                if (active && !peek) {
                  scheduleTag(true);
                }
              },
            }),
        });
        app.mount(container);
        return app;
      },
      onRemove(app) {
        app?.unmount();
      },
    });

    const stopWatch = watch(
      [() => state.currentUrl, settings],
      () => {
        const route = isPageEnabled(state.currentUrl, settings.value);
        const shouldMount = route.pageId === 'moments' && route.active;
        if (shouldMount) {
          connectRuntime();
          if (!mounted) {
            ui.mount();
            mounted = true;
          }
        } else {
          momentsActive = false;
          disconnectRuntime();
          if (mounted) {
            ui.remove();
            mounted = false;
            untagMomentsDomStructure(document);
          }
        }
      },
      { immediate: true, deep: true },
    );

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
      state.isDetailRoute = isMomentsDetailRoute(newUrl.href);
      scheduleTag(true);
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      momentsActive = false;
      stopWatch();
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
