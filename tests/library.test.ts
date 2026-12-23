import { act, cleanup, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LibraryApp from '../entrypoints/library.content/LibraryApp';
import LibraryVideoCard from '../entrypoints/library.content/components/LibraryVideoCard';
import {
  computeWatchProgress,
  filterLibraryCardsByKeyword,
  groupHistoryCardsByTime,
  normalizeFavoriteFolders,
  normalizeFavoriteResources,
  normalizeHistoryCursorData,
  normalizeHistorySearchData,
  normalizeWatchLaterList,
  readBiliCsrf,
  readBiliMid,
  resolveInitialLibraryTab,
  type LibraryCard,
} from '../src/adapters/library/library';
import { createPreviewDataCache } from '../src/utils/preview-cache';

describe('resolveInitialLibraryTab', () => {
  it('resolves history, favorites, and watchlater tabs from URL', () => {
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history')).toBe('history');
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history?tab=favorites')).toBe(
      'favorites',
    );
    expect(resolveInitialLibraryTab('https://www.bilibili.com/account/history')).toBe('history');
    expect(resolveInitialLibraryTab('https://www.bilibili.com/account/history?tab=favorites')).toBe(
      'favorites',
    );
    expect(resolveInitialLibraryTab('https://www.bilibili.com/account/history?tab=watchlater')).toBe(
      'watchlater',
    );
    expect(resolveInitialLibraryTab('https://www.bilibili.com/watchlater/#/list')).toBe(
      'watchlater',
    );
    expect(resolveInitialLibraryTab('https://www.bilibili.com/watchlater')).toBe('watchlater');
  });

  it('supports tab aliases (?tab=fav, ?tab=toview) and falls back to history on malformed URLs', () => {
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history?tab=fav')).toBe('favorites');
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history?tab=FAV')).toBe('favorites');
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history?tab=toview')).toBe(
      'watchlater',
    );
    expect(resolveInitialLibraryTab('https://www.bilibili.com/history?tab=TOVIEW')).toBe(
      'watchlater',
    );
    expect(resolveInitialLibraryTab('')).toBe('history');
    expect(resolveInitialLibraryTab('not-a-valid-url')).toBe('history');
    expect(resolveInitialLibraryTab('://broken-url')).toBe('history');
  });
});

describe('computeWatchProgress & readBiliCsrf', () => {
  it('computes progress percentage and human-readable label', () => {
    expect(computeWatchProgress(-1, 300)).toEqual({ pct: 100, label: '已看完' });
    expect(computeWatchProgress(90, 300)).toEqual({ pct: 30, label: '看到 01:30' });
    expect(computeWatchProgress(300, 300)).toEqual({ pct: 100, label: '已看完' });
    expect(computeWatchProgress(0, 300)).toEqual({ pct: 0, label: '' });
  });

  it('extracts bili_jct CSRF token and DedeUserID mid from cookie string', () => {
    expect(readBiliCsrf('SESSDATA=abc; bili_jct=csrf_12345; DedeUserID=99')).toBe('csrf_12345');
    expect(readBiliCsrf('SESSDATA=abc')).toBe('');
    expect(readBiliMid('SESSDATA=abc; bili_jct=csrf_12345; DedeUserID=9527')).toBe('9527');
    expect(readBiliMid('SESSDATA=abc')).toBe('');
  });
});

