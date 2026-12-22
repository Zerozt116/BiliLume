import { useCallback, useEffect, useRef, useState, type FocusEvent } from 'react';
import { readBiliCsrf, readBiliMid } from '../../../src/adapters/library/library';
import type { PageId } from '../../../src/adapters/registry';
import { extractSearchKeywordFromUrl } from '../../../src/adapters/search/search-adapter';
import BuiIcon from '../../../src/components/BuiIcon';
import BuiLogo from '../../../src/components/BuiLogo';
import {
  DirectionAwareTabs,
  DynamicIslandSearch,
  FloatingPanel,
  type DirectionAwareTabItem,
} from '../../../src/components/cult';
import { SEARCH_HISTORY_STORAGE_KEY } from '../../../src/stores/settings';
import type { BiliUiSettings } from '../../../src/stores/settings-schema';
import type {
  BgProxyRequest,
  BgProxyResponse,
  NavProfileData,
  UnreadCountData,
  WatchLaterPreviewData,
} from '../../../src/utils/bg-proxy';
import { isEditableTarget } from '../../../src/utils/dom';

export interface TopCapsuleBarProps {
  activePage: PageId | null;
  currentUrl?: string;
  settings: BiliUiSettings;
  drawerOpen: boolean;
  hidden?: boolean;
  onToggleDrawer: () => void;
}

const NAV_TABS: ReadonlyArray<DirectionAwareTabItem<'home' | 'moments' | 'library'>> = [
  { id: 'home', label: '首页', href: 'https://www.bilibili.com/' },
  { id: 'moments', label: '动态', href: 'https://t.bilibili.com/' },
  { id: 'library', label: '收藏 / 历史', href: 'https://www.bilibili.com/history' },
];

