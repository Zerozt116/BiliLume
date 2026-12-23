import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  filterLibraryCardsByKeyword,
  groupHistoryCardsByTime,
  readBiliCsrf,
  readBiliMid,
  resolveInitialLibraryTab,
  type FavoriteFolder,
  type HistoryCursor,
  type LibraryCard,
  type LibraryFavFoldersPayload,
  type LibraryFavItemsPayload,
  type LibraryHistoryPayload,
  type LibraryTabId,
  type LibraryWatchLaterPayload,
} from '../../src/adapters/library/library';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon from '../../src/components/BuiIcon';
import {
  DirectionAwareTabs,
  TextureButton,
  TextureCard,
  type DirectionAwareTabItem,
} from '../../src/components/cult';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import type { BgProxyRequest, BgProxyResponse } from '../../src/utils/bg-proxy';
import LibraryVideoCard from './components/LibraryVideoCard';

export interface LibraryAppProps {
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}

const LIBRARY_TABS: ReadonlyArray<DirectionAwareTabItem<LibraryTabId>> = [
  { id: 'history', label: '观看历史', icon: 'clock' },
  { id: 'favorites', label: '我的收藏夹', icon: 'library' },
  { id: 'watchlater', label: '稍后再看', icon: 'play' },
];

const LIBRARY_HOST_HIDE_STYLE_ID = 'bui-library-host-hide';
const LIBRARY_HOST_HIDE_CSS = `
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #app,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #i_cecream,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .bili-history,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .history-wrap,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .watch-later-list,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .palette-button-wrap {
  display: none !important;
}
`.trim();

function ensureLibraryHostHideStyle(active: boolean) {
  const existing = document.getElementById(LIBRARY_HOST_HIDE_STYLE_ID);
  if (!active) {
    existing?.remove();
    return;
  }
  if (!existing) {
    const style = document.createElement('style');
    style.id = LIBRARY_HOST_HIDE_STYLE_ID;
    style.textContent = LIBRARY_HOST_HIDE_CSS;
    (document.head || document.documentElement).appendChild(style);
  }
}

