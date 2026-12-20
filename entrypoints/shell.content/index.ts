import { createApp, h, reactive } from 'vue';
import { useSettingsStore } from '../../src/stores/settings';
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
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      isFullscreen: isPlayerFullscreen(document),
      systemPrefersDark: mediaQuery.matches,
    });

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-shell',
      position: 'overlay',
      zIndex: 2147483000,
      isolateEvents: true,
      onMount(container, shadow) {
        const tokenStyle = document.createElement('style');
        tokenStyle.id = 'bui-shadow-tokens';
        shadow.appendChild(tokenStyle);

        const updateShadowTokens = (css: string) => {
          tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(App, {
              currentUrl: state.currentUrl,
              isFullscreen: state.isFullscreen,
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

    ui.mount();

    // SPA navigation across Isolated World via WXT built-in locationchange
    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
    });

    const syncFullscreen = () => {
      state.isFullscreen = isPlayerFullscreen(document);
    };

    ctx.addEventListener(document, 'fullscreenchange', syncFullscreen);

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    // Watch Bilibili web-fullscreen class mutations
    const fsObserver = new MutationObserver(syncFullscreen);
    if (document.body) {
      fsObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'data-screen'],
        subtree: true,
      });
    }

    ctx.onInvalidated(() => {
      mediaQuery.removeEventListener('change', onMediaChange);
      fsObserver.disconnect();
    });
  },
});