describe('normalizeHistoryCursorData & groupHistoryCardsByTime', () => {
  it('normalizes archive & pgc history items and computes cursor pagination', () => {
    const nowSec = Math.floor(new Date(2026, 11, 20, 18, 0, 0).getTime() / 1000);
    const payload = normalizeHistoryCursorData(
      {
        cursor: { max: 999, view_at: nowSec - 7200, business: 'archive' },
        list: [
          {
            title: 'Vue 3 Deep Dive',
            cover: 'http://i0.hdslb.com/bfs/archive/v1.jpg',
            author_name: 'TechUP',
            author_mid: 42,
            author_face: '//i0.hdslb.com/bfs/face/u1.jpg',
            view_at: nowSec - 600,
            progress: 120,
            duration: 600,
            history: { oid: 1001, bvid: 'BV1HIST001', cid: 555, page: 2, business: 'archive' },
          },
          {
            title: 'Anime Ep 1',
            cover: 'https://i0.hdslb.com/bfs/archive/pgc.jpg',
            author_name: 'Bangumi',
            author_mid: 0,
            view_at: nowSec - 86_400 * 2,
            progress: -1,
            duration: 1440,
            uri: 'https://www.bilibili.com/bangumi/play/ep12345',
            history: { oid: 2002, bvid: '', cid: 0, page: 1, business: 'pgc' },
          },
        ],
      },
      nowSec,
    );

    expect(payload.hasMore).toBe(true);
    expect(payload.nextCursor).toEqual({
      max: 999,
      viewAt: nowSec - 7200,
      business: 'archive',
    });
    expect(payload.cards).toHaveLength(2);
    expect(payload.cards[0]?.href).toBe('https://www.bilibili.com/video/BV1HIST001?p=2');
    expect(payload.cards[0]?.progressPct).toBe(20);
    expect(payload.cards[0]?.progressText).toBe('看到 02:00');
    expect(payload.cards[0]?.business).toBe('archive');
    expect(payload.cards[0]?.oid).toBe(1001);
    expect(payload.cards[1]?.href).toBe('https://www.bilibili.com/bangumi/play/ep12345');
    expect(payload.cards[1]?.progressPct).toBe(100);
    expect(payload.cards[1]?.progressText).toBe('已看完');

    const empty = normalizeHistoryCursorData({ cursor: { max: 0, view_at: 0 }, list: [] }, nowSec);
    expect(empty.hasMore).toBe(false);
  });

  it('buckets history cards into chronological time groups (今天 / 昨天 / 近 7 天 / 更早)', () => {
    const nowSec = Math.floor(new Date(2026, 11, 20, 18, 0, 0).getTime() / 1000);
    const baseCard = {
      bvid: 'BV1',
      cid: 1,
      aid: 1,
      resourceType: 2,
      business: 'archive',
      oid: 1,
      title: 'T',
      cover: '',
      durationSec: 100,
      durationText: '01:40',
      progressSec: 0,
      progressPct: 0,
      progressText: '',
      views: 0,
      danmaku: 0,
      timeLabel: '',
      authorName: 'UP',
      authorMid: 1,
      authorFace: '',
      badge: '',
      invalid: false,
      href: 'https://www.bilibili.com/video/BV1',
    };

    const groups = groupHistoryCardsByTime(
      [
        { ...baseCard, id: 'today', timestamp: nowSec - 1800 },
        { ...baseCard, id: 'yesterday', timestamp: nowSec - 86_400 },
        { ...baseCard, id: 'week', timestamp: nowSec - 86_400 * 4 },
        { ...baseCard, id: 'earlier', timestamp: nowSec - 86_400 * 14 },
      ],
      nowSec,
    );

    expect(groups.map((g) => [g.key, g.label, g.cards.map((c) => c.id)])).toEqual([
      ['today', '今天', ['today']],
      ['yesterday', '昨天', ['yesterday']],
      ['week', '近 7 天', ['week']],
      ['earlier', '更早', ['earlier']],
    ]);
  });
});

