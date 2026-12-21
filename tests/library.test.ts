import { describe, expect, it } from 'vitest';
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
});
