import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HomeApp from '../entrypoints/home.content/HomeApp';
import HomeFilterPanel from '../entrypoints/home.content/components/HomeFilterPanel';
import VideoCard from '../entrypoints/home.content/components/VideoCard';
import {
  filterHomeCards,
  formatCount,
  formatDuration,
  normalizeBangumiItems,
  normalizeFollowingItems,
  normalizeHttpsUrl,
  normalizePopularItems,
  normalizeRecommendItems,
  optimizeBiliCover,
  pushDismissedBvid,
  removeDismissedBvid,
  type HomeVideoCard,
} from '../src/adapters/home/feed';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';

describe('formatters and cover optimizer', () => {
  it('formats counts, durations, and optimizes hdslb cover URLs', () => {
    expect(formatCount(950)).toBe('950');
    expect(formatCount(18420)).toBe('1.8万');
    expect(formatCount(125_000_000)).toBe('1.3亿');

    expect(formatDuration(85)).toBe('01:25');
    expect(formatDuration(3661)).toBe('1:01:01');

    expect(optimizeBiliCover('http://i0.hdslb.com/bfs/archive/abc.jpg')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg@672w_378h_1c.webp',
    );
    expect(optimizeBiliCover('https://i0.hdslb.com/bfs/archive/abc.jpg@480w.webp')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg@480w.webp',
    );
  });
});

describe('feed normalizers', () => {
  it('normalizes recommend items and strips ad/live/banner entries', () => {
    const cards = normalizeRecommendItems([
      {
        id: 101,
        bvid: 'BV1GOOD0001',
        cid: 556677,
        goto: 'av',
        title: 'Clean UI Design',
        pic: 'http://i0.hdslb.com/bfs/archive/1.jpg',
        duration: 605,
        pubdate: 1700000000,
        stat: { view: 52000, danmaku: 320 },
        owner: { mid: 42, name: 'DesignLab', face: 'http://i0.hdslb.com/bfs/face/1.jpg' },
        rcmd_reason: { content: '高点赞量' },
      },
      { id: 102, bvid: '', goto: 'ad', title: 'Sponsored Ad' },
      { id: 103, bvid: 'BV1LIVE0001', goto: 'live', title: 'Live Promo' },
    ]);

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      id: 'BV1GOOD0001',
      bvid: 'BV1GOOD0001',
      cid: 556677,
      kind: 'video',
      title: 'Clean UI Design',
      durationSec: 605,
      durationText: '10:05',
      views: 52000,
      danmaku: 320,
      authorName: 'DesignLab',
      authorMid: 42,
      badge: '高点赞量',
      href: 'https://www.bilibili.com/video/BV1GOOD0001',
    });
  });

  it('normalizes following dynamic archive items with pagination metadata', () => {
    const res = normalizeFollowingItems({
      has_more: true,
      offset: 'cursor_99',
      items: [
        {
          id_str: 'dyn_1',
          type: 'DYNAMIC_TYPE_AV',
          modules: {
            module_author: {
              mid: 7,
              name: 'CreatorA',
              face: '//i0.hdslb.com/bfs/face/7.jpg',
              pub_ts: 1700001000,
            },
            module_dynamic: {
              major: {
                type: 'MAJOR_TYPE_ARCHIVE',
                archive: {
                  bvid: 'BV1DYN0001',
                  title: 'Following Video',
                  cover: 'https://i0.hdslb.com/bfs/archive/d.jpg',
                  duration_text: '08:20',
                  stat: { play: '12.5万', danmaku: '400' },
                  jump_url: '//www.bilibili.com/video/BV1DYN0001',
                },
              },
            },
          },
        },
        { id_str: 'dyn_2', type: 'DYNAMIC_TYPE_WORD', modules: {} },
      ],
    });

    expect(res.hasMore).toBe(true);
    expect(res.nextOffset).toBe('cursor_99');
    expect(res.cards).toHaveLength(1);
    expect(res.cards[0]).toMatchObject({
      bvid: 'BV1DYN0001',
      durationSec: 500,
      views: 125000,
      authorName: 'CreatorA',
    });
  });

  it('normalizes popular and bangumi items', () => {
    const popular = normalizePopularItems([
      {
        bvid: 'BV1POP0001',
        title: 'Hot Video',
        pic: 'https://i0.hdslb.com/bfs/archive/p.jpg',
        duration: 180,
        pubdate: 1700002000,
        stat: { view: 990000, danmaku: 5000 },
        owner: { mid: 99, name: 'HotUP', face: '' },
        rcmd_reason: { content: '百万播放' },
      },
    ]);
    expect(popular).toHaveLength(1);
    expect(popular[0]?.badge).toBe('百万播放');

    const bangumi = normalizeBangumiItems([
      {
        season_id: 43210,
        title: 'Anime Show',
        cover: 'https://i0.hdslb.com/bfs/bangumi/a.jpg',
        badge: '独家',
        rating: { score: 9.6 },
        stat: { view: 1200000, danmaku: 55000 },
        new_ep: { index_show: '更新至第12话' },
        url: 'https://www.bilibili.com/bangumi/play/ss43210',
      },
    ]);
    expect(bangumi).toHaveLength(1);
    expect(bangumi[0]).toMatchObject({
      kind: 'bangumi',
      title: 'Anime Show',
      badge: '9.6分',
      durationText: '更新至第12话',
      href: 'https://www.bilibili.com/bangumi/play/ss43210',
    });
  });
});