describe('normalizeFavoriteFolders, normalizeFavoriteResources & normalizeWatchLaterList', () => {
  it('normalizes favorite folders and marks invalid/deleted videos gracefully', () => {
    const folders = normalizeFavoriteFolders({
      list: [
        { id: 101, title: '默认收藏夹', media_count: 15 },
        { id: 202, title: '技术教程', media_count: 8 },
      ],
    });
    expect(folders).toEqual([
      { id: 101, title: '默认收藏夹', mediaCount: 15 },
      { id: 202, title: '技术教程', mediaCount: 8 },
    ]);

    const res = normalizeFavoriteResources({
      has_more: true,
      info: { media_count: 15 },
      medias: [
        {
          id: 5001,
          type: 2,
          bvid: 'BV1FAV001',
          title: 'TypeScript Tips',
          cover: 'http://i0.hdslb.com/bfs/archive/ts.jpg',
          duration: 420,
          attr: 0,
          upper: { mid: 88, name: 'DevUP', face: '' },
          cnt_info: { play: 50000, danmaku: 120 },
          fav_time: 1700000000,
        },
        {
          id: 5002,
          type: 2,
          bvid: 'BV1GONE',
          title: '已失效视频',
          cover: '',
          duration: 0,
          attr: 9,
          upper: { mid: 0, name: '已注销', face: '' },
          cnt_info: { play: 0, danmaku: 0 },
          fav_time: 1690000000,
        },
      ],
    });

    expect(res.hasMore).toBe(true);
    expect(res.totalCount).toBe(15);
    expect(res.cards).toHaveLength(2);
    expect(res.cards[0]?.invalid).toBe(false);
    expect(res.cards[0]?.href).toBe('https://www.bilibili.com/video/BV1FAV001');
    expect(res.cards[1]?.invalid).toBe(true);
    expect(res.cards[1]?.badge).toBe('已失效');
  });

  it('normalizes watchlater list and filters cards by keyword case-insensitively', () => {
    const wl = normalizeWatchLaterList({
      count: 2,
      list: [
        {
          aid: 11,
          bvid: 'BV1WL1',
          cid: 22,
          title: 'Rust Async Guide',
          pic: 'http://i0.hdslb.com/bfs/archive/rust.jpg',
          duration: 600,
          progress: 300,
          add_at: 1700000000,
          stat: { view: 9000, danmaku: 30 },
          owner: { mid: 7, name: 'SystemsLab', face: '' },
        },
        {
          aid: 12,
          bvid: 'BV1WL2',
          cid: 23,
          title: 'Cooking Pasta',
          pic: 'https://i0.hdslb.com/bfs/archive/pasta.jpg',
          duration: 240,
          progress: 0,
          add_at: 1700000100,
          stat: { view: 3000, danmaku: 10 },
          owner: { mid: 8, name: 'ChefCat', face: '' },
        },
      ],
    });

    expect(wl.totalCount).toBe(2);
    expect(wl.cards[0]?.progressPct).toBe(50);
    expect(wl.cards[0]?.href).toBe('https://www.bilibili.com/list/watchlater?bvid=BV1WL1');

    expect(filterLibraryCardsByKeyword(wl.cards, 'rust').map((c) => c.bvid)).toEqual(['BV1WL1']);
    expect(filterLibraryCardsByKeyword(wl.cards, 'chefcat').map((c) => c.bvid)).toEqual(['BV1WL2']);
    expect(filterLibraryCardsByKeyword(wl.cards, '')).toHaveLength(2);
  });

  it('converts bilibili:// app deep links in history to safe https web URLs', () => {
    const res = normalizeHistoryCursorData({
      cursor: { max: 0, view_at: 0, business: '' },
      list: [
        {
          title: '专栏文章',
          uri: 'bilibili://article/556677',
          duration: 0,
          progress: 0,
          view_at: 1700000000,
          history: { oid: 556677, bvid: '', cid: 0, business: 'article' },
        },
        {
          title: '直播间',
          uri: 'bilibili://live/9988',
          duration: 0,
          progress: 0,
          view_at: 1700000001,
          history: { oid: 9988, bvid: '', cid: 0, business: 'live' },
        },
      ],
    });
    expect(res.cards.map((c) => c.href)).toEqual([
      'https://www.bilibili.com/read/cv556677',
      'https://live.bilibili.com/9988',
    ]);
  });

  it('normalizes history search pagination and enforces LRU + TTL eviction in createPreviewDataCache', () => {
    const searchPage = normalizeHistorySearchData(
      {
        page: { total: 45 },
        list: [
          {
            title: 'Search Match',
            cover: 'https://i0.hdslb.com/s.jpg',
            author_name: 'UP',
            author_mid: 1,
            view_at: 1700000000,
            progress: 50,
            duration: 100,
            history: { oid: 1, bvid: 'BV1SEARCH', cid: 9, page: 1, business: 'archive' },
          },
        ],
      },
      1,
      20,
      1700000100,
    );
    expect(searchPage.cards).toHaveLength(1);
    expect(searchPage.hasMore).toBe(true);

    const lastPage = normalizeHistorySearchData({ page: { total: 20 }, list: [] }, 2, 20);
    expect(lastPage.hasMore).toBe(false);

    let nowMs = 1000;
    const cache = createPreviewDataCache(2, 5000, () => nowMs);
    cache.set('BV1:1', { url: 'https://a.mp4', backupUrls: [] });
    cache.set('BV2:1', { url: 'https://b.mp4', backupUrls: [] });
    // Touch BV1:1 so BV2:1 becomes the oldest LRU entry
    expect(cache.get('BV1:1')?.url).toBe('https://a.mp4');
    cache.set('BV3:1', { url: 'https://c.mp4', backupUrls: [] });
    expect(cache.get('BV2:1')).toBeNull();
    expect(cache.get('BV1:1')?.url).toBe('https://a.mp4');

    // Expire TTL
    nowMs += 6000;
    expect(cache.get('BV1:1')).toBeNull();
    cache.clear();
    expect(cache.get('BV3:1')).toBeNull();
  });

  it('rejects unsafe javascript:/data: URL protocols across history, favorites, and watchlater normalizers', () => {
    const historyRes = normalizeHistoryCursorData({
      cursor: { max: 0, view_at: 0, business: '' },
      list: [
        {
          title: 'XSS History Item',
          uri: 'javascript:alert(1)',
          cover: 'javascript:alert(2)',
          author_face: 'data:image/svg+xml,<svg/>',
          view_at: 1700000000,
          duration: 60,
          progress: 0,
          history: { oid: 0, bvid: '', cid: 0, business: 'archive' },
        },
        {
          title: 'Safe BVID with Unsafe Media',
          uri: 'data:text/html,<script>alert(1)</script>',
          cover: 'data:image/png;base64,AAAA',
          author_face: 'javascript:void(0)',
          view_at: 1700000001,
          duration: 60,
          progress: 0,
          history: { oid: 10, bvid: 'BV1SAFE001', cid: 1, business: 'archive' },
        },
      ],
    });
    expect(historyRes.cards).toHaveLength(1);
    expect(historyRes.cards[0]?.href).toBe('https://www.bilibili.com/video/BV1SAFE001');
    expect(historyRes.cards[0]?.cover).toBe('');
    expect(historyRes.cards[0]?.authorFace).toBe('');

    const favRes = normalizeFavoriteResources({
      has_more: false,
      info: { media_count: 1 },
      medias: [
        {
          id: 0,
          type: 2,
          bvid: '',
          link: 'javascript:alert(1)',
          title: 'Unsafe Fav Link',
          cover: 'data:text/html,xss',
          duration: 120,
          attr: 0,
          upper: { mid: 1, name: 'UP', face: 'javascript:alert(2)' },
          cnt_info: { play: 10, danmaku: 1 },
          fav_time: 1700000000,
        },
      ],
    });
    expect(favRes.cards).toHaveLength(1);
    expect(favRes.cards[0]?.href).toBe('');
    expect(favRes.cards[0]?.cover).toBe('');
    expect(favRes.cards[0]?.authorFace).toBe('');

    const wlRes = normalizeWatchLaterList({
      count: 1,
      list: [
        {
          aid: 100,
          bvid: 'BV1WLSAFE',
          cid: 1,
          title: 'WatchLater Unsafe Media',
          pic: 'javascript:alert(1)',
          duration: 120,
          progress: 0,
          add_at: 1700000000,
          stat: { view: 10, danmaku: 1 },
          owner: { mid: 2, name: 'UP', face: 'data:text/html,evil' },
        },
      ],
    });
    expect(wlRes.cards).toHaveLength(1);
    expect(wlRes.cards[0]?.cover).toBe('');
    expect(wlRes.cards[0]?.authorFace).toBe('');
  });

  it('sets empty href for invalid favorites and supports bv_id fallback', () => {
    const res = normalizeFavoriteResources({
      has_more: false,
      info: { media_count: 2 },
      medias: [
        {
          id: 6001,
          type: 2,
          bvid: '',
          bv_id: 'BV1FALLBACK',
          title: 'Legacy bv_id Favorite',
          cover: 'https://i0.hdslb.com/bfs/archive/fb.jpg',
          duration: 180,
          attr: 0,
          upper: { mid: 11, name: 'UP', face: '' },
          cnt_info: { play: 500, danmaku: 5 },
          fav_time: 1700000000,
        },
        {
          id: 6002,
          type: 2,
          bvid: 'BV1EXPIRED',
          title: '已失效视频',
          cover: '',
          duration: 0,
          attr: 9,
          upper: { mid: 0, name: '已注销', face: '' },
          cnt_info: { play: 0, danmaku: 0 },
          fav_time: 1700000000,
        },
      ],
    });

    expect(res.cards).toHaveLength(2);
    expect(res.cards[0]?.bvid).toBe('BV1FALLBACK');
    expect(res.cards[0]?.href).toBe('https://www.bilibili.com/video/BV1FALLBACK');
    expect(res.cards[0]?.invalid).toBe(false);
    expect(res.cards[1]?.invalid).toBe(true);
    expect(res.cards[1]?.href).toBe('');
  });
});

