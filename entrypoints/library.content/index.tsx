import { isPageEnabled } from '../../src/adapters/registry';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import { createReactShadowBridge } from '../../src/utils/react-shadow-ui';
import LibraryApp from './LibraryApp';
import './style.css';

export default defineContentScript({
  matches: ['*://www.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const store = useSettingsStore();
    await store.ready();
    if (ctx.isInvalid) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const bridge = createReactShadowBridge(
      {
        currentUrl: window.location.href,
        systemPrefersDark: mediaQuery.matches,
      },
      'bui-library-shadow-tokens',
    );

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-library',
      position: 'inline',
      anchor: 'body',
      append: 'first',
      isolateEvents: true,
      onMount(container, shadow) {
        return bridge.mountRoot(
          container,
          shadow,
          (state, updateShadowTokens) => (
            <LibraryApp
              currentUrl={state.currentUrl}
              systemPrefersDark={state.systemPrefersDark}
              updateShadowTokens={updateShadowTokens}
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

    let mounted = false;
    const syncMount = () => {
      const route = isPageEnabled(bridge.getState().currentUrl, store.settings.value);
      const shouldMount = route.pageId === 'library' && route.active;
      if (shouldMount && !mounted) {
        ui.mount();
        mounted = true;
      } else if (!shouldMount && mounted) {
        ui.remove();
        mounted = false;
      }
    };

    const unsubSettings = store.subscribe(syncMount);
    syncMount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      bridge.setState({ currentUrl: newUrl.href });
      syncMount();
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      bridge.setState({ systemPrefersDark: e.matches });
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      unsubSettings();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (mounted) {
        ui.remove();
        mounted = false;
      }
    });
  },
});
