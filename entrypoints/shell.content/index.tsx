import { syncDocumentTheme, useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import { isPlayerFullscreen } from '../../src/utils/dom';
import { createReactShadowBridge } from '../../src/utils/react-shadow-ui';
import App from './App';
import shellCss from './style.css?inline';

export default defineContentScript({
  matches: [
    '*://www.bilibili.com/*',
    '*://space.bilibili.com/*',
    '*://t.bilibili.com/*',
    '*://search.bilibili.com/*',
  ],
  runAt: 'document_end',
  cssInjectionMode: 'manual',
  async main(ctx) {
    const store = useSettingsStore({ includeWallpaper: true });
    void store.ready();
    if (ctx.isInvalid) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const bridge = createReactShadowBridge(
      {
        currentUrl: window.location.href,
        isFullscreen: isPlayerFullscreen(document),
        isNativePeek: document.documentElement.dataset.buiNativePeek === 'true',
        systemPrefersDark: mediaQuery.matches,
      },
      'bui-shadow-tokens',
    );

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-shell',
      position: 'overlay',
      zIndex: 2147483000,
      css: shellCss.replaceAll(':root', ':host'),
      isolateEvents: true,
      onMount(container, shadow) {
        return bridge.mountRoot(
          container,
          shadow,
          (state, updateShadowTokens) => (
            <App
              currentUrl={state.currentUrl}
              isFullscreen={state.isFullscreen}
              isNativePeek={state.isNativePeek}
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
    let fsRafId: number | null = null;

    const syncFullscreenNow = () => {
      bridge.setState({ isFullscreen: isPlayerFullscreen(document) });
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
      bridge.setState({
        isNativePeek: document.documentElement.dataset.buiNativePeek === 'true',
      });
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

    const syncShellMount = () => {
      const state = bridge.getState();
      const active = syncDocumentTheme(
        document,
        state.currentUrl,
        store.settings.value,
        store.localWallpaperDataUrl.value,
        state.systemPrefersDark,
      );
      if (active) {
        syncFullscreenNow();
        bridge.setState({
          isNativePeek: document.documentElement.dataset.buiNativePeek === 'true',
        });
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
    };

    const unsubSettings = store.subscribe(syncShellMount);
    syncShellMount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      bridge.setState({ currentUrl: newUrl.href });
      syncShellMount();
    });

    ctx.addEventListener(document, 'fullscreenchange', syncFullscreenNow);

    const onMediaChange = (e: MediaQueryListEvent) => {
      bridge.setState({ systemPrefersDark: e.matches });
      syncShellMount();
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      unsubSettings();
      mediaQuery.removeEventListener('change', onMediaChange);
      disconnectObservers();
      if (mounted) {
        ui.remove();
        mounted = false;
      }
    });
  },
});
