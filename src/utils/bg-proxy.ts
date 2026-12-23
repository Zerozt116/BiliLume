import {
  normalizeBangumiItems,
  normalizeFollowingItems,
  normalizeHttpsUrl,
  normalizePopularItems,
  normalizeRecommendItems,
  type HomeFeedPayload,
  type HomeTabId,
} from '../adapters/home/feed';
import {
  normalizeFavoriteFolders,
  normalizeFavoriteResources,
  normalizeHistoryCursorData,
  normalizeHistorySearchData,
  normalizeWatchLaterList,
  type HistoryCursor,
  type LibraryFavFoldersPayload,
  type LibraryFavItemsPayload,
  type LibraryHistoryPayload,
  type LibraryWatchLaterPayload,
} from '../adapters/library/library';
import { extractWbiKeys, signWbiParams } from './wbi';

export type BgProxyRequest =
  | { type: 'bui:search-suggest'; term: string }
  | { type: 'bui:search-hotwords' }
  | { type: 'bui:unread-count'; authUid?: string }
  | { type: 'bui:watchlater-preview'; authUid?: string }
  | { type: 'bui:nav-profile'; authUid?: string }
  | { type: 'bui:home-feed'; tab: HomeTabId; page?: number; offset?: string }
  | { type: 'bui:watchlater-toggle'; bvid: string; add: boolean; csrf: string }
  | { type: 'bui:video-preview'; bvid: string; cid?: number }
  | { type: 'bui:video-pubdate'; bvid: string }
  | { type: 'bui:library-history'; cursor?: HistoryCursor; keyword?: string; page?: number }
  | { type: 'bui:library-history-delete'; kid: string; csrf: string }
  | { type: 'bui:library-fav-folders'; authUid?: string }
  | { type: 'bui:library-fav-items'; mediaId: number; page?: number; keyword?: string }
  | {
      type: 'bui:library-fav-remove';
      mediaId: number;
      resourceId: number;
      resourceType: number;
      csrf: string;
    }
  | { type: 'bui:library-watchlater' };

export interface VideoPreviewData {
  url: string;
  backupUrls: string[];
}

export interface UnreadCountData {
  reply: number;
  at: number;
  like: number;
  sysMsg: number;
  total: number;
}

export interface WatchLaterItem {
  bvid: string;
  title: string;
  pic: string;
  duration: number;
  ownerName: string;
}

export interface WatchLaterPreviewData {
  total: number;
  items: WatchLaterItem[];
}

export interface NavProfileData {
  isLogin: boolean;
  mid: number;
  uname: string;
  face: string;
  level: number;
  money: number;
  following?: number;
  follower?: number;
}

export type BgProxyResponse =
  | {
      ok: true;
      data:
        | string[]
        | UnreadCountData
        | WatchLaterPreviewData
        | NavProfileData
        | HomeFeedPayload
        | VideoPreviewData
        | LibraryHistoryPayload
        | LibraryFavFoldersPayload
        | LibraryFavItemsPayload
        | LibraryWatchLaterPayload
        | { added: boolean }
        | { deleted: boolean }
        | { pubdate: number };
    }
  | { ok: false; error: string };

interface CacheEntry {
  expiresAt: number;
  value: BgProxyResponse;
}

export interface BgProxyOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const MAX_PROXY_CACHE_ENTRIES = 250;

/**
 * Fail-closed sender verification for background message proxy.
 * Requires exact runtime ID match and either this extension's own pages or a Bilibili origin.
 */
export function isTrustedSender(
  sender: { id?: string; url?: string } | undefined,
  runtimeId?: string,
): boolean {
  if (!runtimeId || !sender || sender.id !== runtimeId || !sender.url) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(sender.url);
  } catch {
    return false;
  }
  if (parsed.protocol === 'chrome-extension:') {
    return parsed.hostname === runtimeId;
  }
  if (parsed.protocol === 'moz-extension:') {
    return Boolean(parsed.hostname);
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return parsed.hostname === 'bilibili.com' || parsed.hostname.endsWith('.bilibili.com');
  }
  return false;
}

interface NavApiData {
  isLogin?: boolean;
  mid?: number;
  uname?: string;
  face?: string;
  level_info?: { current_level?: number };
  money?: number;
  wbi_img?: { img_url?: string; sub_url?: string };
}