async function proxyCall<T>(req: BgProxyRequest): Promise<T | null> {
  try {
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok) return res.data as T;
  } catch {
    // Ignore transient extension messaging errors
  }
  return null;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function TopCapsuleBar({
  activePage,
  currentUrl,
  settings,
  drawerOpen,
  hidden = false,
  onToggleDrawer,
}: TopCapsuleBarProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [hotwords, setHotwords] = useState<string[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [barHiddenByScroll, setBarHiddenByScroll] = useState(false);
  const [activeHover, setActiveHover] = useState<'watchlater' | 'messages' | 'profile' | null>(
    null,
  );

  const hoverCloseTimerRef = useRef<number | null>(null);
  const suggestTimerRef = useRef<number | null>(null);
  const blurTimerRef = useRef<number | null>(null);
  const suggestSeqRef = useRef(0);
  const watchLaterFetchingRef = useRef(false);
  const hotwordsLoadedRef = useRef(false);
  const lastScrollYRef = useRef(0);
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const [unread, setUnread] = useState<UnreadCountData>({
    reply: 0,
    at: 0,
    like: 0,
    sysMsg: 0,
    total: 0,
  });
  const [watchLater, setWatchLater] = useState<WatchLaterPreviewData>({ total: 0, items: [] });
  const [profile, setProfile] = useState<NavProfileData>({
    isLogin: false,
    mid: 0,
    uname: '',
    face: '',
    level: 0,
    money: 0,
  });

  const linkTarget = settings.navigation.openVideoInNewTab ? '_blank' : '_self';
  const navActiveId =
    activePage === 'home' || activePage === 'moments' || activePage === 'library'
      ? activePage
      : null;

  const loadSearchHistory = useCallback(async () => {
    try {
      const res = await browser.storage.local.get(SEARCH_HISTORY_STORAGE_KEY);
      if (Array.isArray(res[SEARCH_HISTORY_STORAGE_KEY])) {
        setSearchHistory(
          res[SEARCH_HISTORY_STORAGE_KEY].filter(
            (v): v is string => typeof v === 'string' && v.trim().length > 0,
          ).slice(0, 10),
        );
      }
    } catch {
      // ignore
    }
  }, []);

  const recordSearchTerm = useCallback(async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((t) => t !== clean)].slice(0, 10);
      void browser.storage.local.set({ [SEARCH_HISTORY_STORAGE_KEY]: next }).catch(() => {});
      return next;
    });
  }, []);

  const clearSearchHistory = useCallback(async () => {
    setSearchHistory([]);
    try {
      await browser.storage.local.remove(SEARCH_HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const submitSearch = useCallback(
    (termOverride?: string) => {
      const query = (termOverride ?? searchQueryRef.current).trim();
      if (!query) return;
      suggestSeqRef.current += 1;
      void recordSearchTerm(query);
      setSearchFocused(false);
      searchInputRef.current?.blur();
      const url = `https://search.bilibili.com/all?keyword=${encodeURIComponent(query)}`;
      if (activePage === 'search' || !settings.navigation.openVideoInNewTab) {
        window.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    },
    [activePage, recordSearchTerm, settings.navigation.openVideoInNewTab],
  );

  const onSearchFocus = useCallback(() => {
    if (blurTimerRef.current) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setSearchFocused(true);
    if (settings.navigation.showSearchHotwords && !hotwordsLoadedRef.current) {
      hotwordsLoadedRef.current = true;
      void proxyCall<string[]>({ type: 'bui:search-hotwords' }).then((data) => {
        if (data) setHotwords(data);
        else hotwordsLoadedRef.current = false;
      });
    }
  }, [settings.navigation.showSearchHotwords]);

  const onSearchQueryChange = useCallback((value: string) => {
    setSearchQuery(value);
    searchQueryRef.current = value;
    if (suggestTimerRef.current) window.clearTimeout(suggestTimerRef.current);
    const seq = ++suggestSeqRef.current;
    const term = value.trim();
    if (!term) {
      setSuggestions([]);
      return;
    }
    suggestTimerRef.current = window.setTimeout(async () => {
      const data = await proxyCall<string[]>({ type: 'bui:search-suggest', term });
      if (seq !== suggestSeqRef.current || searchQueryRef.current.trim() !== term) return;
      if (data) setSuggestions(data);
    }, 180);
  }, []);

  const onSearchBlur = useCallback(() => {
    if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
    blurTimerRef.current = window.setTimeout(() => {
      blurTimerRef.current = null;
      setSearchFocused(false);
    }, 150);
  }, []);

  const openHover = useCallback((panel: 'watchlater' | 'messages' | 'profile') => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setActiveHover((prev) => {
      const enteringWatchLater = panel === 'watchlater' && prev !== 'watchlater';
      if (enteringWatchLater && !watchLaterFetchingRef.current) {
        watchLaterFetchingRef.current = true;
        void proxyCall<WatchLaterPreviewData>({
          type: 'bui:watchlater-preview',
          authUid: readBiliMid(),
        })
          .then((data) => {
            if (data) setWatchLater(data);
          })
          .finally(() => {
            watchLaterFetchingRef.current = false;
          });
      }
      return panel;
    });
  }, []);

  const scheduleCloseHover = useCallback(() => {
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setActiveHover(null);
    }, 160);
  }, []);

  const onHoverFocusOut = useCallback(
    (e: FocusEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
      try {
        if (el.matches(':hover')) return;
      } catch {
        // ignore synthetic DOM :hover mismatch
      }
      scheduleCloseHover();
    },
    [scheduleCloseHover],
  );

  const removeWatchLaterItem = useCallback(async (bvid: string) => {
    const csrf = readBiliCsrf();
    if (!bvid || !csrf) return;
    const res = await proxyCall<{ added: boolean }>({
      type: 'bui:watchlater-toggle',
      bvid,
      add: false,
      csrf,
    });
    if (res) {
      setWatchLater((prev) => ({
        total: Math.max(0, prev.total - 1),
        items: prev.items.filter((item) => item.bvid !== bvid),
      }));
    }
  }, []);

  useEffect(() => {
    if (hidden || drawerOpen) {
      setActiveHover(null);
      setSearchFocused(false);
      searchInputRef.current?.blur();
    }
  }, [hidden, drawerOpen]);

  useEffect(() => {
    if (!searchFocused) return;
    const onPointerDown = (e: PointerEvent) => {
      const wrap = searchWrapRef.current;
      if (!wrap) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      const inside =
        path.length > 0 ? path.includes(wrap) : e.target instanceof Node && wrap.contains(e.target);
      if (!inside) {
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [searchFocused]);

  useEffect(() => {
    if (!currentUrl || searchFocused) return;
    const kw = extractSearchKeywordFromUrl(currentUrl);
    if (kw !== null) {
      setSearchQuery(kw);
    }
  }, [currentUrl, searchFocused]);

  useEffect(() => {
    void loadSearchHistory();
    const authUid = readBiliMid();
    void proxyCall<UnreadCountData>({ type: 'bui:unread-count', authUid }).then((data) => {
      if (data) setUnread(data);
    });
    void proxyCall<NavProfileData>({ type: 'bui:nav-profile', authUid }).then((data) => {
      if (data) setProfile(data);
    });
  }, [loadSearchHistory]);

  useEffect(() => {
    const handleGlobalKeydown = (e: KeyboardEvent) => {
      if (hidden || drawerOpen || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && (searchFocused || activeHover !== null)) {
        e.preventDefault();
        e.stopPropagation();
        setActiveHover(null);
        if (searchFocused) {
          setSearchFocused(false);
          searchInputRef.current?.blur();
        }
        return;
      }

      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      const isSlash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (!isCmdK && !isSlash) return;

      const composedTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
      if (isSlash && isEditableTarget(composedTarget ?? null)) {
        return;
      }
      if (
        isCmdK &&
        composedTarget !== searchInputRef.current &&
        isEditableTarget(composedTarget ?? null)
      ) {
        return;
      }

      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      setSearchFocused(true);
    };

    const handleScroll = () => {
      if (hidden) return;
      if (!settings.navigation.autoHideOnScroll || searchFocused || drawerOpen) {
        setBarHiddenByScroll(false);
        return;
      }
      const y = window.scrollY;
      if (y > 120 && y > lastScrollYRef.current + 8) {
        setBarHiddenByScroll(true);
        setActiveHover(null);
      } else if (y < lastScrollYRef.current - 8 || y <= 80) {
        setBarHiddenByScroll(false);
      }
      lastScrollYRef.current = y;
    };

    window.addEventListener('keydown', handleGlobalKeydown, true);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleGlobalKeydown, true);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [activeHover, drawerOpen, hidden, searchFocused, settings.navigation.autoHideOnScroll]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
      if (suggestTimerRef.current) window.clearTimeout(suggestTimerRef.current);
      if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
    };
  }, []);

  return (
    <div className={`bui-shell-bar-wrap${barHiddenByScroll ? ' is-hidden' : ''}`}>
      <header className="bui-topbar" aria-label="BiliLume 全局导航">
        {/* Left Frosted Capsule: Cult UI DirectionAwareTabs Navigation */}
        <nav className="bui-glass-capsule" aria-label="主导航">
          <DirectionAwareTabs
            tabs={NAV_TABS}
            activeId={navActiveId}
            layoutId="bui-top-nav-pill"
            variant="bare"
            className="p-0"
            itemClassName="bui-nav-link"
            leading={
              <a className="bui-brand" href="https://www.bilibili.com/" title="BiliLume 首页">
                <BuiLogo size={24} variant="badge" />
              </a>
            }
          />
        </nav>

        {/* Center Persistent Cult UI Dynamic Island Search Capsule */}
        <DynamicIslandSearch
          inputRef={searchInputRef}
          wrapRef={searchWrapRef}
          query={searchQuery}
          focused={searchFocused}
          suggestions={suggestions}
          history={searchHistory}
          hotwords={hotwords}
          showHotwords={settings.navigation.showSearchHotwords}
          onQueryChange={onSearchQueryChange}
          onFocus={onSearchFocus}
          onBlur={onSearchBlur}
          onSubmit={submitSearch}
          onClearHistory={() => {
            void clearSearchHistory();
          }}
        />

        {/* Right Frosted Capsule: Watch Later, Messages, Theme Studio, Profile */}
        <div className="bui-glass-capsule">
          {/* Watch Later */}
          <div
            className="bui-rel"
            onMouseEnter={() => openHover('watchlater')}
            onMouseLeave={scheduleCloseHover}
            onFocus={() => openHover('watchlater')}
            onBlur={onHoverFocusOut}
          >
            <a className="bui-icon-btn" href="https://www.bilibili.com/watchlater/#/list">
              <BuiIcon name="clock" size={15} />
              <span>稍后再看</span>
            </a>
            <FloatingPanel
              open={activeHover === 'watchlater'}
              className="bui-popover bui-hover-card"
              transformOrigin="top right"
              onMouseEnter={() => openHover('watchlater')}
              onMouseLeave={scheduleCloseHover}
            >
              <div className="bui-dropdown-title">
                <span>稍后再看 ({watchLater.total})</span>
                <a
                  className="bui-text-btn"
                  href="https://www.bilibili.com/watchlater/#/list"
                  style={{
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  <span>查看全部</span>
                  <BuiIcon name="chevron-right" size={13} />
                </a>
              </div>
              {watchLater.items.length === 0 && (
                <div className="bui-row-sub" style={{ padding: '8px 2px' }}>
                  暂无稍后再看视频或尚未登录
                </div>
              )}
              {watchLater.items.map((item) => (
                <div key={item.bvid} className="bui-wl-row">
                  <a
                    className="bui-wl-item"
                    href={`https://www.bilibili.com/list/watchlater?bvid=${encodeURIComponent(item.bvid)}`}
                    target={linkTarget}
                    rel="noopener noreferrer"
                  >
                    {item.pic && (
                      <img className="bui-wl-thumb" src={item.pic} alt="" loading="lazy" />
                    )}
                    <div className="bui-wl-meta">
                      <div className="bui-wl-title">{item.title}</div>
                      <div className="bui-wl-sub">
                        {item.ownerName} · {formatDuration(item.duration)}
                      </div>
                    </div>
                  </a>
                  <button
                    type="button"
                    className="bui-wl-remove-btn"
                    title="移出稍后再看"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void removeWatchLaterItem(item.bvid);
                    }}
                  >
                    <BuiIcon name="trash" size={13} />
                  </button>
                </div>
              ))}
            </FloatingPanel>
          </div>

          {/* Messages */}
          <div
            className="bui-rel"
            onMouseEnter={() => openHover('messages')}
            onMouseLeave={scheduleCloseHover}
            onFocus={() => openHover('messages')}
            onBlur={onHoverFocusOut}
          >
            <a
              className="bui-icon-btn"
              href="https://message.bilibili.com/#/reply"
              target="_blank"
              rel="noopener noreferrer"
              title="消息通知"
            >
              <BuiIcon name="bell" size={16} />
              {unread.total > 0 && (
                <span className="bui-badge">{unread.total > 99 ? '99+' : unread.total}</span>
              )}
            </a>
            <FloatingPanel
              open={activeHover === 'messages'}
              className="bui-popover bui-hover-card compact"
              transformOrigin="top right"
              onMouseEnter={() => openHover('messages')}
              onMouseLeave={scheduleCloseHover}
            >
              <div className="bui-dropdown-title">
                <span>消息中心</span>
              </div>
              <a
                className="bui-msg-link"
                href="https://message.bilibili.com/#/reply"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>回复我的</span>
                {unread.reply > 0 && <span className="bui-msg-count">{unread.reply}</span>}
              </a>
              <a
                className="bui-msg-link"
                href="https://message.bilibili.com/#/at"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>@ 我的</span>
                {unread.at > 0 && <span className="bui-msg-count">{unread.at}</span>}
              </a>
              <a
                className="bui-msg-link"
                href="https://message.bilibili.com/#/love"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>收到的赞</span>
                {unread.like > 0 && <span className="bui-msg-count">{unread.like}</span>}
              </a>
              <a
                className="bui-msg-link"
                href="https://message.bilibili.com/#/system"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>系统通知</span>
                {unread.sysMsg > 0 && <span className="bui-msg-count">{unread.sysMsg}</span>}
              </a>
            </FloatingPanel>
          </div>

          {/* Theme Studio Floating Panel Button */}
          <button
            type="button"
            className={`bui-icon-btn${drawerOpen ? ' is-accent' : ''}`}
            title="主题色与外观设置"
            onClick={onToggleDrawer}
          >
            <BuiIcon name="palette" size={16} />
          </button>

          {/* Profile Avatar */}
          <div
            className="bui-rel"
            onMouseEnter={() => openHover('profile')}
            onMouseLeave={scheduleCloseHover}
            onFocus={() => openHover('profile')}
            onBlur={onHoverFocusOut}
          >
            <a
              className="bui-avatar-btn"
              href={
                profile.isLogin && profile.mid
                  ? `https://space.bilibili.com/${profile.mid}`
                  : 'https://passport.bilibili.com/login'
              }
              title={profile.isLogin ? `${profile.uname} 的个人主页` : '登录 Bilibili'}
            >
              {profile.isLogin && profile.face ? (
                <img src={profile.face} alt="" />
              ) : (
                <BuiIcon name="user" size={15} />
              )}
            </a>
            <FloatingPanel
              open={activeHover === 'profile'}
              className="bui-popover bui-hover-card compact"
              transformOrigin="top right"
              onMouseEnter={() => openHover('profile')}
              onMouseLeave={scheduleCloseHover}
            >
              {profile.isLogin ? (
                <>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{profile.uname}</div>
                  <div className="bui-row-sub">
                    LV{profile.level} · 硬币 {profile.money}
                    {profile.following !== undefined && profile.follower !== undefined
                      ? ` · 关注 ${profile.following} · 粉丝 ${profile.follower}`
                      : ''}
                  </div>
                  <a className="bui-msg-link" href={`https://space.bilibili.com/${profile.mid}`}>
                    <span>进入个人主页</span>
                    <BuiIcon name="chevron-right" size={14} />
                  </a>
                  <a
                    className="bui-msg-link"
                    href="https://www.bilibili.com/history?tab=favorites"
                  >
                    <span>我的收藏夹</span>
                    <BuiIcon name="chevron-right" size={14} />
                  </a>
                </>
              ) : (
                <>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>尚未登录</div>
                  <div className="bui-row-sub">登录后即可同步个人主页、收藏夹与稍后再看。</div>
                  <a className="bui-msg-link" href="https://passport.bilibili.com/login">
                    <span>前往登录</span>
                    <BuiIcon name="chevron-right" size={14} />
                  </a>
                </>
              )}
            </FloatingPanel>
          </div>
        </div>
      </header>
    </div>
  );
}