describe('filterHomeCards & LRU dismissed BVIDs', () => {
  const sampleCards: HomeVideoCard[] = [
    {
      id: 'BV1A',
      bvid: 'BV1A',
      cid: 111,
      kind: 'video',
      title: 'TypeScript Architecture Guide',
      cover: '',
      durationSec: 600,
      durationText: '10:00',
      views: 50000,
      danmaku: 100,
      pubdate: 1700000000,
      authorName: 'GoodUP',
      authorMid: 1,
      authorFace: '',
      badge: '',
      href: 'https://www.bilibili.com/video/BV1A',
    },
    {
      id: 'BV1B',
      bvid: 'BV1B',
      cid: 222,
      kind: 'video',
      title: 'Clickbait Title Here',
      cover: '',
      durationSec: 30,
      durationText: '00:30',
      views: 500,
      danmaku: 1,
      pubdate: 1700000000,
      authorName: 'SpamUP',
      authorMid: 2,
      authorFace: '',
      badge: '',
      href: 'https://www.bilibili.com/video/BV1B',
    },
    {
      id: 'BV1C',
      bvid: 'BV1C',
      cid: 333,
      kind: 'video',
      title: 'Dismissed Video',
      cover: '',
      durationSec: 500,
      durationText: '08:20',
      views: 80000,
      danmaku: 200,
      pubdate: 1700000000,
      authorName: 'OtherUP',
      authorMid: 3,
      authorFace: '',
      badge: '',
      href: 'https://www.bilibili.com/video/BV1C',
    },
  ];

  it('filters by dismissed BVIDs, minViews, minDurationSec, keywords, and blocked UPs', () => {
    const filtered = filterHomeCards(
      sampleCards,
      {
        ...DEFAULT_SETTINGS.features.homeFilters,
        minViews: 1000,
        minDurationSec: 60,
        blockedKeywords: ['clickbait'],
        blockedUpNames: ['spamup'],
      },
      new Set(['BV1C']),
    );
    expect(filtered.map((c) => c.bvid)).toEqual(['BV1A']);
  });

  it('caps dismissed BVIDs at 500 LRU items and supports undo removal', () => {
    const many = Array.from({ length: 505 }, (_, i) => `BV1_${i}`);
    const next = pushDismissedBvid(many, 'BV1_NEW');
    expect(next).toHaveLength(500);
    expect(next[0]).toBe('BV1_NEW');
    expect(removeDismissedBvid(next, 'BV1_NEW')[0]).toBe('BV1_0');
  });

  it('rejects non-https schemes in normalizeHttpsUrl and filters 0-view/0-duration videos', () => {
    expect(normalizeHttpsUrl('javascript:alert(1)')).toBe('');
    expect(normalizeHttpsUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(normalizeHttpsUrl('bilibili://article/12345')).toBe('');
    expect(normalizeHttpsUrl('//i0.hdslb.com/a.jpg')).toBe('https://i0.hdslb.com/a.jpg');
    expect(normalizeHttpsUrl('http://www.bilibili.com/video/BV1x')).toBe(
      'https://www.bilibili.com/video/BV1x',
    );

    const zeroCard: HomeVideoCard = {
      ...sampleCards[0]!,
      id: 'BV1ZERO',
      bvid: 'BV1ZERO',
      views: 0,
      durationSec: 0,
    };
    const filtered = filterHomeCards(
      [zeroCard],
      { ...DEFAULT_SETTINGS.features.homeFilters, minViews: 100, minDurationSec: 30 },
      new Set(),
    );
    expect(filtered).toHaveLength(0);
  });
});

describe('HomeApp floating refresh button on scroll', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
    document.documentElement.removeAttribute('data-bui-home-native');
    document.documentElement.removeAttribute('data-bui-native-peek');
  });

  it('shows floating refresh button after scrolling down and refreshes feed + scrolls to top on click', async () => {
    const sendMessageMock = vi.fn().mockResolvedValue({
      ok: true,
      data: { cards: [], hasMore: false },
    });
    const scrollToMock = vi.fn();

    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: { addListener: vi.fn() },
      },
      runtime: { sendMessage: sendMessageMock },
    });
    vi.stubGlobal('scrollTo', scrollToMock);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );

    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });

    const { container, unmount } = render(
      <HomeApp
        currentUrl="https://www.bilibili.com/"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    const fab = container.querySelector('.bui-floating-refresh-btn') as HTMLButtonElement;
    expect(fab).not.toBeNull();
    expect(fab.classList.contains('is-visible')).toBe(false);

    // Scroll down past threshold -> floating refresh button becomes visible
    await act(async () => {
      Object.defineProperty(window, 'scrollY', { value: 480, configurable: true, writable: true });
      window.dispatchEvent(new Event('scroll'));
    });

    expect(fab.classList.contains('is-visible')).toBe(true);
    expect(fab.textContent).toBe('');
    expect(fab.getAttribute('aria-label')).toBe('刷新推荐内容');

    const prevCalls = sendMessageMock.mock.calls.length;
    await act(async () => {
      fireEvent.click(fab);
    });

    expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(sendMessageMock.mock.calls.length).toBe(prevCalls + 1);
    expect(sendMessageMock.mock.calls.at(-1)?.[0]).toEqual({
      type: 'bui:home-feed',
      tab: 'recommend',
      page: 1,
      offset: '',
    });

    // Enter Native Peek -> hides floating refresh; exiting Native Peek while scrolled down restores it immediately
    const peekBtn = Array.from(container.querySelectorAll('button.bui-tab-btn')).find((b) =>
      b.textContent?.includes('原版视图'),
    );
    expect(peekBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(peekBtn!);
    });
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');

    const returnBtn = container.querySelector('.bui-native-return-btn') as HTMLButtonElement;
    expect(returnBtn).not.toBeNull();
    await act(async () => {
      fireEvent.click(returnBtn);
    });
    expect(document.documentElement.hasAttribute('data-bui-native-peek')).toBe(false);
    expect(
      container.querySelector('.bui-floating-refresh-btn')?.classList.contains('is-visible'),
    ).toBe(true);

    unmount();
  });

  it('scopes floating refresh disabled opacity to .is-visible so loading at top never ghosts the button', async () => {
    const fsMod = 'node:fs';
    const pathMod = 'node:path';
    const urlMod = 'node:url';
    const fs = (await import(/* @vite-ignore */ fsMod)) as {
      readFileSync(p: string, enc: 'utf8'): string;
    };
    const path = (await import(/* @vite-ignore */ pathMod)) as {
      resolve(...parts: string[]): string;
      dirname(p: string): string;
    };
    const { fileURLToPath } = (await import(/* @vite-ignore */ urlMod)) as {
      fileURLToPath(url: string): string;
    };
    const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const homeCss = fs.readFileSync(
      path.resolve(rootDir, 'entrypoints/home.content/style.css'),
      'utf8',
    );

    expect(homeCss).toContain('.bui-floating-refresh-btn.is-visible:disabled');
    expect(homeCss).not.toMatch(/\.bui-floating-refresh-btn:disabled\s*\{/);
    expect(homeCss).toContain('visibility: hidden;');
    expect(homeCss).toMatch(/@layer\s+components\s*\{[\s\S]*?\.bui-small-btn:hover\s*\{\s*background:\s*var\(--bui-accent-hover\);/);
  });

  it('resets loadingMore cleanly when a reset refresh interrupts an in-flight append request', async () => {
    let resolveAppend!: (v: unknown) => void;
    let callIdx = 0;
    const sendMessageMock = vi.fn((req: { page?: number }) => {
      callIdx++;
      if (callIdx === 1) {
        return Promise.resolve({
          ok: true,
          data: {
            hasMore: true,
            cards: [
              {
                id: 'BV1INIT',
                bvid: 'BV1INIT',
                cid: 1,
                title: 'Init Video',
                cover: '',
                durationSec: 120,
                durationText: '02:00',
                views: 1000,
                danmaku: 10,
                authorName: 'UP',
                authorMid: 1,
                authorFace: '',
                pubdate: 1700000000,
                href: 'https://www.bilibili.com/video/BV1INIT',
                kind: 'video',
              },
            ],
          },
        });
      }
      if (callIdx === 2 && req.page === 2) {
        return new Promise((resolve) => {
          resolveAppend = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        data: {
          hasMore: true,
          cards: [
            {
              id: `BV1P${callIdx}`,
              bvid: `BV1P${callIdx}`,
              cid: callIdx,
              title: `Video ${callIdx}`,
              cover: '',
              durationSec: 120,
              durationText: '02:00',
              views: 2000,
              danmaku: 20,
              authorName: 'UP',
              authorMid: 1,
              authorFace: '',
              pubdate: 1700000000,
              href: `https://www.bilibili.com/video/BV1P${callIdx}`,
              kind: 'video',
            },
          ],
        },
      });
    });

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
    vi.stubGlobal('scrollTo', vi.fn());

    const { container, unmount } = render(
      <HomeApp
        currentUrl="https://www.bilibili.com/"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
      />,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // 1. Start an 'append' load (loadingMore becomes true and stays in flight)
    const loadMoreBtn = container.querySelector(
      '.bui-loadmore-wrap button.bui-ghost-btn',
    ) as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(loadMoreBtn);
    });
    expect(loadMoreBtn.disabled).toBe(true);

    // 2. Interrupt with 'reset' refresh before 'append' resolves
    const refreshBtn = Array.from(container.querySelectorAll('button.bui-tab-btn')).find((b) =>
      b.textContent?.includes('换一换'),
    );
    await act(async () => {
      fireEvent.click(refreshBtn!);
      await new Promise((r) => setTimeout(r, 0));
    });

    // Resolve stale append late
    await act(async () => {
      resolveAppend({ ok: true, data: { hasMore: true, cards: [] } });
      await new Promise((r) => setTimeout(r, 0));
    });

    // 3. loadingMore must NOT be wedged; Load More button is enabled and triggers next append
    const loadMoreAfter = container.querySelector(
      '.bui-loadmore-wrap button.bui-ghost-btn',
    ) as HTMLButtonElement;
    expect(loadMoreAfter.disabled).toBe(false);
    const callsBefore = sendMessageMock.mock.calls.length;
    await act(async () => {
      fireEvent.click(loadMoreAfter);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(sendMessageMock.mock.calls.length).toBe(callsBefore + 1);

    unmount();
  });
});

describe('Home regressions: IME guard, refresh errors, watch-later dedup, CSRF, and VideoCard preview', () => {
  const makeCard = (id: string, title = `Video ${id}`): HomeVideoCard => ({
    id,
    bvid: id,
    cid: 101,
    kind: 'video',
    title,
    cover: 'https://i0.hdslb.com/bfs/archive/test.jpg',
    durationSec: 180,
    durationText: '03:00',
    views: 12000,
    danmaku: 50,
    pubdate: 1700000000,
    authorName: 'TestUP',
    authorMid: 123,
    authorFace: '',
    badge: '',
    href: `https://www.bilibili.com/video/${id}`,
  });

  const stubHomeBrowser = (sendMessageMock: ReturnType<typeof vi.fn>) => {
    const storageSetMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('browser', {
      runtime: { sendMessage: sendMessageMock },
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
          set: storageSetMock,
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
        unobserve() {}
      },
    );
    vi.stubGlobal('scrollTo', vi.fn());
    return { storageSetMock };
  };

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.cookie = 'bili_jct=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('HomeFilterPanel ignores Enter during IME composition (isComposing / keyCode 229) and omits redundant bui-small-btn on TextureButton', async () => {
    const { storageSetMock } = stubHomeBrowser(vi.fn());

    const { container, unmount } = render(
      <HomeFilterPanel
        filters={DEFAULT_SETTINGS.features.homeFilters}
        dismissedCount={0}
        onClearDismissed={vi.fn()}
      />,
    );

    // TextureButton accent buttons should not carry redundant bui-small-btn class
    expect(container.querySelectorAll('.bui-small-btn')).toHaveLength(0);

    const minViewsInput = container.querySelector('input[placeholder="最低播放量"]') as HTMLInputElement;
    const minDurationInput = container.querySelector(
      'input[placeholder="最短时长(秒)"]',
    ) as HTMLInputElement;
    const keywordInput = container.querySelector(
      'input[placeholder="输入关键词按回车"]',
    ) as HTMLInputElement;
    const upInput = container.querySelector(
      'input[placeholder="输入 UP 主昵称"]',
    ) as HTMLInputElement;

    fireEvent.change(minViewsInput, { target: { value: '5000' } });
    fireEvent.change(minDurationInput, { target: { value: '90' } });
    fireEvent.change(keywordInput, { target: { value: '标题党' } });
    fireEvent.change(upInput, { target: { value: '测试UP' } });

    // Dispatch Enter with isComposing: true on all 4 inputs -> must NOT submit
    for (const input of [minViewsInput, minDurationInput, keywordInput, upInput]) {
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'isComposing', { value: true });
      await act(async () => {
        input.dispatchEvent(ev);
      });
    }
    expect(keywordInput.value).toBe('标题党');
    expect(upInput.value).toBe('测试UP');
    expect(storageSetMock).not.toHaveBeenCalled();

    // Dispatch Enter with keyCode: 229 on all 4 inputs -> must NOT submit
    for (const input of [minViewsInput, minDurationInput, keywordInput, upInput]) {
      await act(async () => {
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
      });
    }
    expect(keywordInput.value).toBe('标题党');
    expect(upInput.value).toBe('测试UP');
    expect(storageSetMock).not.toHaveBeenCalled();

    // Normal Enter submits keywordDraft & upDraft
    await act(async () => {
      fireEvent.keyDown(keywordInput, { key: 'Enter' });
      fireEvent.keyDown(upInput, { key: 'Enter' });
      await Promise.resolve();
    });
    expect(keywordInput.value).toBe('');
    expect(upInput.value).toBe('');
    expect(storageSetMock).toHaveBeenCalled();

    unmount();
  });

  it('HomeApp preserves pagination and surfaces a toast when refresh fails while cards are displayed', async () => {
    let callIdx = 0;
    const sendMessageMock = vi.fn(() => {
      callIdx++;
      if (callIdx === 1) {
        return Promise.resolve({
          ok: true,
          data: { cards: [makeCard('BV1PAGE1')], hasMore: true, nextOffset: 'cursor_1' },
        });
      }
      if (callIdx === 2) {
        return Promise.resolve({
          ok: true,
          data: { cards: [makeCard('BV1PAGE2')], hasMore: true, nextOffset: 'cursor_2' },
        });
      }
      if (callIdx === 3) {
        return Promise.resolve({ ok: false, error: '网络超时' });
      }
      return Promise.resolve({
        ok: true,
        data: { cards: [makeCard('BV1PAGE3')], hasMore: false, nextOffset: 'cursor_3' },
      });
    });
    stubHomeBrowser(sendMessageMock);

    const { container, unmount } = render(
      <HomeApp
        currentUrl="https://www.bilibili.com/"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
      />,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // Append page 2
    const loadMoreBtn = container.querySelector(
      '.bui-loadmore-wrap button.bui-ghost-btn',
    ) as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(loadMoreBtn);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(sendMessageMock).toHaveBeenNthCalledWith(2, {
      type: 'bui:home-feed',
      tab: 'recommend',
      page: 2,
      offset: 'cursor_1',
    });

    // Trigger refresh (fails) -> cards remain, toast is shown, pagination refs are preserved
    const refreshBtn = Array.from(container.querySelectorAll('button.bui-tab-btn')).find((b) =>
      b.textContent?.includes('换一换'),
    );
    await act(async () => {
      fireEvent.click(refreshBtn!);
      await new Promise((r) => setTimeout(r, 0));
    });

    const toast = container.querySelector('[role="status"]');
    expect(toast?.textContent).toContain('网络超时');
    expect(container.querySelectorAll('.bui-vcard')).toHaveLength(2);

    // Next append must continue from page 3 and cursor_2 (NOT reset to page 2 / empty offset)
    const loadMoreAfter = container.querySelector(
      '.bui-loadmore-wrap button.bui-ghost-btn',
    ) as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(loadMoreAfter);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(sendMessageMock).toHaveBeenNthCalledWith(4, {
      type: 'bui:home-feed',
      tab: 'recommend',
      page: 3,
      offset: 'cursor_2',
    });

    unmount();
  });

  it('HomeApp deduplicates rapid Watch Later clicks and handles malformed CSRF cookies safely', async () => {
    let resolveWatchLater!: (v: unknown) => void;
    const sendMessageMock = vi.fn((req: { type: string }) => {
      if (req.type === 'bui:home-feed') {
        return Promise.resolve({
          ok: true,
          data: { cards: [makeCard('BV1WL001')], hasMore: false },
        });
      }
      if (req.type === 'bui:watchlater-toggle') {
        return new Promise((resolve) => {
          resolveWatchLater = resolve;
        });
      }
      return Promise.resolve({ ok: true, data: {} });
    });
    stubHomeBrowser(sendMessageMock);

    // Malformed percent-encoded cookie that would throw URIError in bare decodeURIComponent
    document.cookie = 'bili_jct=%E0%A4%A; path=/';

    const { container, unmount } = render(
      <HomeApp
        currentUrl="https://www.bilibili.com/"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
      />,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const wlBtn = container.querySelector(
      'button[title="加入稍后再看"]',
    ) as HTMLButtonElement;
    expect(wlBtn).not.toBeNull();

    // Double-click while first request is in flight -> only 1 proxy call sent with raw fallback CSRF
    await act(async () => {
      fireEvent.click(wlBtn);
      fireEvent.click(wlBtn);
    });

    const wlCalls = sendMessageMock.mock.calls.filter(
      (c) => (c[0] as { type: string }).type === 'bui:watchlater-toggle',
    );
    expect(wlCalls).toHaveLength(1);
    expect(wlCalls[0]?.[0]).toEqual({
      type: 'bui:watchlater-toggle',
      bvid: 'BV1WL001',
      add: true,
      csrf: '%E0%A4%A',
    });

    // Resolve first request -> lock released, subsequent click is allowed
    await act(async () => {
      resolveWatchLater({ ok: true, data: { added: true } });
      await new Promise((r) => setTimeout(r, 0));
    });

    const removeBtn = container.querySelector(
      'button[title="移出稍后再看"]',
    ) as HTMLButtonElement;
    expect(removeBtn).not.toBeNull();
    await act(async () => {
      fireEvent.click(removeBtn);
    });
    const wlCallsAfter = sendMessageMock.mock.calls.filter(
      (c) => (c[0] as { type: string }).type === 'bui:watchlater-toggle',
    );
    expect(wlCallsAfter).toHaveLength(2);

    unmount();
  });

  it('VideoCard resets isMuted on mouseleave and handles empty preview/backupUrls cleanly', async () => {
    vi.useFakeTimers();
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});

    try {
      // 1. isMuted resets to true after mouseleave
      const sendMessageMock = vi.fn().mockResolvedValue({
        ok: true,
        data: { url: 'https://cdn.example.com/preview1.mp4', backupUrls: [''] },
      });
      stubHomeBrowser(sendMessageMock);

      const card1 = makeCard('BV1MUTE01');
      const { container, unmount } = render(
        <VideoCard
          card={card1}
          openInNewTab={false}
          inWatchLater={false}
          hoverPreviewEnabled={true}
          isPreviewActive={true}
          onToggleWatchLater={vi.fn()}
          onDismiss={vi.fn()}
          onPreviewStart={vi.fn()}
          onPreviewStop={vi.fn()}
        />,
      );

      const vcard = container.querySelector('.bui-vcard') as HTMLElement;
      await act(async () => {
        fireEvent.mouseEnter(vcard);
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });

      const video1 = container.querySelector('video.bui-preview-video') as HTMLVideoElement;
      expect(video1).not.toBeNull();
      expect(video1.muted).toBe(true);

      await act(async () => {
        fireEvent.playing(video1);
      });

      const unmuteBtn = container.querySelector(
        'button[title="开启预览声音"]',
      ) as HTMLButtonElement;
      expect(unmuteBtn).not.toBeNull();
      await act(async () => {
        fireEvent.click(unmuteBtn);
      });
      expect(video1.muted).toBe(false);
      expect(container.querySelector('button[title="静音预览"]')).not.toBeNull();

      // Mouseleave stops playback and resets isMuted -> re-hover must start muted again
      await act(async () => {
        fireEvent.mouseLeave(vcard);
      });
      await act(async () => {
        fireEvent.mouseEnter(vcard);
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });
      const video2 = container.querySelector('video.bui-preview-video') as HTMLVideoElement;
      expect(video2).not.toBeNull();
      expect(video2.muted).toBe(true);

      // Firing error on video2 when only backup URL was empty string should clear loading & evict cache
      const callsBeforeErr = sendMessageMock.mock.calls.length;
      await act(async () => {
        fireEvent.error(video2);
      });
      expect(container.querySelector('.bui-preview-loading')).toBeNull();

      // Re-hovering after cache eviction triggers a new fetch
      await act(async () => {
        fireEvent.mouseLeave(vcard);
        fireEvent.mouseEnter(vcard);
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });
      expect(sendMessageMock.mock.calls.length).toBe(callsBeforeErr + 1);

      // 2. Completely empty url + backupUrls clears loading without mounting <video>
      unmount();
      const sendEmptyMock = vi.fn().mockResolvedValue({
        ok: true,
        data: { url: '', backupUrls: ['', ''] },
      });
      stubHomeBrowser(sendEmptyMock);

      const card2 = makeCard('BV1EMPTY02');
      const { container: container2, unmount: unmount2 } = render(
        <VideoCard
          card={card2}
          openInNewTab={false}
          inWatchLater={false}
          hoverPreviewEnabled={true}
          isPreviewActive={true}
          onToggleWatchLater={vi.fn()}
          onDismiss={vi.fn()}
          onPreviewStart={vi.fn()}
          onPreviewStop={vi.fn()}
        />,
      );

      const vcard2 = container2.querySelector('.bui-vcard') as HTMLElement;
      await act(async () => {
        fireEvent.mouseEnter(vcard2);
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });
      expect(container2.querySelector('video.bui-preview-video')).toBeNull();
      expect(container2.querySelector('.bui-preview-loading')).toBeNull();

      unmount2();
    } finally {
      playSpy.mockRestore();
      pauseSpy.mockRestore();
      loadSpy.mockRestore();
    }
  });

  it('HomeApp renders Frame-1 shimmer skeletons synchronously before feed resolves and transitions to video cards', async () => {
    let resolveFeed!: (v: unknown) => void;
    const sendMessageMock = vi.fn((req: { type: string }) => {
      if (req.type === 'bui:home-feed') {
        return new Promise((resolve) => {
          resolveFeed = resolve;
        });
      }
      return Promise.resolve({ ok: true, data: {} });
    });
    stubHomeBrowser(sendMessageMock);

    const { container, unmount } = render(
      <HomeApp
        currentUrl="https://www.bilibili.com/"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
      />,
    );

    // Synchronously on initial render (before bui:home-feed resolves), 12 shimmer skeletons are shown
    expect(container.querySelectorAll('.bui-skel-box')).toHaveLength(12);
    expect(container.querySelectorAll('.bui-vcard a')).toHaveLength(0);
    expect(sendMessageMock).toHaveBeenCalledWith({
      type: 'bui:home-feed',
      tab: 'recommend',
      page: 1,
      offset: '',
    });

    // Resolve feed -> skeletons disappear and video cards render cleanly
    await act(async () => {
      resolveFeed({
        ok: true,
        data: {
          cards: [makeCard('BV1FRAME1A', 'Frame One Video A'), makeCard('BV1FRAME1B', 'Frame One Video B')],
          hasMore: true,
        },
      });
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(container.querySelectorAll('.bui-skel-box')).toHaveLength(0);
    expect(container.querySelectorAll('.bui-vcard')).toHaveLength(2);
    expect(container.textContent).toContain('Frame One Video A');
    expect(container.textContent).toContain('Frame One Video B');

    unmount();
  });
});