export function createBgProxyHandler(options: BgProxyOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, CacheEntry>();
  let wbiKeysCache: { imgKey: string; subKey: string; expiresAt: number } | null = null;
  let navCache: { data?: NavApiData; expiresAt: number } | null = null;
  let inFlightNav: Promise<{ ok: true; data?: NavApiData } | { ok: false; error: string }> | null =
    null;
  let lastAuthUid: string | undefined;

  function syncAuthSession(authUid?: string): void {
    if (authUid === undefined) return;
    if (lastAuthUid !== undefined && lastAuthUid !== authUid) {
      navCache = null;
      wbiKeysCache = null;
      cache.clear();
    }
    lastAuthUid = authUid;
  }

  function invalidateWbiKeys(): void {
    wbiKeysCache = null;
    navCache = null;
  }

  async function fetchNavData(): Promise<
    { ok: true; data?: NavApiData } | { ok: false; error: string }
  > {
    if (navCache && navCache.expiresAt > now()) {
      return { ok: true, data: navCache.data };
    }
    if (inFlightNav) {
      return inFlightNav;
    }
    inFlightNav = (async () => {
      try {
        const res = await fetchImpl('https://api.bilibili.com/x/web-interface/nav', {
          credentials: 'include',
        });
        if (!res.ok) return { ok: false as const, error: `HTTP ${res.status}` };
        const json = (await res.json()) as { code?: number; message?: string; data?: NavApiData };
        if (json?.code !== undefined && json.code !== 0 && json.code !== -101) {
          return { ok: false as const, error: json.message || `API code ${json.code}` };
        }
        const data = json?.data;
        const imgUrl = data?.wbi_img?.img_url ?? '';
        const subUrl = data?.wbi_img?.sub_url ?? '';
        if (imgUrl && subUrl) {
          const keys = extractWbiKeys(imgUrl, subUrl);
          if (keys.imgKey && keys.subKey) {
            wbiKeysCache = { ...keys, expiresAt: now() + 3_600_000 };
          }
        }
        navCache = { data, expiresAt: now() + 120_000 };
        return { ok: true as const, data };
      } catch (err) {
        return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
      }
    })().finally(() => {
      inFlightNav = null;
    });
    return inFlightNav;
  }

  async function getWbiKeys(): Promise<{ imgKey: string; subKey: string } | null> {
    if (wbiKeysCache && wbiKeysCache.expiresAt > now()) {
      return { imgKey: wbiKeysCache.imgKey, subKey: wbiKeysCache.subKey };
    }
    const navRes = await fetchNavData();
    if (!navRes.ok) return null;
    if (wbiKeysCache && wbiKeysCache.expiresAt > now()) {
      return { imgKey: wbiKeysCache.imgKey, subKey: wbiKeysCache.subKey };
    }
    return null;
  }

  async function cached(
    key: string,
    ttlMs: number,
    loader: () => Promise<BgProxyResponse>,
  ): Promise<BgProxyResponse> {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) {
      // Refresh LRU recency on hit
      cache.delete(key);
      cache.set(key, hit);
      return hit.value;
    }
    try {
      const value = await loader();
      if (value.ok) {
        if (cache.has(key)) {
          cache.delete(key);
        } else if (cache.size >= MAX_PROXY_CACHE_ENTRIES) {
          const current = now();
          for (const [k, entry] of cache.entries()) {
            if (entry.expiresAt <= current) cache.delete(k);
          }
          while (cache.size >= MAX_PROXY_CACHE_ENTRIES) {
            const oldest = cache.keys().next().value;
            if (oldest === undefined) break;
            cache.delete(oldest);
          }
        }
        cache.set(key, { expiresAt: now() + ttlMs, value });
      }
      return value;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return async function handleBgProxyRequest(req: BgProxyRequest): Promise<BgProxyResponse> {
    switch (req.type) {
      case 'bui:search-suggest': {
        const term = (req.term ?? '').trim();
        if (!term) return { ok: true, data: [] };
        return cached(`suggest:${term}`, 15_000, async () => {
          const url =
            'https://s.search.bilibili.com/main/suggest?func=suggest&suggest_type=accurate&sub_type=tag&main_ver=v1&term=' +
            encodeURIComponent(term);
          const res = await fetchImpl(url, { credentials: 'include' });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            result?: { tag?: Array<{ value?: string; term?: string }> };
          };
          const tags = json?.result?.tag ?? [];
          const list = tags
            .map((t) => (t.value || t.term || '').trim())
            .filter(Boolean)
            .slice(0, 8);
          return { ok: true, data: list };
        });
      }

      case 'bui:search-hotwords':
        return cached('search-hotwords', 300_000, async () => {
          const res = await fetchImpl('https://s.search.bilibili.com/main/hotword', {
            credentials: 'include',
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            list?: Array<{ show_name?: string; keyword?: string }>;
          };
          const list = (json?.list ?? [])
            .map((item) => (item.show_name || item.keyword || '').trim())
            .filter(Boolean)
            .slice(0, 10);
          return { ok: true, data: list };
        });

      case 'bui:unread-count':
        syncAuthSession(req.authUid);
        return cached('unread', 60_000, async () => {
          const res = await fetchImpl('https://api.bilibili.com/x/msgfeed/unread', {
            credentials: 'include',
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            code: number;
            data?: { reply?: number; at?: number; like?: number; sys_msg?: number };
          };
          if (json.code !== 0 || !json.data) {
            return { ok: true, data: { reply: 0, at: 0, like: 0, sysMsg: 0, total: 0 } };
          }
          const reply = json.data.reply ?? 0;
          const at = json.data.at ?? 0;
          const like = json.data.like ?? 0;
          const sysMsg = json.data.sys_msg ?? 0;
          return {
            ok: true,
            data: { reply, at, like, sysMsg, total: reply + at + like + sysMsg },
          };
        });

      case 'bui:watchlater-preview':
        syncAuthSession(req.authUid);
        return cached('watchlater', 30_000, async () => {
          const res = await fetchImpl('https://api.bilibili.com/x/v2/history/toview/web', {
            credentials: 'include',
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            code: number;
            data?: {
              count?: number;
              list?: Array<{
                bvid?: string;
                title?: string;
                pic?: string;
                duration?: number;
                owner?: { name?: string };
              }>;
            };
          };
          if (json.code !== 0 || !json.data) {
            return { ok: true, data: { total: 0, items: [] } };
          }
          const items: WatchLaterItem[] = (json.data.list ?? []).slice(0, 8).map((v) => ({
            bvid: v.bvid ?? '',
            title: v.title ?? '',
            pic: normalizeHttpsUrl(v.pic ?? ''),
            duration: v.duration ?? 0,
            ownerName: v.owner?.name ?? '',
          }));
          return {
            ok: true,
            data: { total: json.data.count ?? items.length, items },
          };
        });

      case 'bui:nav-profile':
        syncAuthSession(req.authUid);
        return cached('nav-profile', 120_000, async () => {
          const navRes = await fetchNavData();
          if (!navRes.ok) return { ok: false, error: navRes.error };
          const d = navRes.data;
          if (!d || !d.isLogin) {
            return {
              ok: true,
              data: { isLogin: false, mid: 0, uname: '', face: '', level: 0, money: 0 },
            };
          }
          let following: number | undefined;
          let follower: number | undefined;
          try {
            const statRes = await fetchImpl('https://api.bilibili.com/x/web-interface/nav/stat', {
              credentials: 'include',
            });
            if (statRes && statRes.ok) {
              const statJson = (await statRes.json()) as {
                code?: number;
                data?: { following?: number; follower?: number };
              };
              if (statJson?.code === 0 && statJson.data) {
                if (typeof statJson.data.following === 'number') {
                  following = statJson.data.following;
                }
                if (typeof statJson.data.follower === 'number') {
                  follower = statJson.data.follower;
                }
              }
            }
          } catch {
            // Optional stat endpoint; fail silently
          }
          return {
            ok: true,
            data: {
              isLogin: true,
              mid: d.mid ?? 0,
              uname: d.uname ?? '',
              face: normalizeHttpsUrl(d.face ?? ''),
              level: d.level_info?.current_level ?? 0,
              money: d.money ?? 0,
              ...(following !== undefined ? { following } : {}),
              ...(follower !== undefined ? { follower } : {}),
            },
          };
        });

      case 'bui:home-feed': {
        try {
          if (req.tab === 'recommend') {
            const page = Math.max(1, req.page ?? 1);
            const baseParams = {
              fresh_type: 4,
              ps: 16,
              fresh_idx: page,
              fresh_idx_1h: page,
              feed_version: 'V8',
              brush: page,
              homepage_ver: 1,
            };
            const fetchRecommend = async (forceRefreshKeys: boolean) => {
              if (forceRefreshKeys) invalidateWbiKeys();
              const keys = await getWbiKeys();
              const qs = keys
                ? signWbiParams(baseParams, keys.imgKey, keys.subKey, Math.floor(now() / 1000))
                : new URLSearchParams(
                    Object.entries(baseParams).map(([k, v]) => [k, String(v)]),
                  ).toString();
              const res = await fetchImpl(
                `https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?${qs}`,
                { credentials: 'include' },
              );
              if (!res.ok) return { ok: false as const, error: `HTTP ${res.status}`, code: 0 };
              const json = (await res.json()) as { code: number; data?: { item?: unknown[] } };
              return { ok: true as const, json };
            };

            let attempt = await fetchRecommend(false);
            if (attempt.ok && (attempt.json.code === -352 || attempt.json.code === -403)) {
              attempt = await fetchRecommend(true);
            }
            if (!attempt.ok) return { ok: false, error: attempt.error };
            if (attempt.json.code !== 0) return { ok: false, error: `API code ${attempt.json.code}` };
            const cards = normalizeRecommendItems(attempt.json.data?.item ?? []);
            return { ok: true, data: { cards, hasMore: cards.length > 0 } };
          }

          if (req.tab === 'following') {
            const params = new URLSearchParams({ type: 'video' });
            if (req.offset) params.set('offset', req.offset);
            const res = await fetchImpl(
              `https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/all?${params.toString()}`,
              { credentials: 'include' },
            );
            if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
            const json = (await res.json()) as { code: number; data?: unknown };
            if (json.code === -101) {
              return { ok: true, data: { cards: [], hasMore: false, requiresLogin: true } };
            }
            if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
            return { ok: true, data: normalizeFollowingItems(json.data) };
          }

          if (req.tab === 'popular') {
            const pn = Math.max(1, req.page ?? 1);
            const res = await fetchImpl(
              `https://api.bilibili.com/x/web-interface/popular?ps=20&pn=${pn}`,
              { credentials: 'include' },
            );
            if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
            const json = (await res.json()) as {
              code: number;
              data?: { list?: unknown[]; no_more?: boolean };
            };
            if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
            const cards = normalizePopularItems(json.data?.list ?? []);
            return { ok: true, data: { cards, hasMore: !json.data?.no_more && cards.length > 0 } };
          }

          if (req.tab === 'bangumi') {
            return cached('home-bangumi', 120_000, async () => {
              const res = await fetchImpl(
                'https://api.bilibili.com/pgc/season/rank/web/list?day=3&season_type=1',
                { credentials: 'include' },
              );
              if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
              const json = (await res.json()) as { code: number; result?: { list?: unknown[] } };
              if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
              const cards = normalizeBangumiItems(json.result?.list ?? []);
              return { ok: true, data: { cards, hasMore: false } };
            });
          }

          return { ok: false, error: 'Unknown tab' };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:watchlater-toggle': {
        try {
          if (!req.bvid || !req.csrf) {
            return { ok: false, error: 'Missing bvid or login csrf' };
          }
          const endpoint = req.add
            ? 'https://api.bilibili.com/x/v2/history/toview/add'
            : 'https://api.bilibili.com/x/v2/history/toview/del';
          const body = new URLSearchParams({ bvid: req.bvid, csrf: req.csrf });
          const res = await fetchImpl(endpoint, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; message?: string };
          if (json.code !== 0) {
            return { ok: false, error: json.message || `API code ${json.code}` };
          }
          cache.delete('watchlater');
          return { ok: true, data: { added: req.add } };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:video-preview': {
        const bvid = (req.bvid ?? '').trim();
        if (!bvid) return { ok: false, error: 'Missing bvid' };

        const cidPart = typeof req.cid === 'number' && req.cid > 0 ? req.cid : 0;
        return cached(`preview:${bvid}:${cidPart}`, 1_800_000, async () => {
          let cid = cidPart;
          if (!cid) {
            const plRes = await fetchImpl(
              `https://api.bilibili.com/x/player/pagelist?bvid=${encodeURIComponent(bvid)}`,
              { credentials: 'include' },
            );
            if (plRes.ok) {
              const plJson = (await plRes.json()) as {
                code: number;
                data?: Array<{ cid?: number }>;
              };
              cid = plJson.data?.[0]?.cid ?? 0;
            }
          }
          if (!cid) return { ok: false, error: 'Unable to resolve video cid' };

          const fetchPlayurl = async (
            params: Record<string, string | number>,
            forceRefreshKeys: boolean,
          ) => {
            if (forceRefreshKeys) invalidateWbiKeys();
            const keys = await getWbiKeys();
            const qs = keys
              ? signWbiParams(params, keys.imgKey, keys.subKey, Math.floor(now() / 1000))
              : new URLSearchParams(
                  Object.entries(params).map(([k, v]) => [k, String(v)]),
                ).toString();
            return fetchImpl(`https://api.bilibili.com/x/player/wbi/playurl?${qs}`, {
              credentials: 'include',
            });
          };

          // 1. Prefer HTML5 single-file progressive MP4 (fast start + includes audio)
          const mp4Params = {
            bvid,
            cid,
            qn: 32,
            fnval: 1,
            fnver: 0,
            fourk: 0,
            platform: 'html5',
            high_quality: 0,
          };
          let mp4Res = await fetchPlayurl(mp4Params, false);
          if (mp4Res.ok) {
            let mp4Json = (await mp4Res.json()) as {
              code: number;
              data?: { durl?: Array<{ url?: string; backup_url?: string[] | null }> };
            };
            if (mp4Json.code === -352 || mp4Json.code === -403) {
              mp4Res = await fetchPlayurl(mp4Params, true);
              if (mp4Res.ok) {
                mp4Json = (await mp4Res.json()) as typeof mp4Json;
              }
            }
            const first = mp4Json.data?.durl?.[0];
            if (mp4Json.code === 0 && first?.url) {
              return {
                ok: true,
                data: {
                  url: normalizeHttpsUrl(first.url),
                  backupUrls: (first.backup_url ?? [])
                    .filter((u): u is string => typeof u === 'string' && u.length > 0)
                    .map(normalizeHttpsUrl)
                    .filter(Boolean),
                },
              };
            }
          }

          // 2. Fallback to DASH H.264 (AVC1) fMP4 video-only stream
          const dashParams = {
            bvid,
            cid,
            qn: 32,
            fnval: 16,
            fnver: 0,
            fourk: 0,
          };
          let dashRes = await fetchPlayurl(dashParams, false);
          if (!dashRes.ok) return { ok: false, error: `HTTP ${dashRes.status}` };
          let dashJson = (await dashRes.json()) as {
            code: number;
            data?: {
              dash?: {
                video?: Array<{
                  codecid?: number;
                  bandwidth?: number;
                  baseUrl?: string;
                  base_url?: string;
                  backupUrl?: string[] | null;
                  backup_url?: string[] | null;
                }>;
              };
            };
          };
          if (dashJson.code === -352 || dashJson.code === -403) {
            dashRes = await fetchPlayurl(dashParams, true);
            if (!dashRes.ok) return { ok: false, error: `HTTP ${dashRes.status}` };
            dashJson = (await dashRes.json()) as typeof dashJson;
          }
          const videos = dashJson.data?.dash?.video ?? [];
          const avcList = videos.filter((v) => v.codecid === 7);
          const pool = avcList.length > 0 ? avcList : videos;
          pool.sort((a, b) => (a.bandwidth ?? 0) - (b.bandwidth ?? 0));
          const chosen = pool[0];
          const chosenUrl = chosen?.baseUrl || chosen?.base_url || '';
          if (!chosenUrl) return { ok: false, error: 'No playable preview stream' };
          const backups = chosen?.backupUrl ?? chosen?.backup_url ?? [];
          return {
            ok: true,
            data: {
              url: normalizeHttpsUrl(chosenUrl),
              backupUrls: backups
                .filter((u): u is string => typeof u === 'string' && u.length > 0)
                .map(normalizeHttpsUrl)
                .filter(Boolean),
            },
          };
        });
      }

      case 'bui:library-history': {
        try {
          const kw = (req.keyword ?? '').trim();
          const nowSec = Math.floor(now() / 1000);
          if (kw) {
            const page = Math.max(1, req.page ?? 1);
            const ps = 24;
            const url =
              `https://api.bilibili.com/x/web-interface/history/search?pn=${page}&ps=${ps}` +
              `&keyword=${encodeURIComponent(kw)}&business=all`;
            const res = await fetchImpl(url, { credentials: 'include' });
            if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
            const json = (await res.json()) as { code: number; data?: unknown };
            if (json.code === -101) {
              return { ok: true, data: { cards: [], hasMore: false, requiresLogin: true } };
            }
            if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
            return { ok: true, data: normalizeHistorySearchData(json.data, page, ps, nowSec) };
          }

          const params = new URLSearchParams({
            ps: '24',
            max: String(req.cursor?.max ?? 0),
            view_at: String(req.cursor?.viewAt ?? 0),
          });
          if (req.cursor?.business) {
            params.set('business', req.cursor.business);
          }
          const res = await fetchImpl(
            `https://api.bilibili.com/x/web-interface/history/cursor?${params.toString()}`,
            { credentials: 'include' },
          );
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; data?: unknown };
          if (json.code === -101) {
            return { ok: true, data: { cards: [], hasMore: false, requiresLogin: true } };
          }
          if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
          return { ok: true, data: normalizeHistoryCursorData(json.data, nowSec) };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:library-history-delete': {
        try {
          if (!req.kid || !req.csrf) {
            return { ok: false, error: 'Missing history kid or login csrf' };
          }
          const body = new URLSearchParams({ kid: req.kid, csrf: req.csrf });
          const res = await fetchImpl('https://api.bilibili.com/x/v2/history/delete', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; message?: string };
          if (json.code !== 0) {
            return { ok: false, error: json.message || `API code ${json.code}` };
          }
          return { ok: true, data: { deleted: true } };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:library-fav-folders': {
        syncAuthSession(req.authUid);
        try {
          const navRes = await fetchNavData();
          if (!navRes.ok) return { ok: false, error: navRes.error };
          const mid = navRes.data?.mid ?? 0;
          if (!navRes.data?.isLogin || !mid) {
            return { ok: true, data: { folders: [], requiresLogin: true } };
          }
          const res = await fetchImpl(
            `https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${mid}&type=2`,
            { credentials: 'include' },
          );
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; data?: unknown };
          if (json.code === -101) {
            return { ok: true, data: { folders: [], requiresLogin: true } };
          }
          if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
          return { ok: true, data: { folders: normalizeFavoriteFolders(json.data) } };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:library-fav-items': {
        try {
          const page = Math.max(1, req.page ?? 1);
          const params = new URLSearchParams({
            media_id: String(req.mediaId),
            pn: String(page),
            ps: '20',
            keyword: (req.keyword ?? '').trim(),
            order: 'mtime',
            type: '0',
            tid: '0',
            platform: 'web',
          });
          const res = await fetchImpl(
            `https://api.bilibili.com/x/v3/fav/resource/list?${params.toString()}`,
            { credentials: 'include' },
          );
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; data?: unknown };
          if (json.code === -101) {
            return {
              ok: true,
              data: { cards: [], hasMore: false, totalCount: 0, requiresLogin: true },
            };
          }
          if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
          return {
            ok: true,
            data: normalizeFavoriteResources(json.data, Math.floor(now() / 1000)),
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:library-fav-remove': {
        try {
          if (
            !Number.isInteger(req.mediaId) ||
            req.mediaId <= 0 ||
            !Number.isInteger(req.resourceId) ||
            req.resourceId <= 0 ||
            !req.csrf
          ) {
            return { ok: false, error: 'Missing favorite params or login csrf' };
          }
          const body = new URLSearchParams({
            resources: `${req.resourceId}:${req.resourceType || 2}`,
            media_id: String(req.mediaId),
            platform: 'web',
            csrf: req.csrf,
          });
          const res = await fetchImpl('https://api.bilibili.com/x/v3/fav/resource/batch-del', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; message?: string };
          if (json.code !== 0) {
            return { ok: false, error: json.message || `API code ${json.code}` };
          }
          return { ok: true, data: { deleted: true } };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:library-watchlater': {
        try {
          const res = await fetchImpl('https://api.bilibili.com/x/v2/history/toview/web', {
            credentials: 'include',
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as { code: number; data?: unknown };
          if (json.code === -101) {
            return { ok: true, data: { cards: [], totalCount: 0, requiresLogin: true } };
          }
          if (json.code !== 0) return { ok: false, error: `API code ${json.code}` };
          return {
            ok: true,
            data: normalizeWatchLaterList(json.data, Math.floor(now() / 1000)),
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }

      case 'bui:video-pubdate': {
        const bvid = (req.bvid ?? '').trim();
        if (!bvid) return { ok: false, error: 'Missing bvid' };

        return cached(`pubdate:${bvid}`, 3_600_000, async () => {
          const res = await fetchImpl(
            `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
            { credentials: 'include' },
          );
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            code: number;
            message?: string;
            data?: { pubdate?: number; ctime?: number };
          };
          const pubdate = json.data?.pubdate || json.data?.ctime || 0;
          if (json.code !== 0 || pubdate <= 0) {
            return { ok: false, error: json.message || `API code ${json.code}` };
          }
          return { ok: true, data: { pubdate } };
        });
      }

      default:
        return { ok: false, error: 'Unsupported request' };
    }
  };
}
