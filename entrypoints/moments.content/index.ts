import { createApp, h, reactive } from 'vue';
import {
  tagMomentsDomStructure,
  untagMomentsDomStructure,
} from '../../src/adapters/moments/moments-adapter';
import { useSettingsStore } from '../../src/stores/settings';
import MomentsOverlay from './MomentsOverlay.vue';
import './style.css';

export default defineContentScript({
  matches: ['*://t.bilibili.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      systemPrefersDark: mediaQuery.matches,
    });

    let momentsActive = false;
    let momentsNativePeek = false;
    let rafId: number | null = null;

    const scheduleTag = () => {
      if (!momentsActive || momentsNativePeek || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (momentsActive && !momentsNativePeek) {
          tagMomentsDomStructure(document);
        }
      });
    };

    const domObserver = new MutationObserver(scheduleTag);
    if (document.body) {
      domObserver.observe(document.body, { childList: true, subtree: true });
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-moments-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      onMount(container, shadow) {
        const tokenStyle = document.createElement('style');
        tokenStyle.id = 'bui-moments-shadow-tokens';
        shadow.appendChild(tokenStyle);

        const updateShadowTokens = (css: string) => {
          tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(MomentsOverlay, {
              currentUrl: state.currentUrl,
              systemPrefersDark: state.systemPrefersDark,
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

    ui.mount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      state.currentUrl = newUrl.href;
      scheduleTag();
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      domObserver.disconnect();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      untagMomentsDomStructure(document);
    });
  },
});
