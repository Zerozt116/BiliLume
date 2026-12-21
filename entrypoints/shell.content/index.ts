import { createApp, h, reactive, watch } from 'vue';
import { syncDocumentTheme, useSettingsStore } from '../../src/stores/settings';
import { isPlayerFullscreen } from '../../src/utils/dom';
import App from './App.vue';
import './style.css';

export default defineContentScript({
  matches: [
    '*://www.bilibili.com/*',
    '*://space.bilibili.com/*',
    '*://t.bilibili.com/*',
    '*://search.bilibili.com/*',
  ],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready, settings, localWallpaperDataUrl } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      isFullscreen: isPlayerFullscreen(document),
      isNativePeek: document.documentElement.dataset.buiNativePeek === 'true',
      systemPrefersDark: mediaQuery.matches,
    });

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-shell',
      position: 'overlay',
      zIndex: 2147483000,
      isolateEvents: true,
      onMount(container, shadow) {
        let tokenStyle = shadow.getElementById('bui-shadow-tokens') as HTMLStyleElement | null;
        if (!tokenStyle) {
          tokenStyle = document.createElement('style');
          tokenStyle.id = 'bui-shadow-tokens';
          shadow.appendChild(tokenStyle);
        }

        const updateShadowTokens = (css: string) => {
          if (tokenStyle) tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(App, {
              currentUrl: state.currentUrl,
              isFullscreen: state.isFullscreen,
              isNativePeek: state.isNativePeek,
              systemPrefersDark: state.systemPrefersDark,
              updateShadowTokens,
            }),
        });
        app.mount(container);
        return app;
      },
      onRemove(app) {
        app?.unmount();
      },
    });

    let mounted = false;
    let fsRafId: number | null = null;

    const syncFullscreenNow = () => {
      state.isFullscreen = isPlayerFullscreen(document);
    };

    const scheduleFullscreenSync = () => {
      if (fsRafId !== null) return;
      fsRafId = window.requestAnimationFrame(() => {
        fsRafId = null;
        syncFullscreenNow();
      });
    };

    const FULLSCREEN_NODE_RE = /(?:bpx-|player|fullscreen|webfullscreen|squirtle)/i;
    const fsObserver = new MutationObserver((records) => {
      for (const rec of records) {
        if (
          rec.attributeName === 'data-screen' ||
          rec.target === document.body ||
          rec.target === document.documentElement ||
          (rec.target instanceof Element &&
            FULLSCREEN_NODE_RE.test(`${rec.target.id} ${String(rec.target.className)}`))
        ) {
          scheduleFullscreenSync();
          return;
        }
      }
    });
    const peekObserver = new MutationObserver(() => {
      state.isNativePeek = document.documentElement.dataset.buiNativePeek === 'true';
    });

    const connectObservers = () => {
      if (document.body) {
        fsObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ['class', 'data-screen'],
          subtree: true,
        });
      }
      peekObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-bui-native-peek'],
      });
    };

    const disconnectObservers = () => {
      fsObserver.disconnect();
      peekObserver.disconnect();
      if (fsRafId !== null) {
        window.cancelAnimationFrame(fsRafId);
        fsRafId = null;
      }
    };

    const stopWatch = watch(
      [() => state.currentUrl, () => state.systemPrefersDark, settings, localWallpaperDataUrl],
      () => {
        const active = syncDocumentTheme(
          document,
          state.currentUrl,
          settings.value,
          localWallpaperDataUrl.value,
          state.systemPrefersDark,
        );
        if (active) {
          syncFullscreenNow();
          state.isNativePeek = document.documentElement.dataset.buiNativePeek === 'true';
          if (!mounted) {
            connectObservers();
            ui.mount();
            mounted = true;
          }
        } else {
          disconnectObservers();
          document.documentElement.removeAttribute('data-bui-fullscreen');
          if (mounted) {
            ui.remove();
            mounted = false;
          }
        }
      },
      { immediate: true, deep: true },
    );

    // SPA navigation across Isolated World via WXT built-in locationchange
    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
    });

    ctx.addEventListener(document, 'fullscreenchange', syncFullscreenNow);

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      stopWatch();
      mediaQuery.removeEventListener('change', onMediaChange);
      disconnectObservers();
      if (mounted) {
        ui.remove();
        mounted = false;
      }
    });
  },
});
