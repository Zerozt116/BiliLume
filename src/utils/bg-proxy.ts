export type BgProxyRequest =
  | { type: 'bui:search-suggest'; term: string }
  | { type: 'bui:unread-count' }
  | { type: 'bui:watchlater-preview' }
  | { type: 'bui:nav-profile' };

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
}

export type BgProxyResponse =
  | { ok: true; data: string[] | UnreadCountData | WatchLaterPreviewData | NavProfileData }
  | { ok: false; error: string };

interface CacheEntry {
  expiresAt: number;
  value: BgProxyResponse;
}

export interface BgProxyOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
}

function normalizeImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('http://')) return `https://${url.slice(7)}`;
  return url;
}

export function createBgProxyHandler(options: BgProxyOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const cache = new Map<string, CacheEntry>();

  async function cached(
    key: string,
    ttlMs: number,
    loader: () => Promise<BgProxyResponse>,
  ): Promise<BgProxyResponse> {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) {
      return hit.value;
    }
    try {
      const value = await loader();
      if (value.ok) {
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

      case 'bui:unread-count':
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
            pic: normalizeImageUrl(v.pic ?? ''),
            duration: v.duration ?? 0,
            ownerName: v.owner?.name ?? '',
          }));
          return {
            ok: true,
            data: { total: json.data.count ?? items.length, items },
          };
        });

      case 'bui:nav-profile':
        return cached('nav-profile', 120_000, async () => {
          const res = await fetchImpl('https://api.bilibili.com/x/web-interface/nav', {
            credentials: 'include',
          });
          if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
          const json = (await res.json()) as {
            code: number;
            data?: {
              isLogin?: boolean;
              mid?: number;
              uname?: string;
              face?: string;
              level_info?: { current_level?: number };
              money?: number;
            };
          };
          const d = json.data;
          if (!d || !d.isLogin) {
            return {
              ok: true,
              data: { isLogin: false, mid: 0, uname: '', face: '', level: 0, money: 0 },
            };
          }
          return {
            ok: true,
            data: {
              isLogin: true,
              mid: d.mid ?? 0,
              uname: d.uname ?? '',
              face: normalizeImageUrl(d.face ?? ''),
              level: d.level_info?.current_level ?? 0,
              money: d.money ?? 0,
            },
          };
        });
    }
  };
}