function makeLibraryCard(overrides: Partial<LibraryCard> = {}): LibraryCard {
  return {
    id: 'fav_1001_2',
    bvid: 'BV1TEST001',
    cid: 101,
    aid: 1001,
    resourceType: 2,
    business: 'fav',
    oid: 1001,
    title: 'Test Video',
    cover: 'https://i0.hdslb.com/bfs/archive/test.jpg',
    durationSec: 180,
    durationText: '03:00',
    progressSec: 0,
    progressPct: 0,
    progressText: '',
    views: 1200,
    danmaku: 15,
    timestamp: 1700000000,
    timeLabel: '1天前',
    authorName: 'TestUP',
    authorMid: 42,
    authorFace: '',
    badge: '',
    invalid: false,
    href: 'https://www.bilibili.com/video/BV1TEST001',
    ...overrides,
  };
}

function stubBrowserAndDom(sendMessageMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('browser', {
    runtime: { sendMessage: sendMessageMock },
    storage: {
      local: {
        get: vi.fn().mockResolvedValue({}),
        set: vi.fn().mockResolvedValue(undefined),
        remove: vi.fn().mockResolvedValue(undefined),
      },
      onChanged: { addListener: vi.fn() },
    },
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
}

describe('LibraryApp and LibraryVideoCard RTL regressions', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.cookie = 'bili_jct=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'DedeUserID=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  it('guards search input Enter against IME composition and skips network refresh on watchlater', async () => {
    const sendMessageMock = vi.fn().mockImplementation((req: { type: string }) => {
      if (req.type === 'bui:library-history') {
        return Promise.resolve({
          ok: true,
          data: {
            cards: [makeLibraryCard({ id: 'hist_1', business: 'archive', title: 'History Item' })],
            hasMore: false,
          },
        });
      }
      if (req.type === 'bui:library-watchlater') {
        return Promise.resolve({
          ok: true,
          data: {
            cards: [makeLibraryCard({ id: 'wl_1', business: 'watchlater', title: 'WL Item' })],
            totalCount: 1,
          },
        });
      }
      return Promise.resolve({ ok: true, data: {} });
    });
    stubBrowserAndDom(sendMessageMock);

    const { container, rerender, unmount } = render(
      React.createElement(LibraryApp, {
        currentUrl: 'https://www.bilibili.com/history',
        systemPrefersDark: false,
        updateShadowTokens: vi.fn(),
      }),
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const input = container.querySelector('.bui-lib-search-input') as HTMLInputElement;
    expect(input).toBeTruthy();

    const callsAfterInit = sendMessageMock.mock.calls.filter(
      (c) => (c[0] as { type: string }).type === 'bui:library-history',
    ).length;
    expect(callsAfterInit).toBe(1);

    // Enter during IME composition (isComposing: true) must NOT trigger a search refresh
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(
      sendMessageMock.mock.calls.filter(
        (c) => (c[0] as { type: string }).type === 'bui:library-history',
      ).length,
    ).toBe(callsAfterInit);

    // Enter with IME keyCode 229 must NOT trigger a search refresh
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(
      sendMessageMock.mock.calls.filter(
        (c) => (c[0] as { type: string }).type === 'bui:library-history',
      ).length,
    ).toBe(callsAfterInit);

    // Normal Enter DOES trigger history refresh
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(
      sendMessageMock.mock.calls.filter(
        (c) => (c[0] as { type: string }).type === 'bui:library-history',
      ).length,
    ).toBe(callsAfterInit + 1);

    // Switch to watchlater via SPA URL change; Enter must NOT trigger network refresh
    rerender(
      React.createElement(LibraryApp, {
        currentUrl: 'https://www.bilibili.com/watchlater/#/list',
        systemPrefersDark: false,
        updateShadowTokens: vi.fn(),
      }),
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    const wlCallsAfterInit = sendMessageMock.mock.calls.filter(
      (c) => (c[0] as { type: string }).type === 'bui:library-watchlater',
    ).length;
    expect(wlCallsAfterInit).toBe(1);

    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(
      sendMessageMock.mock.calls.filter(
        (c) => (c[0] as { type: string }).type === 'bui:library-watchlater',
      ).length,
    ).toBe(wlCallsAfterInit);

    unmount();
  });

  it('prevents in-flight favorite removal from mutating another folder after switching folders', async () => {
    document.cookie = 'bili_jct=csrf_token_test';
    document.cookie = 'DedeUserID=42';

    let resolveRemove!: (value: { ok: true; data: { deleted: boolean } }) => void;
    const sharedCard = makeLibraryCard({
      id: 'fav_1001_2',
      oid: 1001,
      title: 'Shared Card Across Folders',
    });

    const sendMessageMock = vi.fn().mockImplementation((req: { type: string; mediaId?: number }) => {
      if (req.type === 'bui:library-fav-folders') {
        return Promise.resolve({
          ok: true,
          data: {
            folders: [
              { id: 101, title: 'Folder A', mediaCount: 5 },
              { id: 202, title: 'Folder B', mediaCount: 3 },
            ],
          },
        });
      }
      if (req.type === 'bui:library-fav-items') {
        if (req.mediaId === 101) {
          return Promise.resolve({
            ok: true,
            data: { cards: [sharedCard], hasMore: false, totalCount: 5 },
          });
        }
        return Promise.resolve({
          ok: true,
          data: { cards: [sharedCard], hasMore: false, totalCount: 3 },
        });
      }
      if (req.type === 'bui:library-fav-remove') {
        return new Promise((resolve) => {
          resolveRemove = resolve;
        });
      }
      return Promise.resolve({ ok: true, data: {} });
    });
    stubBrowserAndDom(sendMessageMock);

    const { container, unmount } = render(
      React.createElement(LibraryApp, {
        currentUrl: 'https://www.bilibili.com/history?tab=favorites',
        systemPrefersDark: false,
        updateShadowTokens: vi.fn(),
      }),
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // Click remove on Folder A's card (keeps request in flight)
    const removeBtn = container.querySelector(
      'button[title="移出当前收藏夹"]',
    ) as HTMLButtonElement;
    expect(removeBtn).toBeTruthy();
    await act(async () => {
      fireEvent.click(removeBtn);
    });

    // Switch to Folder B while Folder A's removal is still in flight
    const folderButtons = Array.from(container.querySelectorAll('button.bui-folder-pill'));
    const folderBBtn = folderButtons.find((b) => b.textContent?.includes('Folder B'));
    expect(folderBBtn).toBeTruthy();
    await act(async () => {
      fireEvent.click(folderBBtn!);
      await new Promise((r) => setTimeout(r, 0));
    });

    // Resolve Folder A's removal now that Folder B is active
    await act(async () => {
      resolveRemove({ ok: true, data: { deleted: true } });
      await new Promise((r) => setTimeout(r, 0));
    });

    // Folder B's card with the same ID must NOT be removed from the active list
    expect(container.querySelectorAll('.bui-lib-card')).toHaveLength(1);
    expect(container.textContent).toContain('Shared Card Across Folders');

    // Folder A's mediaCount should decrement from 5 -> 4, while Folder B stays at 3
    const updatedFolders = Array.from(container.querySelectorAll('button.bui-folder-pill'));
    const folderACount = updatedFolders
      .find((b) => b.textContent?.includes('Folder A'))
      ?.querySelector('.bui-folder-count')?.textContent;
    const folderBCount = updatedFolders
      .find((b) => b.textContent?.includes('Folder B'))
      ?.querySelector('.bui-folder-count')?.textContent;
    expect(folderACount).toBe('4');
    expect(folderBCount).toBe('3');

    unmount();
  });

  it('resets LibraryVideoCard isMuted back to true when stopPlayback runs between hover sessions', async () => {
    vi.useFakeTimers();
    const sendMessageMock = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        url: 'https://cdn.example.com/preview-1.mp4',
        backupUrls: ['', 'https://cdn.example.com/preview-2.mp4'],
      },
    });
    stubBrowserAndDom(sendMessageMock);

    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});

    const card = makeLibraryCard({ bvid: 'BV1MUTE01', cid: 777 });
    const { container, unmount } = render(
      React.createElement(LibraryVideoCard, {
        card,
        openInNewTab: true,
        hoverPreviewEnabled: true,
        isPreviewActive: true,
        removeTitle: '移出',
        onRemove: vi.fn(),
        onPreviewStart: vi.fn(),
        onPreviewStop: vi.fn(),
      }),
    );

    const cardEl = container.querySelector('.bui-lib-card') as HTMLElement;
    expect(cardEl).toBeTruthy();

    // First hover session
    await act(async () => {
      fireEvent.mouseEnter(cardEl);
      await vi.advanceTimersByTimeAsync(350);
    });

    const video1 = container.querySelector('video.bui-preview-video') as HTMLVideoElement;
    expect(video1).toBeTruthy();
    await act(async () => {
      fireEvent.playing(video1);
    });

    const muteBtn1 = container.querySelector('button[title="开启预览声音"]') as HTMLButtonElement;
    expect(muteBtn1).toBeTruthy();
    expect(video1.muted).toBe(true);

    // Unmute during first session
    await act(async () => {
      fireEvent.click(muteBtn1);
    });
    expect(container.querySelector('button[title="静音预览"]')).toBeTruthy();
    expect(video1.muted).toBe(false);

    // Leave card -> stopPlayback must reset isMuted to true
    await act(async () => {
      fireEvent.mouseLeave(cardEl);
    });

    // Second hover session must start muted again
    await act(async () => {
      fireEvent.mouseEnter(cardEl);
      await vi.advanceTimersByTimeAsync(350);
    });

    const video2 = container.querySelector('video.bui-preview-video') as HTMLVideoElement;
    expect(video2).toBeTruthy();
    await act(async () => {
      fireEvent.playing(video2);
    });

    expect(container.querySelector('button[title="开启预览声音"]')).toBeTruthy();
    expect(video2.muted).toBe(true);

    unmount();
  });
});
