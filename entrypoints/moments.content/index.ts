import { createApp, h, reactive, watch } from 'vue';
import {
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
    });

    let momentsActive = false;
    let momentsNativePeek = false;
    let commentsShadowTimer: number | null = null;
    let rafId: number | null = null;
    let observerConnected = false;
    let mounted = false;

    const scheduleTag = () => {
      if (!momentsActive || momentsNativePeek || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (momentsActive && !momentsNativePeek) {
          tagMomentsDomStructure(document);
          const label = readActiveMomentsTabLabel(document);
          if (label !== null) {
            state.nativeTabLabel = label;
          }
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

    const onCommentsInteraction = (e: Event) => {
      if (!momentsActive || momentsNativePeek) return;
      const commentsHost = findCommentsHostInComposedPath(e);
      if (!commentsHost) return;
      window.requestAnimationFrame(() => {
        if (momentsActive && !momentsNativePeek) {
          injectCommentsShadowSubtree(commentsHost, document, MOMENTS_COMMENTS_SHADOW_ATTR);
        }
      });
      if (commentsShadowTimer !== null) {
        window.clearTimeout(commentsShadowTimer);
      }
      commentsShadowTimer = window.setTimeout(() => {
        commentsShadowTimer = null;
        if (momentsActive && !momentsNativePeek) {
          injectCommentsShadowSubtree(commentsHost, document, MOMENTS_COMMENTS_SHADOW_ATTR);
        }
      }, 80);
    };

    const domObserver = new MutationObserver(scheduleTag);

    const connectRuntime = () => {
      if (observerConnected) return;
      if (document.body) {
        domObserver.observe(document.body, { childList: true, subtree: true });
      }
      document.addEventListener('click', onNativeTabClick, true);
      document.addEventListener('click', onCommentsInteraction, true);
      document.addEventListener('focusin', onCommentsInteraction, true);
      observerConnected = true;
    };

    const disconnectRuntime = () => {
      if (observerConnected) {
        domObserver.disconnect();
        document.removeEventListener('click', onNativeTabClick, true);
        document.removeEventListener('click', onCommentsInteraction, true);
        document.removeEventListener('focusin', onCommentsInteraction, true);
        observerConnected = false;
      }
      if (commentsShadowTimer !== null) {
        window.clearTimeout(commentsShadowTimer);
        commentsShadowTimer = null;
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
              updateShadowTokens,
              onActiveChange(active: boolean, peek: boolean) {
                momentsActive = active;
                momentsNativePeek = peek;
                if (active && !peek) {
                  scheduleTag();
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
      scheduleTag();
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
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
