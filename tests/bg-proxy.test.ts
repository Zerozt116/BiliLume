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
});
