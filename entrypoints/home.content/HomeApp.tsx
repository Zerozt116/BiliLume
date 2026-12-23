import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DISMISSED_BVIDS_STORAGE_KEY,
  filterHomeCards,
  pushDismissedBvid,
  removeDismissedBvid,
  type HomeFeedPayload,
  type HomeTabId,
  type HomeVideoCard,
} from '../../src/adapters/home/feed';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon from '../../src/components/BuiIcon';
import {
  DirectionAwareTabs,
  TextureButton,
  TextureCard,
  type DirectionAwareTabItem,
} from '../../src/components/cult';
import { updateSettings, useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import type { BgProxyRequest, BgProxyResponse } from '../../src/utils/bg-proxy';
import { isEditableTarget } from '../../src/utils/dom';
import HomeFilterPanel from './components/HomeFilterPanel';
import VideoCard from './components/VideoCard';

export interface HomeAppProps {
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}

interface ToastState {
  message: string;
  undoBvid?: string;
  blockUpName?: string;
}

const FLOATING_REFRESH_SCROLL_Y = 320;

const HOME_TABS: ReadonlyArray<DirectionAwareTabItem<HomeTabId>> = [
  { id: 'recommend', label: '为你推荐', icon: 'sparkles' },
  { id: 'following', label: '正在关注', icon: 'users' },
  { id: 'popular', label: '热门', icon: 'flame' },
  { id: 'bangumi', label: '番剧', icon: 'film' },
];

function readCsrfCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)bili_jct=([^;]+)/);
  if (!match?.[1]) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

