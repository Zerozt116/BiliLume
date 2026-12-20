import { createApp, h, reactive } from 'vue';
import {
  extractVideoIdentityKey,
  tagVideoDomStructure,
  tryTriggerAutoWidescreen,
  untagVideoDomStructure,
} from '../../src/adapters/video/video-adapter';
import { useSettingsStore } from '../../src/stores/settings';
import { isPlayerFullscreen } from '../../src/utils/dom';
import VideoOverlay from './VideoOverlay.vue';
import './style.css';

const AUTO_WIDE_MAX_ATTEMPTS = 16;
const AUTO_WIDE_INTERVAL_MS = 300;

export default defineContentScript({
  matches: ['*://www.bilibili.com/*'],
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

    let videoActive = false;
    let videoNativePeek = false;
    let autoWidescreenEnabled = false;
    let prevAutoWideSetting = false;
    let appliedAutoWideKey = '';
    let autoWideTimer: number | null = null;
    let rafId: number | null = null;

    function clearAutoWideTimer() {
      if (autoWideTimer !== null) {
        window.clearTimeout(autoWideTimer);
        autoWideTimer = null;
      }
    }

    function scheduleAutoWidescreenCheck(forceCurrentVideo = false) {
      clearAutoWideTimer();
      if (!videoActive || videoNativePeek || !autoWidescreenEnabled) return;

      const key = extractVideoIdentityKey(state.currentUrl);
      if (!key) return;
      if (forceCurrentVideo) {
        appliedAutoWideKey = '';
      }
      if (appliedAutoWideKey === key) return;

      let attempts = 0;
      const runAttempt = () => {
        autoWideTimer = null;
        if (!videoActive || videoNativePeek || !autoWidescreenEnabled) return;
        const latestKey = extractVideoIdentityKey(state.currentUrl);
        if (!latestKey || latestKey !== key || appliedAutoWideKey === key) return;

        const res = tryTriggerAutoWidescreen(document);
        if (res === 'triggered' || res === 'already-wide') {
          appliedAutoWideKey = key;
          return;
        }
        attempts += 1;
        if (attempts < AUTO_WIDE_MAX_ATTEMPTS) {
          autoWideTimer = window.setTimeout(runAttempt, AUTO_WIDE_INTERVAL_MS);
        }
      };

      runAttempt();
    }

    const scheduleTag = () => {
      if (!videoActive || videoNativePeek || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (videoActive && !videoNativePeek) {
          tagVideoDomStructure(document);
        }
      });
    };

    const syncFullscreen = () => {
      state.isFullscreen = isPlayerFullscreen(document);
    };

    const domObserver = new MutationObserver(() => {
      syncFullscreen();
      scheduleTag();
    });
    if (document.body) {
      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'data-screen'],
      });
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-video-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      onMount(container, shadow) {
        const tokenStyle = document.createElement('style');
        tokenStyle.id = 'bui-video-shadow-tokens';
        shadow.appendChild(tokenStyle);

        const updateShadowTokens = (css: string) => {
          tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(VideoOverlay, {
              currentUrl: state.currentUrl,
              isFullscreen: state.isFullscreen,
              systemPrefersDark: state.systemPrefersDark,
              updateShadowTokens,
              onActiveChange(active: boolean, peek: boolean, autoWidescreen: boolean) {
                const turnedOnNow = !prevAutoWideSetting && autoWidescreen;
                prevAutoWideSetting = autoWidescreen;
                videoActive = active;
                videoNativePeek = peek;
                autoWidescreenEnabled = autoWidescreen;

                if (!active || peek) {
                  clearAutoWideTimer();
                } else {
                  scheduleTag();
                  scheduleAutoWidescreenCheck(turnedOnNow);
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
      syncFullscreen();
      scheduleTag();
      scheduleAutoWidescreenCheck(false);
    });

    ctx.addEventListener(document, 'fullscreenchange', syncFullscreen);

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      clearAutoWideTimer();
      domObserver.disconnect();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      untagVideoDomStructure(document);
    });
  },
});