function clearLibraryNativePeekAttr() {
  const ownedPeek = document.documentElement.hasAttribute('data-bui-library-native');
  document.documentElement.removeAttribute('data-bui-library-native');
  if (ownedPeek) {
    document.documentElement.removeAttribute('data-bui-native-peek');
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

export default function LibraryApp({
  currentUrl,
  systemPrefersDark,
  updateShadowTokens,
}: LibraryAppProps) {
  const { settings } = useSettings();
  const routeState = isPageEnabled(currentUrl, settings);
  const isLibraryActive = routeState.pageId === 'library' && routeState.active;

  const [activeTab, setActiveTab] = useState<LibraryTabId>(() =>
    resolveInitialLibraryTab(currentUrl),
  );
  const [keyword, setKeyword] = useState('');
  const [nativePeek, setNativePeek] = useState(false);

  const [cards, setCards] = useState<LibraryCard[]>([]);
  const [folders, setFolders] = useState<FavoriteFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<number>(0);

  const [loading, setLoading] = useState(() => isLibraryActive);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [requiresLogin, setRequiresLogin] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [activePreviewId, setActivePreviewId] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const isMountedRef = useRef(true);
  const libRequestSeqRef = useRef(0);
  const historyCursorRef = useRef<HistoryCursor | undefined>(undefined);
  const currentPageRef = useRef(1);
  const loadingRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const hasMoreRef = useRef(false);
  const activeTabRef = useRef<LibraryTabId>(activeTab);
  const activeFolderIdRef = useRef<number>(activeFolderId);
  const foldersRef = useRef<FavoriteFolder[]>(folders);
  const cardsRef = useRef<LibraryCard[]>(cards);
  const keywordRef = useRef(keyword);
  const committedKeywordRef = useRef('');
  const isLibraryActiveRef = useRef(isLibraryActive);
  const nativePeekRef = useRef(nativePeek);
  const toastTimerRef = useRef<number | null>(null);
  const searchDebounceRef = useRef<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  activeTabRef.current = activeTab;
  activeFolderIdRef.current = activeFolderId;
  foldersRef.current = folders;
  cardsRef.current = cards;
  keywordRef.current = keyword;
  isLibraryActiveRef.current = isLibraryActive;
  nativePeekRef.current = nativePeek;

  const visibleCards = useMemo(() => {
    if (activeTab === 'watchlater') {
      return filterLibraryCardsByKeyword(cards, keyword);
    }
    return cards;
  }, [activeTab, cards, keyword]);

  const historyGroups = useMemo(() => {
    if (activeTab !== 'history' || keyword.trim().length > 0) return [];
    return groupHistoryCardsByTime(visibleCards);
  }, [activeTab, keyword, visibleCards]);

  const playAllHref =
    activeTab === 'favorites' && activeFolderId > 0
      ? `https://www.bilibili.com/list/ml${activeFolderId}`
      : activeTab === 'watchlater'
        ? 'https://www.bilibili.com/list/watchlater'
        : '';

  const removeActionTitle =
    activeTab === 'history'
      ? '删除此条观看历史'
      : activeTab === 'favorites'
        ? '移出当前收藏夹'
        : '移出稍后再看';

  const clearSearchDebounce = useCallback(() => {
    if (searchDebounceRef.current !== null) {
      window.clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    if (!isMountedRef.current) return;
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) {
        setToastMsg('');
      }
    }, 3200);
  }, []);

  const loadHistory = useCallback(
    async (mode: 'reset' | 'append', kwOverride?: string) => {
      if (mode === 'reset') {
        loadingRef.current = true;
        loadingMoreRef.current = false;
        historyCursorRef.current = undefined;
        currentPageRef.current = 1;
        hasMoreRef.current = true;
        setLoading(true);
        setLoadingMore(false);
        setErrorMessage('');
        setRequiresLogin(false);
        setHasMore(true);
      } else {
        if (loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }

      const seq = ++libRequestSeqRef.current;
      const kw =
        mode === 'reset'
          ? (kwOverride ?? keywordRef.current).trim()
          : committedKeywordRef.current;
      if (mode === 'reset') {
        committedKeywordRef.current = kw;
      }
      const pageToFetch = mode === 'reset' ? 1 : currentPageRef.current + 1;
      const res = await sendProxy<LibraryHistoryPayload>({
        type: 'bui:library-history',
        cursor: mode === 'reset' ? undefined : historyCursorRef.current,
        keyword: kw || undefined,
        page: kw ? pageToFetch : undefined,
      });
      if (seq !== libRequestSeqRef.current || !isMountedRef.current) return;

      loadingRef.current = false;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);

      if (!res.ok) {
        if (mode === 'append' && cardsRef.current.length > 0) {
          showToast(`加载更多失败：${res.error}`);
        } else {
          setErrorMessage(res.error);
        }
        return;
      }
      if (res.data.requiresLogin) {
        setRequiresLogin(true);
        setCards([]);
        hasMoreRef.current = false;
        setHasMore(false);
        return;
      }

      currentPageRef.current = pageToFetch;
      historyCursorRef.current = res.data.nextCursor;
      hasMoreRef.current = res.data.hasMore;
      setHasMore(res.data.hasMore);

      if (mode === 'reset') {
        setCards(res.data.cards);
      } else {
        setCards((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...res.data.cards.filter((c) => !seen.has(c.id))];
        });
      }
    },
    [showToast],
  );

  const loadFavoriteItems = useCallback(
    async (mode: 'reset' | 'append', folderIdOverride?: number, kwOverride?: string) => {
      const folderId = folderIdOverride ?? activeFolderIdRef.current;
      if (!folderId) return;
      if (mode === 'reset') {
        loadingRef.current = true;
        loadingMoreRef.current = false;
        currentPageRef.current = 1;
        hasMoreRef.current = true;
        setLoading(true);
        setLoadingMore(false);
        setErrorMessage('');
        setRequiresLogin(false);
        setHasMore(true);
      } else {
        if (loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }

      const seq = ++libRequestSeqRef.current;
      const kw =
        mode === 'reset'
          ? (kwOverride ?? keywordRef.current).trim()
          : committedKeywordRef.current;
      if (mode === 'reset') {
        committedKeywordRef.current = kw;
      }
      const pageToFetch = mode === 'reset' ? 1 : currentPageRef.current + 1;
      const res = await sendProxy<LibraryFavItemsPayload>({
        type: 'bui:library-fav-items',
        mediaId: folderId,
        page: pageToFetch,
        keyword: kw || undefined,
      });
      if (seq !== libRequestSeqRef.current || !isMountedRef.current) return;

      loadingRef.current = false;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);

      if (!res.ok) {
        if (mode === 'append' && cardsRef.current.length > 0) {
          showToast(`加载更多失败：${res.error}`);
        } else {
          setErrorMessage(res.error);
        }
        return;
      }
      if (res.data.requiresLogin) {
        setRequiresLogin(true);
        setCards([]);
        hasMoreRef.current = false;
        setHasMore(false);
        return;
      }

      currentPageRef.current = pageToFetch;
      hasMoreRef.current = res.data.hasMore;
      setHasMore(res.data.hasMore);

      if (mode === 'reset') {
        setCards(res.data.cards);
      } else {
        setCards((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...res.data.cards.filter((c) => !seen.has(c.id))];
        });
      }
    },
    [showToast],
  );

  const loadFavoritesInit = useCallback(async () => {
    loadingRef.current = true;
    loadingMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setErrorMessage('');
    setRequiresLogin(false);

    const seq = ++libRequestSeqRef.current;
    const folderRes = await sendProxy<LibraryFavFoldersPayload>({
      type: 'bui:library-fav-folders',
      authUid: readBiliMid(),
    });
    if (seq !== libRequestSeqRef.current || !isMountedRef.current) return;

    if (!folderRes.ok) {
      loadingRef.current = false;
      setLoading(false);
      setErrorMessage(folderRes.error);
      return;
    }
    if (folderRes.data.requiresLogin) {
      loadingRef.current = false;
      setLoading(false);
      setRequiresLogin(true);
      setFolders([]);
      setCards([]);
      return;
    }

    const nextFolders = folderRes.data.folders;
    foldersRef.current = nextFolders;
    setFolders(nextFolders);

    let targetFolder = activeFolderIdRef.current;
    if (!nextFolders.some((f) => f.id === targetFolder)) {
      targetFolder = nextFolders[0]?.id ?? 0;
      activeFolderIdRef.current = targetFolder;
      setActiveFolderId(targetFolder);
    }

    if (targetFolder > 0) {
      await loadFavoriteItems('reset', targetFolder);
    } else {
      loadingRef.current = false;
      setLoading(false);
      setCards([]);
      hasMoreRef.current = false;
      setHasMore(false);
    }
  }, [loadFavoriteItems]);

  const loadWatchLater = useCallback(async () => {
    loadingRef.current = true;
    loadingMoreRef.current = false;
    hasMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setErrorMessage('');
    setRequiresLogin(false);
    setHasMore(false);

    const seq = ++libRequestSeqRef.current;
    const res = await sendProxy<LibraryWatchLaterPayload>({ type: 'bui:library-watchlater' });
    if (seq !== libRequestSeqRef.current || !isMountedRef.current) return;
    loadingRef.current = false;
    setLoading(false);

    if (!res.ok) {
      setErrorMessage(res.error);
      return;
    }
    if (res.data.requiresLogin) {
      setRequiresLogin(true);
      setCards([]);
      return;
    }
    setCards(res.data.cards);
  }, []);

  const refreshActiveTab = useCallback(
    async (tabOverride?: LibraryTabId, kwOverride?: string) => {
      clearSearchDebounce();
      if (!isLibraryActiveRef.current) return;
      setActivePreviewId('');
      const tab = tabOverride ?? activeTabRef.current;
      if (tab === 'history') {
        await loadHistory('reset', kwOverride);
      } else if (tab === 'favorites') {
        if (foldersRef.current.length === 0) {
          await loadFavoritesInit();
        } else {
          await loadFavoriteItems('reset', undefined, kwOverride);
        }
      } else {
        await loadWatchLater();
      }
    },
    [clearSearchDebounce, loadFavoriteItems, loadFavoritesInit, loadHistory, loadWatchLater],
  );

  const loadMoreActiveTab = useCallback(() => {
    if (
      !isLibraryActiveRef.current ||
      nativePeekRef.current ||
      !hasMoreRef.current ||
      loadingMoreRef.current ||
      searchDebounceRef.current !== null
    ) {
      return;
    }
    if (activeTabRef.current === 'history') {
      void loadHistory('append');
    } else if (activeTabRef.current === 'favorites') {
      void loadFavoriteItems('append');
    }
  }, [loadFavoriteItems, loadHistory]);

  const selectTab = useCallback(
    (tab: LibraryTabId) => {
      if (activeTabRef.current === tab) return;
      clearSearchDebounce();
      libRequestSeqRef.current += 1;
      activeTabRef.current = tab;
      keywordRef.current = '';
      committedKeywordRef.current = '';
      setActiveTab(tab);
      setKeyword('');
      setCards([]);
      const nextPath =
        tab === 'history'
          ? '/history'
          : tab === 'favorites'
            ? '/history?tab=favorites'
            : '/watchlater/#/list';
      try {
        window.history.replaceState(null, '', nextPath);
      } catch {
        // ignore
      }
      void refreshActiveTab(tab, '');
    },
    [clearSearchDebounce, refreshActiveTab],
  );

  const selectFolder = useCallback(
    (folderId: number) => {
      if (activeFolderIdRef.current === folderId) return;
      clearSearchDebounce();
      libRequestSeqRef.current += 1;
      activeFolderIdRef.current = folderId;
      setActiveFolderId(folderId);
      setCards([]);
      void loadFavoriteItems('reset', folderId);
    },
    [clearSearchDebounce, loadFavoriteItems],
  );

  const onKeywordChange = (value: string) => {
    setKeyword(value);
    keywordRef.current = value;
    if (activeTabRef.current === 'watchlater') return;
    clearSearchDebounce();
    searchDebounceRef.current = window.setTimeout(() => {
      searchDebounceRef.current = null;
      void refreshActiveTab(undefined, value);
    }, 360);
  };

  const clearKeyword = () => {
    clearSearchDebounce();
    setKeyword('');
    keywordRef.current = '';
    if (activeTabRef.current !== 'watchlater') {
      void refreshActiveTab(undefined, '');
    }
  };

  const handleRemoveCard = useCallback(
    async (card: LibraryCard) => {
      const csrf = readBiliCsrf();
      if (!csrf) {
        showToast('请先登录 Bilibili 账号后再操作');
        return;
      }

      const targetTab = activeTabRef.current;
      const targetFolderId = activeFolderIdRef.current;

      let res: { ok: true; data: unknown } | { ok: false; error: string };
      if (targetTab === 'history') {
        res = await sendProxy<{ deleted: boolean }>({
          type: 'bui:library-history-delete',
          kid: `${card.business}_${card.oid}`,
          csrf,
        });
      } else if (targetTab === 'favorites') {
        res = await sendProxy<{ deleted: boolean }>({
          type: 'bui:library-fav-remove',
          mediaId: targetFolderId,
          resourceId: card.oid,
          resourceType: card.resourceType,
          csrf,
        });
      } else {
        res = await sendProxy<{ added: boolean }>({
          type: 'bui:watchlater-toggle',
          bvid: card.bvid,
          add: false,
          csrf,
        });
      }

      if (!isMountedRef.current) return;

      if (!res.ok) {
        showToast(`移除失败：${res.error}`);
        return;
      }

      if (
        activeTabRef.current === targetTab &&
        (targetTab !== 'favorites' || activeFolderIdRef.current === targetFolderId)
      ) {
        setCards((prev) => prev.filter((c) => c.id !== card.id));
      }
      if (targetTab === 'favorites') {
        setFolders((prev) =>
          prev.map((f) =>
            f.id === targetFolderId
              ? { ...f, mediaCount: Math.max(0, f.mediaCount - 1) }
              : f,
          ),
        );
      }
      showToast('已从列表移除');
    },
    [showToast],
  );

  const toggleNativePeek = () => {
    setNativePeek((prev) => {
      const next = !prev;
      nativePeekRef.current = next;
      if (next) {
        setActivePreviewId('');
        document.documentElement.dataset.buiLibraryNative = 'true';
        document.documentElement.dataset.buiNativePeek = 'true';
      } else {
        clearLibraryNativePeekAttr();
      }
      return next;
    });
  };

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (!isLibraryActive) return;
    const nextTab = resolveInitialLibraryTab(currentUrl);
    if (nextTab !== activeTabRef.current) {
      clearSearchDebounce();
      libRequestSeqRef.current += 1;
      activeTabRef.current = nextTab;
      keywordRef.current = '';
      committedKeywordRef.current = '';
      setActiveTab(nextTab);
      setKeyword('');
      setCards([]);
      setErrorMessage('');
      void refreshActiveTab(nextTab, '');
    }
  }, [clearSearchDebounce, currentUrl, isLibraryActive, refreshActiveTab]);

  useEffect(() => {
    ensureLibraryHostHideStyle(isLibraryActive);
    if (!isLibraryActive) {
      libRequestSeqRef.current += 1;
      loadingRef.current = false;
      loadingMoreRef.current = false;
      setLoading(false);
      setLoadingMore(false);
      clearSearchDebounce();
      setNativePeek(false);
      setActivePreviewId('');
      clearLibraryNativePeekAttr();
    } else {
      const initTab = resolveInitialLibraryTab(currentUrl);
      activeTabRef.current = initTab;
      setActiveTab(initTab);
      if (cards.length === 0 && !loadingRef.current) {
        void refreshActiveTab(initTab);
      }
    }
  }, [isLibraryActive]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !isLibraryActive || nativePeek) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreActiveTab();
        }
      },
      { rootMargin: '360px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLibraryActive, loadMoreActiveTab, nativePeek, visibleCards.length]);

  useEffect(() => {
    isMountedRef.current = true;
    const handleVisibilityChange = () => {
      if (document.hidden) setActivePreviewId('');
    };
    const handleWindowBlur = () => {
      setActivePreviewId('');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      isMountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      clearSearchDebounce();
      ensureLibraryHostHideStyle(false);
      clearLibraryNativePeekAttr();
    };
  }, [clearSearchDebounce]);

  if (!isLibraryActive) return null;

  return (
    <div>
      {nativePeek ? (
        <TextureButton
          variant="glass"
          size="pill"
          className="bui-native-return-btn"
          onClick={toggleNativePeek}
        >
          <BuiIcon name="layout" size={15} />
          <span>返回 BiliLume 媒体库</span>
        </TextureButton>
      ) : (
        <main className="bui-lib-wrap" aria-label="BiliLume 聚合媒体库">
          <div className="bui-lib-subbar">
            <DirectionAwareTabs
              tabs={LIBRARY_TABS}
              activeId={activeTab}
              layoutId="bui-library-tabs"
              ariaLabel="媒体库集合切换"
              className="bui-lib-pillbar"
              itemClassName="bui-lib-tab"
              onSelect={(id) => selectTab(id)}
            />

            <div className="bui-lib-actions">
              <div className="bui-lib-search-box">
                <BuiIcon name="search" size={14} />
                <input
                  value={keyword}
                  type="text"
                  className="bui-lib-search-input"
                  placeholder={
                    activeTab === 'history'
                      ? '搜索观看历史...'
                      : activeTab === 'favorites'
                        ? '搜索当前收藏夹...'
                        : '筛选稍后再看...'
                  }
                  onChange={(e) => onKeywordChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      clearSearchDebounce();
                      if (activeTabRef.current === 'watchlater') return;
                      void refreshActiveTab();
                    }
                  }}
                />
                {keyword && (
                  <button
                    type="button"
                    className="bui-lib-clear-btn"
                    title="清空关键词"
                    onClick={clearKeyword}
                  >
                    <BuiIcon name="close" size={13} />
                  </button>
                )}
              </div>

              {playAllHref && visibleCards.length > 0 && (
                <a
                  className="bui-lib-btn is-primary"
                  href={playAllHref}
                  target={settings.navigation.openVideoInNewTab ? '_blank' : '_self'}
                  rel="noopener noreferrer"
                >
                  <BuiIcon name="play" size={13} />
                  <span>播放全部</span>
                </a>
              )}

              <TextureButton
                variant="glass"
                size="pill"
                className="bui-lib-btn"
                disabled={loading}
                onClick={() => {
                  void refreshActiveTab();
                }}
              >
                <BuiIcon name="refresh" size={14} className={loading ? 'is-spinning' : undefined} />
                <span>刷新</span>
              </TextureButton>

              <TextureButton
                variant="glass"
                size="pill"
                className="bui-lib-btn"
                title="临时切换回 B 站原生页面"
                onClick={toggleNativePeek}
              >
                <BuiIcon name="layout" size={14} />
                <span>原版视图</span>
              </TextureButton>
            </div>
          </div>

          {activeTab === 'favorites' && folders.length > 0 && (
            <LayoutGroup id="bui-fav-folder-strip">
              <div className="bui-fav-folders">
                {folders.map((folder) => {
                  const isActive = folder.id === activeFolderId;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      className={`bui-folder-pill relative z-[1]${isActive ? ' is-active' : ''}`}
                      onClick={() => selectFolder(folder.id)}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="bui-fav-folder-pill"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="cult-accent-pill absolute inset-0 -z-[1] rounded-full"
                          aria-hidden="true"
                        />
                      )}
                      <span>{folder.title}</span>
                      <span className="bui-folder-count">{folder.mediaCount}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          )}

          {requiresLogin ? (
            <TextureCard variant="glass" className="bui-empty-card">
              <div className="bui-empty-title">请先登录 Bilibili 账号</div>
              <div className="bui-empty-sub">
                登录后即可统一浏览你的观看历史、个人收藏夹与稍后再看。
              </div>
              <a className="bui-lib-btn is-primary" href="https://passport.bilibili.com/login">
                前往登录
              </a>
            </TextureCard>
          ) : errorMessage && visibleCards.length === 0 ? (
            <TextureCard variant="glass" className="bui-empty-card">
              <div className="bui-empty-title">列表加载失败</div>
              <div className="bui-empty-sub">{errorMessage}</div>
              <TextureButton
                variant="accent"
                size="pill"
                className="bui-lib-btn is-primary"
                onClick={() => {
                  void refreshActiveTab();
                }}
              >
                重试
              </TextureButton>
            </TextureCard>
          ) : loading && visibleCards.length === 0 ? (
            <section className="bui-lib-grid">
              {Array.from({ length: 12 }, (_, idx) => (
                <div key={idx} className="bui-skeleton-card">
                  <div className="bui-skel-thumb" />
                  <div className="bui-skel-line" />
                  <div className="bui-skel-line short" />
                </div>
              ))}
            </section>
          ) : visibleCards.length === 0 ? (
            <TextureCard variant="glass" className="bui-empty-card">
              <div className="bui-empty-title">
                {keyword ? '未找到匹配的视频' : '当前列表为空'}
              </div>
              <div className="bui-empty-sub">
                {keyword ? '换个关键词试试，或清空筛选条件。' : '去首页发现感兴趣的内容吧。'}
              </div>
              {keyword && (
                <TextureButton
                  variant="secondary"
                  size="pill"
                  className="bui-lib-btn"
                  onClick={clearKeyword}
                >
                  清空关键词
                </TextureButton>
              )}
            </TextureCard>
          ) : activeTab === 'history' && historyGroups.length > 0 ? (
            <>
              {historyGroups.map((group) => (
                <section key={group.key} className="bui-time-group">
                  <div className="bui-time-group-head">
                    <span className="bui-time-dot" aria-hidden="true" />
                    <span>{group.label}</span>
                    <span className="bui-time-count">{group.cards.length}</span>
                  </div>
                  <div className="bui-lib-grid">
                    {group.cards.map((card) => (
                      <LibraryVideoCard
                        key={card.id}
                        card={card}
                        openInNewTab={settings.navigation.openVideoInNewTab}
                        hoverPreviewEnabled={settings.features.homeHoverPreview}
                        isPreviewActive={activePreviewId === card.id}
                        removeTitle={removeActionTitle}
                        onRemove={(c) => {
                          void handleRemoveCard(c);
                        }}
                        onPreviewStart={(id) => setActivePreviewId(id)}
                        onPreviewStop={(id) =>
                          setActivePreviewId((prev) => (prev === id ? '' : prev))
                        }
                      />
                    ))}
                  </div>
                </section>
              ))}
            </>
          ) : (
            <section className="bui-lib-grid">
              {visibleCards.map((card) => (
                <LibraryVideoCard
                  key={card.id}
                  card={card}
                  openInNewTab={settings.navigation.openVideoInNewTab}
                  hoverPreviewEnabled={settings.features.homeHoverPreview}
                  isPreviewActive={activePreviewId === card.id}
                  removeTitle={removeActionTitle}
                  onRemove={(c) => {
                    void handleRemoveCard(c);
                  }}
                  onPreviewStart={(id) => setActivePreviewId(id)}
                  onPreviewStop={(id) =>
                    setActivePreviewId((prev) => (prev === id ? '' : prev))
                  }
                />
              ))}
            </section>
          )}

          {visibleCards.length > 0 && (
            <div ref={sentinelRef} className="bui-sentinel">
              {loadingMore ? (
                <span>正在加载更多...</span>
              ) : hasMore ? (
                <button type="button" className="bui-lib-btn" onClick={loadMoreActiveTab}>
                  <BuiIcon name="refresh" size={13} />
                  <span>加载更多</span>
                </button>
              ) : (
                <span>已经到底啦</span>
              )}
            </div>
          )}
        </main>
      )}

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            key="bui-lib-toast"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="bui-toast"
            role="status"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