async function sendProxy<T>(
  req: BgProxyRequest,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok) return { ok: true, data: res.data as T };
    return { ok: false, error: res?.error || '请求失败' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function clearHomeNativePeekAttr() {
  const ownedPeek = document.documentElement.hasAttribute('data-bui-home-native');
  document.documentElement.removeAttribute('data-bui-home-native');
  if (ownedPeek) {
    document.documentElement.removeAttribute('data-bui-native-peek');
  }
}

export default function HomeApp({
  currentUrl,
  systemPrefersDark,
  updateShadowTokens,
}: HomeAppProps) {
  const { settings } = useSettings();
  const routeState = isPageEnabled(currentUrl, settings);
  const isHomeActive = routeState.pageId === 'home' && routeState.active;

  const [activeTab, setActiveTab] = useState<HomeTabId>('recommend');
  const [rawCards, setRawCards] = useState<HomeVideoCard[]>([]);
  const [loading, setLoading] = useState(() => isHomeActive);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [requiresLogin, setRequiresLogin] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [nativePeek, setNativePeekState] = useState(false);
  const [scrolledPastThreshold, setScrolledPastThreshold] = useState(false);
  const [dismissedBvids, setDismissedBvids] = useState<string[]>([]);
  const [watchLaterAdded, setWatchLaterAdded] = useState<Set<string>>(() => new Set());
  const [activePreviewId, setActivePreviewId] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const feedRequestSeqRef = useRef(0);
  const currentPageRef = useRef(1);
  const nextOffsetRef = useRef('');
  const loadingRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const hasMoreRef = useRef(true);
  const activeTabRef = useRef<HomeTabId>('recommend');
  const isHomeActiveRef = useRef(isHomeActive);
  const nativePeekRef = useRef(nativePeek);
  const toastTimerRef = useRef<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const floatingRefreshBtnRef = useRef<HTMLButtonElement | null>(null);
  const rawCardsLengthRef = useRef(0);
  const watchLaterPendingRef = useRef<Set<string>>(new Set());

  isHomeActiveRef.current = isHomeActive;
  nativePeekRef.current = nativePeek;
  activeTabRef.current = activeTab;
  rawCardsLengthRef.current = rawCards.length;

  const showFloatingRefresh = !nativePeek && scrolledPastThreshold;

  const dismissedSet = useMemo(() => new Set(dismissedBvids), [dismissedBvids]);
  const visibleCards = useMemo(
    () => filterHomeCards(rawCards, settings.features.homeFilters, dismissedSet),
    [rawCards, settings.features.homeFilters, dismissedSet],
  );

  const activeFilterCount =
    (settings.features.homeFilters.minViews > 0 ? 1 : 0) +
    (settings.features.homeFilters.minDurationSec > 0 ? 1 : 0) +
    settings.features.homeFilters.blockedKeywords.length +
    settings.features.homeFilters.blockedUpNames.length;

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  const saveDismissed = useCallback(async (list: string[]) => {
    setDismissedBvids(list);
    try {
      await browser.storage.local.set({ [DISMISSED_BVIDS_STORAGE_KEY]: list });
    } catch {
      // ignore
    }
  }, []);

  const fetchFeed = useCallback(
    async (mode: 'reset' | 'append', tabOverride?: HomeTabId) => {
      if (!isHomeActiveRef.current) return;
      const targetTab = tabOverride ?? activeTabRef.current;

      if (mode === 'reset') {
        loadingRef.current = true;
        loadingMoreRef.current = false;
        setLoading(true);
        setLoadingMore(false);
        setErrorMessage('');
        setRequiresLogin(false);
      } else {
        if (loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }

      const seq = ++feedRequestSeqRef.current;
      const reqPage = mode === 'reset' ? 1 : currentPageRef.current + 1;
      const reqOffset = mode === 'reset' ? '' : nextOffsetRef.current;

      let res: { ok: true; data: HomeFeedPayload } | { ok: false; error: string };
      try {
        res = await sendProxy<HomeFeedPayload>({
          type: 'bui:home-feed',
          tab: targetTab,
          page: reqPage,
          offset: reqOffset,
        });
      } catch (err) {
        res = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      if (seq !== feedRequestSeqRef.current) return;

      loadingRef.current = false;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);

      if (!res.ok) {
        setErrorMessage(res.error);
        if (rawCardsLengthRef.current > 0) {
          showToast({ message: `加载失败：${res.error}` });
        }
        return;
      }

      const payload = res.data;
      setRequiresLogin(Boolean(payload.requiresLogin));
      hasMoreRef.current = payload.hasMore;
      setHasMore(payload.hasMore);
      nextOffsetRef.current =
        payload.nextOffset !== undefined
          ? payload.nextOffset
          : mode === 'reset'
            ? ''
            : nextOffsetRef.current;
      currentPageRef.current = reqPage;

      if (mode === 'reset') {
        rawCardsLengthRef.current = payload.cards.length;
        setRawCards(payload.cards);
      } else {
        setRawCards((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const fresh = payload.cards.filter((c) => !seen.has(c.id));
          const next = [...prev, ...fresh];
          rawCardsLengthRef.current = next.length;
          return next;
        });
      }
    },
    [showToast],
  );

  const selectTab = useCallback(
    (tab: HomeTabId) => {
      if (activeTabRef.current === tab && rawCards.length > 0) return;
      feedRequestSeqRef.current += 1;
      activeTabRef.current = tab;
      rawCardsLengthRef.current = 0;
      setActiveTab(tab);
      setRawCards([]);
      void fetchFeed('reset', tab);
    },
    [fetchFeed, rawCards.length],
  );

  const refreshCurrentTab = useCallback(() => {
    if (loadingRef.current) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void fetchFeed('reset');
  }, [fetchFeed]);

  const setNativePeek = useCallback((val: boolean) => {
    nativePeekRef.current = val;
    setNativePeekState(val);
    if (val) {
      setScrolledPastThreshold(false);
      setActivePreviewId('');
      document.documentElement.dataset.buiHomeNative = 'true';
      document.documentElement.dataset.buiNativePeek = 'true';
    } else {
      clearHomeNativePeekAttr();
      setScrolledPastThreshold(window.scrollY > FLOATING_REFRESH_SCROLL_Y);
    }
  }, []);

  const handleToggleWatchLater = useCallback(
    async (card: HomeVideoCard) => {
      if (!card.bvid) return;
      if (watchLaterPendingRef.current.has(card.bvid)) return;
      const csrf = readCsrfCookie();
      if (!csrf) {
        showToast({ message: '请先登录 Bilibili 后再使用稍后再看' });
        return;
      }
      watchLaterPendingRef.current.add(card.bvid);
      try {
        const currentlyAdded = watchLaterAdded.has(card.bvid);
        const res = await sendProxy<{ added: boolean }>({
          type: 'bui:watchlater-toggle',
          bvid: card.bvid,
          add: !currentlyAdded,
          csrf,
        });
        if (!res.ok) {
          showToast({ message: `操作失败：${res.error}` });
          return;
        }
        setWatchLaterAdded((prev) => {
          const next = new Set(prev);
          if (res.data.added) {
            next.add(card.bvid);
          } else {
            next.delete(card.bvid);
          }
          return next;
        });
        showToast({ message: res.data.added ? '已加入稍后再看' : '已移出稍后再看' });
      } finally {
        watchLaterPendingRef.current.delete(card.bvid);
      }
    },
    [showToast, watchLaterAdded],
  );

  const handleDismiss = useCallback(
    (card: HomeVideoCard) => {
      if (!card.bvid) return;
      const next = pushDismissedBvid(dismissedBvids, card.bvid);
      void saveDismissed(next);
      showToast({
        message: '已隐藏该视频',
        undoBvid: card.bvid,
        blockUpName: card.authorName || undefined,
      });
    },
    [dismissedBvids, saveDismissed, showToast],
  );

  const undoDismiss = useCallback(() => {
    if (!toast?.undoBvid) return;
    const next = removeDismissedBvid(dismissedBvids, toast.undoBvid);
    void saveDismissed(next);
    setToast(null);
  }, [dismissedBvids, saveDismissed, toast]);

  const blockUpFromToast = useCallback(() => {
    const upName = toast?.blockUpName;
    if (!upName) return;
    void updateSettings((d) => {
      if (!d.features.homeFilters.blockedUpNames.includes(upName)) {
        d.features.homeFilters.blockedUpNames.push(upName);
      }
    });
    showToast({ message: `已屏蔽 UP 主：${upName}` });
  }, [showToast, toast]);

  const clearDismissed = useCallback(() => {
    void saveDismissed([]);
    showToast({ message: '已清空本地隐藏记录' });
  }, [saveDismissed, showToast]);

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (!isHomeActive) {
      feedRequestSeqRef.current += 1;
      loadingRef.current = false;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);
      setActivePreviewId('');
      setFilterOpen(false);
      setScrolledPastThreshold(false);
      setNativePeek(false);
      return;
    }
    if (rawCards.length === 0 && !loadingRef.current) {
      void fetchFeed('reset');
    }
  }, [isHomeActive, fetchFeed, setNativePeek]);

  useEffect(() => {
    if (!showFloatingRefresh) {
      floatingRefreshBtnRef.current?.blur();
    }
  }, [showFloatingRefresh]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !isHomeActive || nativePeek) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && isHomeActiveRef.current && !nativePeekRef.current) {
          void fetchFeed('append');
        }
      },
      { rootMargin: '420px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchFeed, isHomeActive, nativePeek, visibleCards.length]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await browser.storage.local.get(DISMISSED_BVIDS_STORAGE_KEY);
        if (Array.isArray(res[DISMISSED_BVIDS_STORAGE_KEY])) {
          setDismissedBvids(
            res[DISMISSED_BVIDS_STORAGE_KEY].filter((id): id is string => typeof id === 'string'),
          );
        }
      } catch {
        // ignore
      }
    })();

    const handleScroll = () => {
      if (!isHomeActiveRef.current || nativePeekRef.current) {
        setScrolledPastThreshold(false);
        return;
      }
      setScrolledPastThreshold(window.scrollY > FLOATING_REFRESH_SCROLL_Y);
    };

    const handleKeydown = (e: KeyboardEvent) => {
      if (!isHomeActiveRef.current || nativePeekRef.current) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        setFilterOpen((prev) => (prev ? false : prev));
        return;
      }
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.documentElement.dataset.buiDrawerOpen === 'true') return;
      if (e.key.toLowerCase() !== 'r') return;
      const composedTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
      if (isEditableTarget(composedTarget ?? null)) return;
      e.preventDefault();
      refreshCurrentTab();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) setActivePreviewId('');
    };
    const handleWindowBlur = () => {
      setActivePreviewId('');
    };

    handleScroll();
    window.addEventListener('keydown', handleKeydown, true);
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeydown, true);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      clearHomeNativePeekAttr();
    };
  }, [refreshCurrentTab]);

  if (!isHomeActive) return null;

  if (nativePeek) {
    return (
      <TextureButton
        variant="glass"
        size="pill"
        className="bui-native-return-btn"
        onClick={() => setNativePeek(false)}
      >
        <BuiIcon name="layout" size={15} />
        <span>返回 BiliLume 首页</span>
      </TextureButton>
    );
  }

  return (
    <main className="bui-home-wrap" aria-label="BiliLume 首页">
      <div className="bui-home-subbar">
        <DirectionAwareTabs
          tabs={HOME_TABS}
          activeId={activeTab}
          layoutId="bui-home-feed-tabs"
          ariaLabel="首页内容源"
          className="bui-home-pillbar"
          itemClassName="bui-tab-btn"
          onSelect={(id) => selectTab(id)}
        />

        <div className="bui-home-pillbar">
          <button
            type="button"
            className={`bui-tab-btn${filterOpen || activeFilterCount > 0 ? ' is-accent-soft' : ''}`}
            onClick={() => setFilterOpen((prev) => !prev)}
          >
            <BuiIcon name="filter" size={14} />
            <span>过滤</span>
            {activeFilterCount > 0 && <span className="bui-count-pill">{activeFilterCount}</span>}
          </button>

          <button
            type="button"
            className="bui-tab-btn"
            title="临时查看原版 B 站首页"
            onClick={() => setNativePeek(true)}
          >
            <BuiIcon name="layout" size={14} />
            <span>原版视图</span>
          </button>

          <button
            type="button"
            className="bui-tab-btn"
            title="换一换（快捷键 R）"
            onClick={refreshCurrentTab}
          >
            <BuiIcon name="refresh" size={14} className={loading ? 'bui-spin' : undefined} />
            <span>换一换</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {filterOpen && (
          <HomeFilterPanel
            filters={settings.features.homeFilters}
            dismissedCount={dismissedBvids.length}
            onClearDismissed={clearDismissed}
          />
        )}
      </AnimatePresence>

      {loading && visibleCards.length === 0 ? (
        <div className="bui-home-grid">
          {Array.from({ length: 12 }, (_, idx) => (
            <div key={idx} className="bui-vcard">
              <div className="bui-skel-box" />
              <div className="bui-card-body">
                <div className="bui-skel-line" />
                <div className="bui-skel-line short" />
              </div>
            </div>
          ))}
        </div>
      ) : requiresLogin ? (
        <TextureCard variant="glass" className="bui-state-box">
          <BuiIcon name="user" size={28} />
          <div style={{ fontWeight: 700, fontSize: 15 }}>登录后查看正在关注的 UP 主更新</div>
          <a
            className="bui-small-btn"
            href="https://passport.bilibili.com/login"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
          >
            前往登录 Bilibili
          </a>
        </TextureCard>
      ) : errorMessage && visibleCards.length === 0 ? (
        <TextureCard variant="glass" className="bui-state-box">
          <div style={{ fontWeight: 700, fontSize: 15 }}>内容加载受阻</div>
          <div style={{ fontSize: 12.5, color: 'var(--bui-text-2)' }}>{errorMessage}</div>
          <button
            type="button"
            className="bui-small-btn"
            onClick={() => {
              void fetchFeed('reset');
            }}
          >
            重新加载
          </button>
        </TextureCard>
      ) : !loading && rawCards.length > 0 && visibleCards.length === 0 ? (
        <TextureCard variant="glass" className="bui-state-box">
          <div style={{ fontWeight: 700, fontSize: 15 }}>当前加载内容已被过滤规则隐藏</div>
          <div style={{ fontSize: 12.5, color: 'var(--bui-text-2)' }}>
            可以调整过滤条件，或继续加载更多视频。
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="bui-ghost-btn"
              onClick={() => setFilterOpen(true)}
            >
              调整过滤
            </button>
            {hasMore && (
              <button
                type="button"
                className="bui-small-btn"
                onClick={() => {
                  void fetchFeed('append');
                }}
              >
                加载更多
              </button>
            )}
          </div>
        </TextureCard>
      ) : (
        <>
          <div className="bui-home-grid">
            {visibleCards.map((card) => (
              <VideoCard
                key={card.id}
                card={card}
                openInNewTab={settings.navigation.openVideoInNewTab}
                inWatchLater={Boolean(card.bvid && watchLaterAdded.has(card.bvid))}
                hoverPreviewEnabled={settings.features.homeHoverPreview}
                isPreviewActive={activePreviewId === card.id}
                onPreviewStart={(id) => setActivePreviewId(id)}
                onPreviewStop={(id) =>
                  setActivePreviewId((prev) => (prev === id ? '' : prev))
                }
                onToggleWatchLater={(c) => {
                  void handleToggleWatchLater(c);
                }}
                onDismiss={handleDismiss}
              />
            ))}
          </div>

          <div ref={sentinelRef} className="bui-loadmore-wrap">
            {hasMore ? (
              <button
                type="button"
                className="bui-ghost-btn"
                disabled={loadingMore}
                onClick={() => {
                  void fetchFeed('append');
                }}
              >
                <BuiIcon name="refresh" size={13} className={loadingMore ? 'bui-spin' : undefined} />
                <span>{loadingMore ? '正在加载更多...' : '加载更多'}</span>
              </button>
            ) : (
              <span style={{ fontSize: 12, color: 'var(--bui-text-3)' }}>已展示当前全部内容</span>
            )}
          </div>
        </>
      )}

      {/* Icon-only rounded square floating refresh button */}
      <button
        ref={floatingRefreshBtnRef}
        type="button"
        className={`bui-floating-refresh-btn${showFloatingRefresh ? ' is-visible' : ''}`}
        tabIndex={showFloatingRefresh ? 0 : -1}
        aria-hidden={!showFloatingRefresh}
        disabled={loading}
        aria-label="刷新推荐内容"
        title="刷新推荐内容并回到顶部（快捷键 R）"
        onClick={refreshCurrentTab}
      >
        <span className="bui-floating-refresh-icon">
          <BuiIcon name="refresh" size={18} className={loading ? 'bui-spin' : undefined} />
        </span>
      </button>

      {/* Spring Dismissal / WatchLater Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="bui-home-toast"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="bui-toast"
            role="status"
          >
            <span>{toast.message}</span>
            {toast.undoBvid && (
              <button type="button" className="bui-toast-act" onClick={undoDismiss}>
                撤销
              </button>
            )}
            {toast.blockUpName && (
              <button type="button" className="bui-toast-act" onClick={blockUpFromToast}>
                屏蔽 UP：{toast.blockUpName}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
