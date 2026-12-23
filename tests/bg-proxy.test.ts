import { describe, expect, it, vi } from 'vitest';
import { createBgProxyHandler, isTrustedSender } from '../src/utils/bg-proxy';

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

  it('fetches WBI-signed HTML5 MP4 hover preview with HTTPS upgrade, pagelist cid fallback, and DASH fallback', async () => {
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
      if (url.includes('/x/player/pagelist')) {
        return new Response(JSON.stringify({ code: 0, data: [{ cid: 778899 }] }), { status: 200 });
      }
      if (url.includes('/x/player/wbi/playurl') && url.includes('bvid=BV1MP4')) {
        expect(url).toContain('platform=html5');
        expect(url).toContain('fnval=1');
        expect(url).toContain('w_rid=');
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              durl: [
                {
                  url: 'http://upos-sz-mirror.bilivideo.com/preview.mp4?token=1',
                  backup_url: ['http://upos-bk.bilivideo.com/preview.mp4?token=1'],
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/player/wbi/playurl') && url.includes('bvid=BV1DASH')) {
        if (url.includes('fnval=1&')) {
          return new Response(JSON.stringify({ code: 0, data: { durl: [] } }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              dash: {
                video: [
                  {
                    codecid: 7,
                    bandwidth: 450000,
                    baseUrl: 'http://upos-dash.bilivideo.com/video.m4s',
                    backupUrl: ['https://upos-dash-bk.bilivideo.com/video.m4s'],
                  },
                ],
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => 20_000 });

    const mp4 = await handler({ type: 'bui:video-preview', bvid: 'BV1MP4', cid: 9988 });
    expect(mp4).toEqual({
      ok: true,
      data: {
        url: 'https://upos-sz-mirror.bilivideo.com/preview.mp4?token=1',
        backupUrls: ['https://upos-bk.bilivideo.com/preview.mp4?token=1'],
      },
    });

    // Cached on second call
    await handler({ type: 'bui:video-preview', bvid: 'BV1MP4', cid: 9988 });
    const mp4Calls = fetcher.mock.calls.filter((c) => String(c[0]).includes('bvid=BV1MP4'));
    expect(mp4Calls).toHaveLength(1);

    // Missing cid -> pagelist lookup -> empty durl -> DASH AVC fallback
    const dash = await handler({ type: 'bui:video-preview', bvid: 'BV1DASH' });
    expect(dash).toEqual({
      ok: true,
      data: {
        url: 'https://upos-dash.bilivideo.com/video.m4s',
        backupUrls: ['https://upos-dash-bk.bilivideo.com/video.m4s'],
      },
    });
  });

  it('proxies library history, favorites, watchlater, and deletion endpoints cleanly', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/x/web-interface/history/cursor')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              cursor: { max: 100, view_at: 1700000000, business: 'archive' },
              list: [
                {
                  title: 'History Video',
                  cover: 'https://i0.hdslb.com/h.jpg',
                  author_name: 'UP',
                  author_mid: 1,
                  view_at: 1700000000,
                  progress: 60,
                  duration: 120,
                  history: { oid: 100, bvid: 'BV1H1', cid: 1, page: 1, business: 'archive' },
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/web-interface/history/search')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              page: { pn: 1, total: 1 },
              list: [
                {
                  title: 'Searched History',
                  cover: 'https://i0.hdslb.com/hs.jpg',
                  author_name: 'UP',
                  author_mid: 1,
                  view_at: 1700000000,
                  progress: -1,
                  duration: 100,
                  history: { oid: 101, bvid: 'BV1HS', cid: 1, page: 1, business: 'archive' },
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/v2/history/delete')) {
        return new Response(JSON.stringify({ code: 0 }), { status: 200 });
      }
      if (url.includes('/x/web-interface/nav')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: { isLogin: true, mid: 8888, uname: 'Tester', face: '' },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/v3/fav/folder/created/list-all')) {
        expect(url).toContain('up_mid=8888');
        return new Response(
          JSON.stringify({
            code: 0,
            data: { list: [{ id: 555, title: '默认收藏夹', media_count: 1 }] },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/v3/fav/resource/list')) {
        expect(url).toContain('media_id=555');
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              has_more: false,
              info: { media_count: 1 },
              medias: [
                {
                  id: 9001,
                  type: 2,
                  bvid: 'BV1FAV',
                  title: 'Fav Video',
                  cover: 'https://i0.hdslb.com/f.jpg',
                  duration: 180,
                  attr: 0,
                  upper: { mid: 2, name: 'FavUP', face: '' },
                  cnt_info: { play: 100, danmaku: 5 },
                  fav_time: 1700000000,
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/v3/fav/resource/batch-del')) {
        return new Response(JSON.stringify({ code: 0 }), { status: 200 });
      }
      if (url.includes('/x/v2/history/toview/web')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              count: 1,
              list: [
                {
                  aid: 77,
                  bvid: 'BV1WL',
                  cid: 88,
                  title: 'WL Video',
                  pic: 'https://i0.hdslb.com/w.jpg',
                  duration: 200,
                  progress: 50,
                  add_at: 1700000000,
                  stat: { view: 500, danmaku: 3 },
                  owner: { mid: 3, name: 'WLUP', face: '' },
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => 30_000 });

    const hist = await handler({ type: 'bui:library-history' });
    expect(hist.ok).toBe(true);
    if (hist.ok && 'cards' in hist.data) {
      expect(hist.data.cards[0]?.bvid).toBe('BV1H1');
    }

    const histSearch = await handler({ type: 'bui:library-history', keyword: 'Searched', page: 1 });
    expect(histSearch.ok).toBe(true);
    if (histSearch.ok && 'cards' in histSearch.data) {
      expect(histSearch.data.cards[0]?.bvid).toBe('BV1HS');
    }

    const histDel = await handler({
      type: 'bui:library-history-delete',
      kid: 'archive_100',
      csrf: 'tok',
    });
    expect(histDel).toEqual({ ok: true, data: { deleted: true } });

    const folders = await handler({ type: 'bui:library-fav-folders' });
    expect(folders.ok).toBe(true);
    if (folders.ok && 'folders' in folders.data) {
      expect(folders.data.folders[0]?.id).toBe(555);
    }

    const favItems = await handler({ type: 'bui:library-fav-items', mediaId: 555, page: 1 });
    expect(favItems.ok).toBe(true);
    if (favItems.ok && 'cards' in favItems.data) {
      expect(favItems.data.cards[0]?.bvid).toBe('BV1FAV');
    }

    const favDel = await handler({
      type: 'bui:library-fav-remove',
      mediaId: 555,
      resourceId: 9001,
      resourceType: 2,
      csrf: 'tok',
    });
    expect(favDel).toEqual({ ok: true, data: { deleted: true } });

    const wl = await handler({ type: 'bui:library-watchlater' });
    expect(wl.ok).toBe(true);
    if (wl.ok && 'cards' in wl.data) {
      expect(wl.data.cards[0]?.bvid).toBe('BV1WL');
    }
  });

  it('fetches and caches video pubdate via /x/web-interface/view without WBI space calls', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/x/web-interface/view?bvid=BV1PUB123')) {
        return new Response(
          JSON.stringify({ code: 0, data: { pubdate: 1730000000, ctime: 1729999000 } }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 200 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetchMock as unknown as typeof fetch });
    const first = await handler({ type: 'bui:video-pubdate', bvid: 'BV1PUB123' });
    const second = await handler({ type: 'bui:video-pubdate', bvid: 'BV1PUB123' });

    expect(first).toEqual({ ok: true, data: { pubdate: 1730000000 } });
    expect(second).toEqual({ ok: true, data: { pubdate: 1730000000 } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('enforces fail-closed isTrustedSender checks on runtimeId and origin', () => {
    const ownId = 'abcdefghijklmnop';
    expect(isTrustedSender(undefined, ownId)).toBe(false);
    expect(isTrustedSender({ url: 'https://www.bilibili.com/' }, ownId)).toBe(false);
    expect(isTrustedSender({ id: ownId }, ownId)).toBe(false);
    expect(isTrustedSender({ id: 'other-ext', url: 'https://www.bilibili.com/' }, ownId)).toBe(false);
    expect(isTrustedSender({ id: ownId, url: 'chrome-extension://other-ext/popup.html' }, ownId)).toBe(
      false,
    );
    expect(isTrustedSender({ id: ownId, url: 'https://notbilibili.com/' }, ownId)).toBe(false);
    expect(isTrustedSender({ id: ownId, url: 'about:blank' }, ownId)).toBe(false);

    expect(isTrustedSender({ id: ownId, url: `chrome-extension://${ownId}/popup.html` }, ownId)).toBe(
      true,
    );
    expect(isTrustedSender({ id: ownId, url: 'moz-extension://1234-5678/popup.html' }, ownId)).toBe(
      true,
    );
    expect(isTrustedSender({ id: ownId, url: 'https://www.bilibili.com/video/BV1xx' }, ownId)).toBe(
      true,
    );
    expect(isTrustedSender({ id: ownId, url: 'https://space.bilibili.com/12345' }, ownId)).toBe(true);
  });

  it('isolates multi-part video preview cache entries by cid and coalesces concurrent /nav requests', async () => {
    let navCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/x/web-interface/nav/stat')) {
        return new Response(JSON.stringify({ code: 0, data: { following: 5, follower: 10 } }), {
          status: 200,
        });
      }
      if (url.includes('/x/web-interface/nav')) {
        navCalls++;
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              isLogin: true,
              mid: 42,
              uname: 'User42',
              face: 'https://i0.hdslb.com/face.jpg',
              wbi_img: {
                img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
                sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/player/wbi/playurl')) {
        const parsed = new URL(url);
        const cid = parsed.searchParams.get('cid');
        return new Response(
          JSON.stringify({
            code: 0,
            data: { durl: [{ url: `https://upos.bilivideo.com/part-${cid}.mp4` }] },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetchMock as unknown as typeof fetch });
    // Concurrent nav-profile + video-preview (which needs WBI keys) must coalesce /nav into 1 call
    const [profileRes, p1Res, p2Res] = await Promise.all([
      handler({ type: 'bui:nav-profile' }),
      handler({ type: 'bui:video-preview', bvid: 'BV1MULTI', cid: 111 }),
      handler({ type: 'bui:video-preview', bvid: 'BV1MULTI', cid: 222 }),
    ]);

    expect(profileRes.ok).toBe(true);
    expect(navCalls).toBe(1);
    expect(p1Res.ok).toBe(true);
    expect(p2Res.ok).toBe(true);
    if (p1Res.ok && 'url' in p1Res.data && p2Res.ok && 'url' in p2Res.data) {
      expect(p1Res.data.url).toContain('part-111.mp4');
      expect(p2Res.data.url).toContain('part-222.mp4');
    }
  });

  it('invalidates auth-dependent caches when authUid changes and rejects unexpected /nav error codes', async () => {
    let stage = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/x/web-interface/nav/stat')) {
        return new Response(JSON.stringify({ code: 0, data: { following: 3, follower: 8 } }), {
          status: 200,
        });
      }
      if (url.includes('/x/web-interface/nav')) {
        stage++;
        if (stage === 1) {
          // Transient WAF error must fail (not be cached as logged out)
          return new Response(JSON.stringify({ code: -412, message: 'risk control' }), {
            status: 200,
          });
        }
        if (stage === 2) {
          // Logged-out response (-101) with WBI img keys is valid
          return new Response(
            JSON.stringify({
              code: -101,
              data: {
                isLogin: false,
                wbi_img: {
                  img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
                  sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
                },
              },
            }),
            { status: 200 },
          );
        }
        // Logged-in response after session cookie changes
        return new Response(
          JSON.stringify({
            code: 0,
            data: { isLogin: true, mid: 9527, uname: 'LoggedInUser', face: '' },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetchMock as unknown as typeof fetch });
    const errRes = await handler({ type: 'bui:nav-profile', authUid: '' });
    expect(errRes.ok).toBe(false);

    const loggedOut = await handler({ type: 'bui:nav-profile', authUid: '' });
    expect(loggedOut.ok).toBe(true);
    if (loggedOut.ok && 'isLogin' in loggedOut.data) {
      expect(loggedOut.data.isLogin).toBe(false);
    }

    // Switching authUid from '' -> '9527' immediately invalidates navCache & nav-profile cache
    const loggedIn = await handler({ type: 'bui:nav-profile', authUid: '9527' });
    expect(loggedIn.ok).toBe(true);
    if (loggedIn.ok && 'isLogin' in loggedIn.data) {
      expect(loggedIn.data.isLogin).toBe(true);
      expect(loggedIn.data.mid).toBe(9527);
    }
  });

  it('filters out malformed and non-http backup_url / backupUrl entries in video preview responses', async () => {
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
      if (url.includes('/x/player/wbi/playurl') && url.includes('bvid=BV1MP4BAD')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              durl: [
                {
                  url: 'https://upos-sz-mirror.bilivideo.com/good.mp4',
                  backup_url: [
                    'javascript:alert(1)',
                    'ftp://invalid.bilivideo.com/a.mp4',
                    'not a url',
                    'http://upos-bk.bilivideo.com/valid.mp4',
                  ],
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/x/player/wbi/playurl') && url.includes('bvid=BV1DASHBAD')) {
        if (url.includes('fnval=1&')) {
          return new Response(JSON.stringify({ code: 0, data: { durl: [] } }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              dash: {
                video: [
                  {
                    codecid: 7,
                    bandwidth: 450000,
                    baseUrl: 'https://upos-dash.bilivideo.com/good.m4s',
                    backupUrl: [
                      'data:video/mp4;base64,AAAA',
                      'chrome-extension://abc/x.m4s',
                      'http://upos-dash-bk.bilivideo.com/valid.m4s',
                    ],
                  },
                ],
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: -404 }), { status: 404 });
    });

    const handler = createBgProxyHandler({ fetchImpl: fetcher, now: () => 50_000 });

    const mp4Res = await handler({ type: 'bui:video-preview', bvid: 'BV1MP4BAD', cid: 1001 });
    expect(mp4Res).toEqual({
      ok: true,
      data: {
        url: 'https://upos-sz-mirror.bilivideo.com/good.mp4',
        backupUrls: ['https://upos-bk.bilivideo.com/valid.mp4'],
      },
    });
    if (mp4Res.ok && 'backupUrls' in mp4Res.data) {
      expect(mp4Res.data.backupUrls).not.toContain('');
    }

    const dashRes = await handler({ type: 'bui:video-preview', bvid: 'BV1DASHBAD', cid: 1002 });
    expect(dashRes).toEqual({
      ok: true,
      data: {
        url: 'https://upos-dash.bilivideo.com/good.m4s',
        backupUrls: ['https://upos-dash-bk.bilivideo.com/valid.m4s'],
      },
    });
    if (dashRes.ok && 'backupUrls' in dashRes.data) {
      expect(dashRes.data.backupUrls).not.toContain('');
    }
  });
});
