import {
  markMomentsReadyIfHydrated,
  tagMomentsDomStructure,
} from '../src/adapters/moments/moments-adapter';
import { resolveBiliPage } from '../src/adapters/registry';
import { mergeSettings } from '../src/stores/settings-schema';
import {
  isPromotedEarlyStyleNode,
  promoteEarlyStylesToHead,
  syncEarlyPageStyles,
} from '../src/theme/early-page-styles';
import {
  applyEarlyStateToDocument,
  readBestEarlySettings,
  readEarlyCookieFromDocument,
  serializeEarlyState,
  writeEarlyStatePersistence,
} from '../src/theme/early-state';
import { installShadowEditableKeyGuard } from '../src/utils/dom';

const SETTINGS_STORAGE_KEY = 'bui:settings-v1';
const MOMENTS_DCL_FAILSAFE_MS = 420;
const MOMENTS_MAX_FAILSAFE_MS = 900;

export default defineContentScript({
  matches: [
    '*://www.bilibili.com/*',
    '*://space.bilibili.com/*',
    '*://t.bilibili.com/*',
    '*://search.bilibili.com/*',
  ],
  runAt: 'document_start',
  main(ctx) {
    const uninstallKeyGuard = installShadowEditableKeyGuard(window);
    ctx.onInvalidated(() => {
      uninstallKeyGuard();
    });

    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    const best = readBestEarlySettings(document, window, prefersDark);
    const raw = best?.rawSnapshot ?? null;
    let expectedActive = applyEarlyStateToDocument(
      document,
      window.location.href,
      raw,
      prefersDark,
    );
    let expectedPageId = resolveBiliPage(window.location.href);
    let expectedTheme = document.documentElement.dataset.buiTheme || '';

    syncEarlyPageStyles(document, expectedPageId, expectedActive);
    promoteEarlyStylesToHead(document);

    let restoringAttrs = false;
    let windowLoaded = false;
    let observer: MutationObserver | null = null;
    let momentsDclTimer: number | null = null;
    let momentsMaxTimer: number | null = null;

    const disconnectObserver = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    };

    const clearMomentsTimers = () => {
      if (momentsDclTimer !== null) {
        window.clearTimeout(momentsDclTimer);
        momentsDclTimer = null;
      }
      if (momentsMaxTimer !== null) {
        window.clearTimeout(momentsMaxTimer);
        momentsMaxTimer = null;
      }
    };

    const isMomentsWaitingForReady = () =>
      expectedActive &&
      expectedPageId === 'moments' &&
      document.documentElement.dataset.buiMomentsNative !== 'true' &&
      document.documentElement.dataset.buiMomentsReady !== 'true';

    const tryRevealMoments = (force = false) => {
      if (!isMomentsWaitingForReady()) {
        clearMomentsTimers();
        if (windowLoaded) disconnectObserver();
        return;
      }
      if (markMomentsReadyIfHydrated(document, force)) {
        clearMomentsTimers();
        if (windowLoaded) disconnectObserver();
      }
    };

    const armMomentsMaxTimer = () => {
      if (!isMomentsWaitingForReady() || momentsMaxTimer !== null) return;
      momentsMaxTimer = window.setTimeout(() => {
        momentsMaxTimer = null;
        if (ctx.isInvalid) return;
        tryRevealMoments(true);
      }, MOMENTS_MAX_FAILSAFE_MS);
    };

    const armMomentsDclTimer = () => {
      if (!isMomentsWaitingForReady() || momentsDclTimer !== null) return;
      momentsDclTimer = window.setTimeout(() => {
        momentsDclTimer = null;
        if (ctx.isInvalid) return;
        tryRevealMoments(true);
      }, MOMENTS_DCL_FAILSAFE_MS);
    };

    armMomentsMaxTimer();

    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver((mutations) => {
        if (ctx.isInvalid) {
          clearMomentsTimers();
          disconnectObserver();
          return;
        }
        let sawHeadOrHtmlChildList = false;
        let sawAddedElement = false;
        let sawAttr = false;
        for (const mutation of mutations) {
          if (mutation.type === 'childList') {
            const added = Array.from(mutation.addedNodes);
            const removed = Array.from(mutation.removedNodes);
            if (
              added.every((node) => isPromotedEarlyStyleNode(node)) &&
              removed.every((node) => isPromotedEarlyStyleNode(node))
            ) {
              continue;
            }
            if (mutation.target === document.documentElement || mutation.target === document.head) {
              sawHeadOrHtmlChildList = true;
            }
            if (!sawAddedElement && added.some((node) => node instanceof Element)) {
              sawAddedElement = true;
            }
          } else if (mutation.type === 'attributes' && mutation.target === document.documentElement) {
            sawAttr = true;
          }
        }
        if (sawHeadOrHtmlChildList) {
          promoteEarlyStylesToHead(document);
        }
        if (sawAddedElement && isMomentsWaitingForReady()) {
          tryRevealMoments(false);
        }
        if (
          sawAttr &&
          !restoringAttrs &&
          expectedActive &&
          expectedPageId &&
          document.documentElement.dataset.buiNativePeek !== 'true'
        ) {
          restoringAttrs = true;
          try {
            const html = document.documentElement;
            if (html.dataset.buiActive !== 'true') {
              html.dataset.buiActive = 'true';
            }
            if (html.dataset.buiPage !== expectedPageId) {
              html.dataset.buiPage = expectedPageId;
            }
            if (expectedTheme && html.dataset.buiTheme !== expectedTheme) {
              html.dataset.buiTheme = expectedTheme;
            }
          } finally {
            restoringAttrs = false;
          }
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-bui-active', 'data-bui-page', 'data-bui-theme'],
      });
      ctx.addEventListener(window, 'load', () => {
        windowLoaded = true;
        if (!isMomentsWaitingForReady()) {
          disconnectObserver();
        }
      });
      ctx.onInvalidated(() => {
        clearMomentsTimers();
        disconnectObserver();
      });
    } else {
      ctx.onInvalidated(clearMomentsTimers);
    }

    ctx.addEventListener(document, 'DOMContentLoaded', () => {
      promoteEarlyStylesToHead(document);
      if (isMomentsWaitingForReady()) {
        tryRevealMoments(false);
        if (isMomentsWaitingForReady()) {
          armMomentsDclTimer();
        }
      } else if (
        expectedActive &&
        expectedPageId === 'moments' &&
        document.documentElement.dataset.buiMomentsNative !== 'true'
      ) {
        tagMomentsDomStructure(document, { includeCommentsShadow: false });
      }
    });

    // Pre-paint cross-subdomain reconciliation from browser.storage.local
    if (typeof browser !== 'undefined' && browser.storage?.local) {
      void browser.storage.local
        .get(SETTINGS_STORAGE_KEY)
        .then((res) => {
          if (ctx.isInvalid) return;
          const settings = mergeSettings(res?.[SETTINGS_STORAGE_KEY]);
          const fresh = serializeEarlyState(settings, prefersDark);
          const cookieMissing = !readEarlyCookieFromDocument(document);
          if (fresh !== raw || cookieMissing) {
            writeEarlyStatePersistence(document, window, settings, fresh);
          }
          expectedActive = applyEarlyStateToDocument(
            document,
            window.location.href,
            fresh,
            prefersDark,
          );
          expectedPageId = resolveBiliPage(window.location.href);
          expectedTheme = document.documentElement.dataset.buiTheme || '';
          syncEarlyPageStyles(document, expectedPageId, expectedActive);
          promoteEarlyStylesToHead(document);
          if (!isMomentsWaitingForReady()) {
            clearMomentsTimers();
            if (windowLoaded) disconnectObserver();
          } else {
            tryRevealMoments(false);
            armMomentsMaxTimer();
          }
        })
        .catch(() => {
          // ignore
        });
    }
  },
});
