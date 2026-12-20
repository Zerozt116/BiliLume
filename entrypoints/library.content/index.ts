import { createApp, h, reactive, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import { useSettingsStore } from '../../src/stores/settings';
import LibraryApp from './LibraryApp.vue';
import './style.css';

export default defineContentScript({
  matches: ['*://www.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready, settings } = useSettingsStore();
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
        let tokenStyle = shadow.getElementById(
          'bui-library-shadow-tokens',
        ) as HTMLStyleElement | null;
        if (!tokenStyle) {
          tokenStyle = document.createElement('style');
          tokenStyle.id = 'bui-library-shadow-tokens';
          shadow.appendChild(tokenStyle);
        }

        const updateShadowTokens = (css: string) => {
          if (tokenStyle) tokenStyle.textContent = css;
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

    let mounted = false;
    const stopWatch = watch(
      [() => state.currentUrl, settings],
      () => {
        const route = isPageEnabled(state.currentUrl, settings.value);
        const shouldMount = route.pageId === 'library' && route.active;
        if (shouldMount && !mounted) {
          ui.mount();
          mounted = true;
        } else if (!shouldMount && mounted) {
          ui.remove();
          mounted = false;
        }
      },
      { immediate: true, deep: true },
    );

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      stopWatch();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (mounted) {
        ui.remove();
        mounted = false;
      }
    });
  },
});
