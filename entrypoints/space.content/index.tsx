import { isPageEnabled } from '../../src/adapters/registry';
import {
  createSpaceMasterpieceDateHydrator,
  extractBvidFromUrl,
  tagSpaceDomStructure,
  untagSpaceDomStructure,
} from '../../src/adapters/space/space-adapter';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import type { BgProxyRequest, BgProxyResponse, VideoPreviewData } from '../../src/utils/bg-proxy';
import { createPreviewDataCache } from '../../src/utils/preview-cache';
import { createReactShadowBridge } from '../../src/utils/react-shadow-ui';
import SpaceOverlay from './SpaceOverlay';
import './style.css';

export default defineContentScript({
  matches: ['*://space.bilibili.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const store = useSettingsStore();
    void store.ready();
    if (ctx.isInvalid) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const bridge = createReactShadowBridge(
      {
        currentUrl: window.location.href,
        systemPrefersDark: mediaQuery.matches,
      },
      'bui-space-shadow-tokens',
    );

    let spaceActive = false;
    let spaceNativePeek = false;
    let hoverPreviewEnabled = true;

    const previewCache = createPreviewDataCache();
    let hoverTimer: number | null = null;
    let hoveredCard: HTMLElement | null = null;
    let activeVideoEl: HTMLVideoElement | null = null;
    let activeBarEl: HTMLDivElement | null = null;
    let patchedAnchorEl: HTMLElement | null = null;
    let patchedAnchorPrevPosition = '';
    let previewSessionId = 0;
    let runtimeConnected = false;
    let mounted = false;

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
      if (patchedAnchorEl) {
        patchedAnchorEl.style.position = patchedAnchorPrevPosition;
        patchedAnchorEl = null;
        patchedAnchorPrevPosition = '';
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
      if (!spaceActive || spaceNativePeek || !hoverPreviewEnabled || !card.isConnected) return;
      const anchor = card.querySelector<HTMLAnchorElement>('a[href*="/video/BV"]');
      const bvid = anchor ? extractBvidFromUrl(anchor.getAttribute('href') ?? '') : null;
      if (!bvid) return;

      const coverBox =
        card.querySelector<HTMLElement>(
          '.bili-video-card__image--wrap, .bili-video-card__cover, .bili-video-card__image, a.cover',
        ) ?? anchor;
      if (!coverBox) return;
      if (coverBox.querySelector('video:not(.bui-space-preview-video)')) return;

      const session = ++previewSessionId;
      const data = await fetchPreview(bvid);
      if (
        session !== previewSessionId ||
        hoveredCard !== card ||
        !card.isConnected ||
        !data?.url
      ) {
        return;
      }

      const urls = [data.url, ...data.backupUrls].filter(Boolean);
      if (urls.length === 0) return;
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
        if (session !== previewSessionId || activeVideoEl !== video) return;
        if (urlIdx + 1 < urls.length) {
          urlIdx += 1;
          video.src = urls[urlIdx] ?? '';
          void video.play().catch(() => {});
        } else {
          previewCache.delete(bvid);
          stopSpacePreview();
        }
      });

      if (coverBox === anchor && !anchor.style.position) {
        patchedAnchorEl = anchor;
        patchedAnchorPrevPosition = anchor.style.position;
        anchor.style.position = 'relative';
      }
      coverBox.appendChild(video);
      coverBox.appendChild(bar);
      activeVideoEl = video;
      activeBarEl = bar;

      void video.play().catch(() => {
        if (session !== previewSessionId || activeVideoEl !== video) return;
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

    function onVisibilityChange() {
      if (document.hidden) {
        stopSpacePreview();
      }
    }

    const masterpieceDateHydrator = createSpaceMasterpieceDateHydrator({
      isActive: () =>
        spaceActive &&
        !spaceNativePeek &&
        document.documentElement.dataset.buiSpaceNative !== 'true',
      async fetchPubdate(bvid) {
        const req: BgProxyRequest = { type: 'bui:video-pubdate', bvid };
        const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
        if (res && res.ok && 'pubdate' in res.data && res.data.pubdate > 0) {
          return res.data.pubdate;
        }
        return null;
      },
    });

    function syncMasterpieceDates() {
      masterpieceDateHydrator.sync(document);
    }

    const TAG_THROTTLE_MS = 140;
    let rafId: number | null = null;
    let tagThrottleTimer: number | null = null;
    let lastTagAt = 0;

    const runTagPass = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (hoveredCard && !hoveredCard.isConnected) {
          stopSpacePreview();
        }
        if (
          spaceActive &&
          !spaceNativePeek &&
          document.documentElement.dataset.buiSpaceNative !== 'true'
        ) {
          lastTagAt = performance.now();
          tagSpaceDomStructure(document);
          syncMasterpieceDates();
        }
      });
    };

    const scheduleTag = (immediate = false) => {
      if (
        !spaceActive ||
        spaceNativePeek ||
        document.documentElement.dataset.buiSpaceNative === 'true'
      ) {
        return;
      }
      if (immediate) {
        if (tagThrottleTimer !== null) {
          window.clearTimeout(tagThrottleTimer);
          tagThrottleTimer = null;
        }
        runTagPass();
        return;
      }
      if (rafId !== null || tagThrottleTimer !== null) return;
      const elapsed = performance.now() - lastTagAt;
      if (elapsed >= TAG_THROTTLE_MS) {
        runTagPass();
      } else {
        tagThrottleTimer = window.setTimeout(() => {
          tagThrottleTimer = null;
          if (
            spaceActive &&
            !spaceNativePeek &&
            document.documentElement.dataset.buiSpaceNative !== 'true'
          ) {
            runTagPass();
          }
        }, TAG_THROTTLE_MS - elapsed);
      }
    };

    const isOwnSpaceMutationNode = (node: Node): boolean =>
      node instanceof Element &&
      (node.hasAttribute('data-bui-space-injected-date') ||
        node.classList.contains('bui-space-preview-video') ||
        node.classList.contains('bui-space-preview-bar') ||
        node.classList.contains('bui-space-preview-fill'));

    const domObserver = new MutationObserver((records) => {
      for (const rec of records) {
        if (isOwnSpaceMutationNode(rec.target)) continue;
        if (rec.type === 'childList') {
          const allOwn =
            (rec.addedNodes.length > 0 || rec.removedNodes.length > 0) &&
            Array.from(rec.addedNodes).every(isOwnSpaceMutationNode) &&
            Array.from(rec.removedNodes).every(isOwnSpaceMutationNode);
          if (allOwn) continue;
        }
        scheduleTag();
        return;
      }
    });

    const connectRuntime = () => {
      if (runtimeConnected) return;
      document.addEventListener('mouseover', onDocumentMouseOver, true);
      document.addEventListener('mouseout', onDocumentMouseOut, true);
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('blur', stopSpacePreview);
      if (document.body) {
        domObserver.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['class'],
        });
      }
      runtimeConnected = true;
    };

    const disconnectRuntime = () => {
      stopSpacePreview();
      if (runtimeConnected) {
        domObserver.disconnect();
        document.removeEventListener('mouseover', onDocumentMouseOver, true);
        document.removeEventListener('mouseout', onDocumentMouseOut, true);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('blur', stopSpacePreview);
        runtimeConnected = false;
      }
      if (tagThrottleTimer !== null) {
        window.clearTimeout(tagThrottleTimer);
        tagThrottleTimer = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleActiveChange = (active: boolean, peek: boolean, hoverEnabled: boolean) => {
      spaceActive = active;
      spaceNativePeek = peek;
      hoverPreviewEnabled = hoverEnabled;
      if (!active || peek) {
        disconnectRuntime();
      } else {
        if (!hoverEnabled) {
          stopSpacePreview();
        }
        connectRuntime();
        scheduleTag(true);
      }
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'bili-glass-space-overlay',
      position: 'overlay',
      zIndex: 2147482998,
      isolateEvents: true,
      onMount(container, shadow) {
        return bridge.mountRoot(
          container,
          shadow,
          (state, updateShadowTokens) => (
            <SpaceOverlay
              currentUrl={state.currentUrl}
              systemPrefersDark={state.systemPrefersDark}
              updateShadowTokens={updateShadowTokens}
              onActiveChange={handleActiveChange}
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

    const syncMount = () => {
      const route = isPageEnabled(bridge.getState().currentUrl, store.settings.value);
      const shouldMount = route.pageId === 'space' && route.active;
      if (shouldMount) {
        if (document.documentElement.dataset.buiSpaceNative !== 'true') {
          connectRuntime();
        } else {
          disconnectRuntime();
        }
        if (!mounted) {
          ui.mount();
          mounted = true;
        }
      } else {
        spaceActive = false;
        spaceNativePeek = false;
        disconnectRuntime();
        if (mounted) {
          ui.remove();
          mounted = false;
          untagSpaceDomStructure(document);
        }
      }
    };

    const unsubSettings = store.subscribe(syncMount);
    syncMount();

    ctx.addEventListener(window, 'wxt:locationchange', ({ newUrl }) => {
      bridge.setState({ currentUrl: newUrl.href });
      syncMount();
      stopSpacePreview();
      scheduleTag(true);
    });

    const onMediaChange = (e: MediaQueryListEvent) => {
      bridge.setState({ systemPrefersDark: e.matches });
    };
    mediaQuery.addEventListener('change', onMediaChange);

    ctx.onInvalidated(() => {
      spaceActive = false;
      spaceNativePeek = false;
      unsubSettings();
      disconnectRuntime();
      mediaQuery.removeEventListener('change', onMediaChange);
      if (mounted) {
        ui.remove();
        mounted = false;
        untagSpaceDomStructure(document);
      }
    });
  },
});
