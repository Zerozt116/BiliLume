import {
  formatDuration,
  formatRelativeTime,
  normalizeHttpsUrl,
  optimizeBiliCover,
} from '../home/feed';

export type LibraryTabId = 'history' | 'favorites' | 'watchlater';
export type HistoryTimeGroupKey = 'today' | 'yesterday' | 'week' | 'earlier';

export interface LibraryCard {
  id: string;
  bvid: string;
  cid: number;
  aid: number;
  resourceType: number;
  business: string;
  oid: number;
  title: string;
  cover: string;
  durationSec: number;
  durationText: string;
  progressSec: number;
  progressPct: number;
  progressText: string;
  views: number;
  danmaku: number;
  timestamp: number;
  timeLabel: string;
  authorName: string;
  authorMid: number;
  authorFace: string;
  badge: string;
  invalid: boolean;
  href: string;
}

export interface FavoriteFolder {
  id: number;
  title: string;
  mediaCount: number;
}

export interface HistoryCursor {
  max: number;
  viewAt: number;
  business: string;
}

export interface LibraryHistoryPayload {
  cards: LibraryCard[];
  hasMore: boolean;
  nextCursor?: HistoryCursor;
  requiresLogin?: boolean;
}

export interface LibraryFavFoldersPayload {
  folders: FavoriteFolder[];
  requiresLogin?: boolean;
}

export interface LibraryFavItemsPayload {
  cards: LibraryCard[];
  hasMore: boolean;
  totalCount: number;
  requiresLogin?: boolean;
}

export interface LibraryWatchLaterPayload {
  cards: LibraryCard[];
  totalCount: number;
  requiresLogin?: boolean;
}

export function resolveInitialLibraryTab(urlStr: string): LibraryTabId {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return 'history';
  }
  const path = url.pathname.toLowerCase();
  if (path === '/watchlater' || path.startsWith('/watchlater/')) {
    return 'watchlater';
  }
  const tab = (url.searchParams.get('tab') ?? '').toLowerCase();
  if (tab === 'favorites' || tab === 'fav') return 'favorites';
  if (tab === 'watchlater' || tab === 'toview') return 'watchlater';
  return 'history';
}

