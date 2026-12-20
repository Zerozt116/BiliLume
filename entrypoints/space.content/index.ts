import { createApp, h, reactive } from 'vue';
import {
  extractBvidFromUrl,
  tagSpaceDomStructure,
  untagSpaceDomStructure,
} from '../../src/adapters/space/space-adapter';
import { useSettingsStore } from '../../src/stores/settings';
import type { BgProxyRequest, BgProxyResponse, VideoPreviewData } from '../../src/utils/bg-proxy';
import SpaceOverlay from './SpaceOverlay.vue';
import './style.css';

export default defineContentScript({
  matches: ['*://space.bilibili.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { ready } = useSettingsStore();
    await ready();

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const state = reactive({
      currentUrl: window.location.href,
      systemPrefersDark: mediaQuery.matches,
    });

    let spaceActive = false;
    let spaceNativePeek = false;
    let hoverPreviewEnabled = true;

    // Delegated hover preview state for Space video cards
    const previewCache = new Map<string, VideoPreviewData>();
    let hoverTimer: number | null = null;
    let hoveredCard: HTMLElement | null = null;
    let activeVideoEl: HTMLVideoElement | null = null;
    let activeBarEl: HTMLDivElement | null = null;
    let previewSessionId = 0;

    function stopSpacePreview() {
      previewSessionId++;
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      if (activeVideoEl) {
        try {
          activeVideoEl.pause();
          activeVideoEl.removeAttribute('src');
          activeVideoEl.load();
        } catch {
          // ignore
        }
        activeVideoEl.remove();
        activeVideoEl = null;
      }
      if (activeBarEl) {
        activeBarEl.remove();
        activeBarEl = null;
      }
      hoveredCard = null;
    }

    async function fetchPreview(bvid: string): Promise<VideoPreviewData | null> {
      const hit = previewCache.get(bvid);
      if (hit) return hit;
      try {
        const req: BgProxyRequest = { type: 'bui:video-preview', bvid };
        const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
        if (res && res.ok && 'url' in res.data) {
          previewCache.set(bvid, res.data);
          return res.data;
        }
      } catch {
        // ignore
      }
      return null;
    }

    async function startCardPreview(card: HTMLElement) {
      if (!spaceActive || spaceNativePeek || !hoverPreviewEnabled) return;
      const anchor = card.querySelector<HTMLAnchorElement>('a[href*="/video/BV"]');
      const bvid = anchor ? extractBvidFromUrl(anchor.getAttribute('href') ?? '') : null;
      if (!bvid) return;

      const coverBox =
        card.querySelector<HTMLElement>(
          '.bili-video-card__cover, .bili-video-card__image, a.cover',
        ) ?? anchor;
      if (!coverBox) return;
      // Do not double-mount if Bilibili already mounted its own inline preview <video>
      if (coverBox.querySelector('video:not(.bui-space-preview-video)')) return;

      const session = ++previewSessionId;
      const data = await fetchPreview(bvid);
      if (session !== previewSessionId || hoveredCard !== card || !data?.url) return;

      const urls = [data.url, ...data.backupUrls];
      let urlIdx = 0;

      const video = document.createElement('video');
      video.className = 'bui-space-preview-video';
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      video.loop = true;
      video.preload = 'auto';
      video.src = urls[0] ?? '';

      const bar = document.createElement('div');
      bar.className = 'bui-space-preview-bar';
      const fill = document.createElement('div');
      fill.className = 'bui-space-preview-fill';
      bar.appendChild(fill);

      video.addEventListener('playing', () => {
        video.classList.add('is-playing');
      });
      video.addEventListener('timeupdate', () => {
        if (video.duration && Number.isFinite(video.duration) && video.duration > 0) {
          const pct = Math.min(100, Math.max(0, (video.currentTime / video.duration) * 100));
          fill.style.width = `${pct}%`;
        }
      });
      video.addEventListener('error', () => {
        if (urlIdx + 1 < urls.length) {
          urlIdx += 1;
          video.src = urls[urlIdx] ?? '';
          void video.play().catch(() => {});
        } else {
          stopSpacePreview();
        }
      });

      coverBox.appendChild(video);
      coverBox.appendChild(bar);
      activeVideoEl = video;
      activeBarEl = bar;

      void video.play().catch(() => {
        stopSpacePreview();
      });
    }

    function onDocumentMouseOver(e: MouseEvent) {
      if (!spaceActive || spaceNativePeek || !hoverPreviewEnabled) return;
      const target = e.target instanceof Element ? e.target : null;
      const card = target?.closest<HTMLElement>('.bili-video-card, .small-item') ?? null;
      if (!card || card === hoveredCard) return;

      stopSpacePreview();
      hoveredCard = card;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = null;
        if (hoveredCard === card) {
          void startCardPreview(card);
        }
      }, 320);
    }

    function onDocumentMouseOut(e: MouseEvent) {
      if (!hoveredCard) return;
      const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (related && hoveredCard.contains(related)) return;
      stopSpacePreview();
    }

    document.addEventListener('mouseover', onDocumentMouseOver, true);
    document.addEventListener('mouseout', onDocumentMouseOut, true);

    // Throttled MutationObserver to tag dynamically mounted Vue Space tabs & grids
    let rafId: number | null = null;
    const scheduleTag = () => {
      if (!spaceActive || spaceNativePeek || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (spaceActive && !spaceNativePeek) {
          tagSpaceDomStructure(document);
        }
      });
    };

    const domObserver = new MutationObserver(scheduleTag);
    if (document.body) {
      domObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-space-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      onMount(container, shadow) {
        const tokenStyle = document.createElement('style');
        tokenStyle.id = 'bui-space-shadow-tokens';
        shadow.appendChild(tokenStyle);

        const updateShadowTokens = (css: string) => {
          tokenStyle.textContent = css;
        };

        const app = createApp({
          render: () =>
            h(SpaceOverlay, {
              currentUrl: state.currentUrl,
              systemPrefersDark: state.systemPrefersDark,
              updateShadowTokens,
              onActiveChange(active: boolean, peek: boolean, hoverEnabled: boolean) {
                spaceActive = active;
                spaceNativePeek = peek;
                hoverPreviewEnabled = hoverEnabled;
                if (!active || peek || !hoverEnabled) {
                  stopSpacePreview();
                } else {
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
      stopSpacePreview();
      scheduleTag();
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      state.systemPrefersDark = e.matches;
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      stopSpacePreview();
      domObserver.disconnect();
      document.removeEventListener('mouseover', onDocumentMouseOver, true);
      document.removeEventListener('mouseout', onDocumentMouseOut, true);
      mediaQuery.removeEventListener('change', onMediaChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      untagSpaceDomStructure(document);
    });
  },
});
