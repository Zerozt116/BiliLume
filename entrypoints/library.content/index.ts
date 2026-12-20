import { createApp, h, reactive } from 'vue';
import { useSettingsStore } from '../../src/stores/settings';
import LibraryApp from './LibraryApp.vue';
import './style.css';

export default defineContentScript({
  matches: ['*://www.bilibili.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      systemPrefersDark: mediaQuery.matches,
    });

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-library',
      position: 'inline',
      anchor: 'body',
      append: 'first',
      isolateEvents: true,
      onMount(container, shadow) {
        const tokenStyle = document.createElement('style');
        tokenStyle.id = 'bui-library-shadow-tokens';
        shadow.appendChild(tokenStyle);

        const updateShadowTokens = (css: string) => {
          tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(LibraryApp, {
              currentUrl: state.currentUrl,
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

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      mediaQuery.removeEventListener('change', onMediaChange);
    });
  },
});