export function readBiliCsrf(cookieStr?: string): string {
  const source =
    typeof cookieStr === 'string'
      ? cookieStr
      : typeof document !== 'undefined'
        ? document.cookie
        : '';
  const match = source.match(/(?:^|;\s*)bili_jct=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

export function readBiliMid(cookieStr?: string): string {
  const source =
    typeof cookieStr === 'string'
      ? cookieStr
      : typeof document !== 'undefined'
        ? document.cookie
        : '';
  const match = source.match(/(?:^|;\s*)DedeUserID=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]).trim() : '';
}

export function computeWatchProgress(
  progressSec: number,
  durationSec: number,
): { pct: number; label: string } {
  if (progressSec === -1 || (durationSec > 0 && progressSec >= durationSec)) {
    return { pct: 100, label: '已看完' };
  }
  if (progressSec > 0 && durationSec > 0) {
    const pct = Math.min(100, Math.max(2, Math.round((progressSec / durationSec) * 100)));
    return { pct, label: `看到 ${formatDuration(progressSec)}` };
  }
  return { pct: 0, label: '' };
}

function normalizeHistoryListItems(items: unknown, nowSec: number): LibraryCard[] {
  if (!Array.isArray(items)) return [];
  const out: LibraryCard[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const history = (item.history ?? {}) as Record<string, unknown>;
    const business = typeof history.business === 'string' ? history.business : 'archive';
    const oid = typeof history.oid === 'number' ? history.oid : 0;
    const bvid = typeof history.bvid === 'string' ? history.bvid.trim() : '';
    const cid = typeof history.cid === 'number' ? history.cid : 0;
    const page = typeof history.page === 'number' && history.page > 1 ? history.page : 1;
    const uri = typeof item.uri === 'string' ? normalizeHttpsUrl(item.uri) : '';

    let href = uri;
    if (bvid) {
      href = `https://www.bilibili.com/video/${encodeURIComponent(bvid)}${page > 1 ? `?p=${page}` : ''}`;
    } else if (!href && oid > 0) {
      if (business === 'article') {
        href = `https://www.bilibili.com/read/cv${oid}`;
      } else if (business === 'live') {
        href = `https://live.bilibili.com/${oid}`;
      } else {
        href = `https://www.bilibili.com/video/av${oid}`;
      }
    }
    if (!href) continue;

    const covers = Array.isArray(item.covers) ? item.covers : [];
    const rawCover =
      (typeof item.cover === 'string' && item.cover) ||
      (typeof covers[0] === 'string' && covers[0]) ||
      (typeof item.pic === 'string' && item.pic) ||
      '';
    const durationSec = typeof item.duration === 'number' ? item.duration : 0;
    const progressSec = typeof item.progress === 'number' ? item.progress : 0;
    const prog = computeWatchProgress(progressSec, durationSec);
    const viewAt = typeof item.view_at === 'number' ? item.view_at : 0;
    const badge =
      typeof item.badge === 'string' && item.badge.trim()
        ? item.badge.trim()
        : business === 'pgc'
          ? '番剧'
          : business === 'live'
            ? '直播'
            : '';

    out.push({
      id: `${business}_${oid || bvid}_${viewAt}`,
      bvid,
      cid,
      aid: oid,
      resourceType: 2,
      business,
      oid,
      title: typeof item.title === 'string' ? item.title : '',
      cover: optimizeBiliCover(rawCover),
      durationSec,
      durationText: durationSec > 0 ? formatDuration(durationSec) : '',
      progressSec,
      progressPct: prog.pct,
      progressText: prog.label,
      views: 0,
      danmaku: 0,
      timestamp: viewAt,
      timeLabel: formatRelativeTime(viewAt, nowSec),
      authorName: typeof item.author_name === 'string' ? item.author_name : '',
      authorMid: typeof item.author_mid === 'number' ? item.author_mid : 0,
      authorFace:
        typeof item.author_face === 'string' ? normalizeHttpsUrl(item.author_face) : '',
      badge,
      invalid: false,
      href,
    });
  }
  return out;
}

export function normalizeHistoryCursorData(
  raw: unknown,
  nowSec = Math.floor(Date.now() / 1000),
): LibraryHistoryPayload {
  if (!raw || typeof raw !== 'object') {
    return { cards: [], hasMore: false };
  }
  const data = raw as Record<string, unknown>;
  const cursor = (data.cursor ?? {}) as Record<string, unknown>;
  const max = typeof cursor.max === 'number' ? cursor.max : 0;
  const viewAt = typeof cursor.view_at === 'number' ? cursor.view_at : 0;
  const business = typeof cursor.business === 'string' ? cursor.business : '';
  const cards = normalizeHistoryListItems(data.list, nowSec);
  const hasMore = cards.length > 0 && (max > 0 || viewAt > 0);
  return {
    cards,
    hasMore,
    nextCursor: hasMore ? { max, viewAt, business } : undefined,
  };
}

export function normalizeHistorySearchData(
  raw: unknown,
  page: number,
  pageSize: number,
  nowSec = Math.floor(Date.now() / 1000),
): LibraryHistoryPayload {
  if (!raw || typeof raw !== 'object') {
    return { cards: [], hasMore: false };
  }
  const data = raw as Record<string, unknown>;
  const pageInfo = (data.page ?? {}) as Record<string, unknown>;
  const total = typeof pageInfo.total === 'number' ? pageInfo.total : 0;
  const cards = normalizeHistoryListItems(data.list, nowSec);
  const hasMore = cards.length > 0 && page * pageSize < total;
  return { cards, hasMore };
}

export function groupHistoryCardsByTime(
  cards: LibraryCard[],
  nowSec = Math.floor(Date.now() / 1000),
): Array<{ key: HistoryTimeGroupKey; label: string; cards: LibraryCard[] }> {
  const nowDate = new Date(nowSec * 1000);
  const startOfTodaySec = Math.floor(
    new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime() / 1000,
  );
  const startOfYesterdaySec = startOfTodaySec - 86_400;
  const startOfWeekSec = startOfTodaySec - 86_400 * 6;

  const buckets: Record<HistoryTimeGroupKey, LibraryCard[]> = {
    today: [],
    yesterday: [],
    week: [],
    earlier: [],
  };

  for (const card of cards) {
    if (card.timestamp >= startOfTodaySec) {
      buckets.today.push(card);
    } else if (card.timestamp >= startOfYesterdaySec) {
      buckets.yesterday.push(card);
    } else if (card.timestamp >= startOfWeekSec) {
      buckets.week.push(card);
    } else {
      buckets.earlier.push(card);
    }
  }

  const order: Array<{ key: HistoryTimeGroupKey; label: string }> = [
    { key: 'today', label: '今天' },
    { key: 'yesterday', label: '昨天' },
    { key: 'week', label: '近 7 天' },
    { key: 'earlier', label: '更早' },
  ];

  return order
    .filter((entry) => buckets[entry.key].length > 0)
    .map((entry) => ({
      key: entry.key,
      label: entry.label,
      cards: buckets[entry.key],
    }));
}

export function normalizeFavoriteFolders(raw: unknown): FavoriteFolder[] {
  if (!raw || typeof raw !== 'object') return [];
  const data = raw as Record<string, unknown>;
  const list = Array.isArray(data.list) ? data.list : [];
  const out: FavoriteFolder[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'number' ? r.id : 0;
    const title = typeof r.title === 'string' ? r.title.trim() : '';
    if (!id || !title) continue;
    out.push({
      id,
      title,
      mediaCount: typeof r.media_count === 'number' ? r.media_count : 0,
    });
  }
  return out;
}

export function normalizeFavoriteResources(
  raw: unknown,
  nowSec = Math.floor(Date.now() / 1000),
): LibraryFavItemsPayload {
  if (!raw || typeof raw !== 'object') {
    return { cards: [], hasMore: false, totalCount: 0 };
  }
  const data = raw as Record<string, unknown>;
  const info = (data.info ?? {}) as Record<string, unknown>;
  const medias = Array.isArray(data.medias) ? data.medias : [];
  const cards: LibraryCard[] = [];

  for (const item of medias) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'number' ? r.id : 0;
    const resourceType = typeof r.type === 'number' ? r.type : 2;
    const bvid =
      (typeof r.bvid === 'string' && r.bvid.trim()) ||
      (typeof r.bv_id === 'string' && r.bv_id.trim()) ||
      '';
    const title = typeof r.title === 'string' ? r.title : '';
    const attr = typeof r.attr === 'number' ? r.attr : 0;
    const invalid = attr !== 0 || title === '已失效视频';
    const upper = (r.upper ?? {}) as Record<string, unknown>;
    const cnt = (r.cnt_info ?? {}) as Record<string, unknown>;
    const durationSec = typeof r.duration === 'number' ? r.duration : 0;
    const favTime = typeof r.fav_time === 'number' ? r.fav_time : 0;

    cards.push({
      id: `fav_${id}_${resourceType}`,
      bvid,
      cid: 0,
      aid: id,
      resourceType,
      business: 'fav',
      oid: id,
      title: title || '已失效视频',
      cover: typeof r.cover === 'string' ? optimizeBiliCover(r.cover) : '',
      durationSec,
      durationText: durationSec > 0 ? formatDuration(durationSec) : '',
      progressSec: 0,
      progressPct: 0,
      progressText: '',
      views: typeof cnt.play === 'number' ? cnt.play : 0,
      danmaku: typeof cnt.danmaku === 'number' ? cnt.danmaku : 0,
      timestamp: favTime,
      timeLabel: formatRelativeTime(favTime, nowSec),
      authorName: typeof upper.name === 'string' ? upper.name : '',
      authorMid: typeof upper.mid === 'number' ? upper.mid : 0,
      authorFace: typeof upper.face === 'string' ? normalizeHttpsUrl(upper.face) : '',
      badge: invalid ? '已失效' : '',
      invalid,
      href: !invalid
        ? bvid
          ? `https://www.bilibili.com/video/${encodeURIComponent(bvid)}`
          : (typeof r.link === 'string' ? normalizeHttpsUrl(r.link) : '') ||
            (id > 0 ? `https://www.bilibili.com/video/av${id}` : '')
        : '',
    });
  }

  return {
    cards,
    hasMore: Boolean(data.has_more),
    totalCount: typeof info.media_count === 'number' ? info.media_count : cards.length,
  };
}

