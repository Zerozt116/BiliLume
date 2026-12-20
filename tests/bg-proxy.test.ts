import { describe, expect, it, vi } from 'vitest';
import { createBgProxyHandler } from '../src/utils/bg-proxy';

describe('createBgProxyHandler', () => {
  it('caches unread count within 60s TTL and refreshes after expiry', async () => {
    let now = 1000;
    const fetcher = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 0, data: { reply: 2, at: 1, like: 3, sys_msg: 0 } }), {
        status: 200,
      }),
    );

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => now });

    const r1 = await handler({ type: 'bui:unread-count' });
    const r2 = await handler({ type: 'bui:unread-count' });

    expect(r1).toEqual({ ok: true, data: { reply: 2, at: 1, like: 3, sysMsg: 0, total: 6 } });
    expect(r2).toEqual(r1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    now += 61_000;
    await handler({ type: 'bui:unread-count' });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('caps watchlater preview to 8 items and handles network errors gracefully', async () => {
    const items = Array.from({ length: 12 }, (_, idx) => ({
      bvid: `BV1TEST${idx}`,
      title: `Video ${idx}`,
      pic: `https://i0.hdslb.com/bfs/archive/${idx}.jpg`,
      duration: 125,
      owner: { name: `UP${idx}` },
    }));

    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 0, data: { count: 12, list: items } }), { status: 200 }),
      )
      .mockRejectedValueOnce(new Error('network down'));

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => 5000 });

    const okRes = await handler({ type: 'bui:watchlater-preview' });
    expect(okRes.ok).toBe(true);
    if (okRes.ok && 'items' in okRes.data) {
      expect(okRes.data.items).toHaveLength(8);
      expect(okRes.data.total).toBe(12);
    }

    const errRes = await handler({ type: 'bui:search-suggest', term: 'vue' });
    expect(errRes).toEqual({ ok: false, error: 'network down' });
  });

  it('signs recommend feed with cached WBI keys and invalidates watchlater cache on toggle', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/x/web-interface/nav')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              wbi_img: {
                img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
                sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/web-interface/wbi/index/top/feed/rcmd')) {
        expect(url).toContain('w_rid=');
        expect(url).toContain('wts=');
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              item: [
                {
                  bvid: 'BV1REC0001',
                  goto: 'av',
                  title: 'Recommended',
                  pic: 'https://i0.hdslb.com/bfs/archive/r.jpg',
                  duration: 200,
                  stat: { view: 12000, danmaku: 50 },
                  owner: { mid: 1, name: 'UP1', face: '' },
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/v2/history/toview/web')) {
        return new Response(JSON.stringify({ code: 0, data: { count: 1, list: [] } }), {
          status: 200,
        });
      }
      if (url.includes('/x/v2/history/toview/add')) {
        return new Response(JSON.stringify({ code: 0 }), { status: 200 });
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => 10_000 });

    const rcmd = await handler({ type: 'bui:home-feed', tab: 'recommend', page: 1 });
    expect(rcmd.ok).toBe(true);
    if (rcmd.ok && 'cards' in rcmd.data) {
      expect(rcmd.data.cards).toHaveLength(1);
      expect(rcmd.data.cards[0]?.bvid).toBe('BV1REC0001');
    }

    await handler({ type: 'bui:watchlater-preview' });
    const toggled = await handler({
      type: 'bui:watchlater-toggle',
      bvid: 'BV1REC0001',
      add: true,
      csrf: 'csrf_token',
    });
    expect(toggled).toEqual({ ok: true, data: { added: true } });

    // Next preview call must refetch because cache was invalidated
    await handler({ type: 'bui:watchlater-preview' });
    const previewCalls = fetcher.mock.calls.filter((c) =>
      String(c[0]).includes('/x/v2/history/toview/web'),
    );
    expect(previewCalls).toHaveLength(2);
  });
});