export function normalizeWatchLaterList(
  raw: unknown,
  nowSec = Math.floor(Date.now() / 1000),
): LibraryWatchLaterPayload {
  if (!raw || typeof raw !== 'object') {
    return { cards: [], totalCount: 0 };
  }
  const data = raw as Record<string, unknown>;
  const list = Array.isArray(data.list) ? data.list : [];
  const cards: LibraryCard[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const bvid = typeof r.bvid === 'string' ? r.bvid.trim() : '';
    const aid = typeof r.aid === 'number' ? r.aid : 0;
    if (!bvid && !aid) continue;
    const cid = typeof r.cid === 'number' ? r.cid : 0;
    const owner = (r.owner ?? {}) as Record<string, unknown>;
    const stat = (r.stat ?? {}) as Record<string, unknown>;
    const durationSec = typeof r.duration === 'number' ? r.duration : 0;
    const progressSec = typeof r.progress === 'number' ? r.progress : 0;
    const prog = computeWatchProgress(progressSec, durationSec);
    const addAt = typeof r.add_at === 'number' ? r.add_at : 0;

    cards.push({
      id: `wl_${bvid || aid}`,
      bvid,
      cid,
      aid,
      resourceType: 2,
      business: 'watchlater',
      oid: aid,
      title: typeof r.title === 'string' ? r.title : '',
      cover: typeof r.pic === 'string' ? optimizeBiliCover(r.pic) : '',
      durationSec,
      durationText: durationSec > 0 ? formatDuration(durationSec) : '',
      progressSec,
      progressPct: prog.pct,
      progressText: prog.label,
      views: typeof stat.view === 'number' ? stat.view : 0,
      danmaku: typeof stat.danmaku === 'number' ? stat.danmaku : 0,
      timestamp: addAt,
      timeLabel: formatRelativeTime(addAt, nowSec),
      authorName: typeof owner.name === 'string' ? owner.name : '',
      authorMid: typeof owner.mid === 'number' ? owner.mid : 0,
      authorFace: typeof owner.face === 'string' ? normalizeHttpsUrl(owner.face) : '',
      badge: '',
      invalid: false,
      href: bvid
        ? `https://www.bilibili.com/list/watchlater?bvid=${encodeURIComponent(bvid)}`
        : `https://www.bilibili.com/video/av${aid}`,
    });
  }

  return {
    cards,
    totalCount: typeof data.count === 'number' ? data.count : cards.length,
  };
}

export function filterLibraryCardsByKeyword(cards: LibraryCard[], keyword: string): LibraryCard[] {
  const clean = keyword.trim().toLowerCase();
  if (!clean) return cards;
  return cards.filter(
    (card) =>
      card.title.toLowerCase().includes(clean) || card.authorName.toLowerCase().includes(clean),
  );
}
