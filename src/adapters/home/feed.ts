import type { BiliUiSettings } from '../../stores/settings-schema';

export type HomeTabId = 'recommend' | 'following' | 'popular' | 'bangumi';

export interface HomeVideoCard {
  id: string;
  bvid: string;
  cid: number;
  kind: 'video' | 'bangumi';
  title: string;
  cover: string;
  durationSec: number;
  durationText: string;
  views: number;
  danmaku: number;
  pubdate: number;
  authorName: string;
  authorMid: number;
  authorFace: string;
  badge: string;
  href: string;
}

export interface HomeFeedPayload {
  cards: HomeVideoCard[];
  hasMore: boolean;
  nextOffset?: string;
  requiresLogin?: boolean;
}

export const MAX_DISMISSED_BVIDS = 500;
export const DISMISSED_BVIDS_STORAGE_KEY = 'bui:dismissed-bvids-v1';

export function normalizeHttpsUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  const candidate = trimmed.startsWith('//')
    ? `https:${trimmed}`
    : trimmed.startsWith('http://')
      ? `https://${trimmed.slice(7)}`
      : trimmed;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

export function optimizeBiliCover(url: string): string {
  const https = normalizeHttpsUrl(url);
  if (!https) return '';
  if (https.includes('hdslb.com') && !https.includes('@')) {
    return `${https}@672w_378h_1c.webp`;
  }
  return https;
}

export function formatCount(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 100_000_000) {
    return `${(num / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`;
  }
  if (num >= 10_000) {
    return `${(num / 10_000).toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(Math.floor(num));
}

export function formatDuration(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatRelativeTime(unixSec: number, nowSec = Math.floor(Date.now() / 1000)): string {
  if (!unixSec || unixSec <= 0) return '';
  const diff = Math.max(0, nowSec - unixSec);
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}小时前`;
  if (diff < 86_400 * 30) return `${Math.floor(diff / 86_400)}天前`;
  const d = new Date(unixSec * 1000);
  const nowYear = new Date(nowSec * 1000).getFullYear();
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  return d.getFullYear() === nowYear ? `${mm}-${dd}` : `${d.getFullYear()}-${mm}-${dd}`;
}

function parseChineseCount(raw: string | number | undefined): number {
  if (typeof raw === 'number') return raw;
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return 0;
  if (trimmed.endsWith('亿')) return Math.round(parseFloat(trimmed) * 100_000_000) || 0;
  if (trimmed.endsWith('万')) return Math.round(parseFloat(trimmed) * 10_000) || 0;
  return parseInt(trimmed, 10) || 0;
}

function parseDurationText(text: string | undefined): number {
  if (!text) return 0;
  const parts = text
    .trim()
    .split(':')
    .map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  const [p0 = 0, p1 = 0, p2 = 0] = parts;
  if (parts.length === 3) return p0 * 3600 + p1 * 60 + p2;
  if (parts.length === 2) return p0 * 60 + p1;
  return p0;
}

export function normalizeRecommendItems(items: unknown): HomeVideoCard[] {
  if (!Array.isArray(items)) return [];
  const out: HomeVideoCard[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const goto = typeof item.goto === 'string' ? item.goto : 'av';
    const bvid = typeof item.bvid === 'string' ? item.bvid.trim() : '';
    if (goto !== 'av' || !bvid) continue;

    const stat = (item.stat ?? {}) as Record<string, unknown>;
    const owner = (item.owner ?? {}) as Record<string, unknown>;
    const reason = (item.rcmd_reason ?? {}) as Record<string, unknown>;
    const duration = typeof item.duration === 'number' ? item.duration : 0;
    const coverRaw =
      (typeof item.pic === 'string' && item.pic) ||
      (typeof item.cover === 'string' && item.cover) ||
      '';

    out.push({
      id: bvid,
      bvid,
      cid: typeof item.cid === 'number' ? item.cid : 0,
      kind: 'video',
      title: typeof item.title === 'string' ? item.title : '',
      cover: optimizeBiliCover(coverRaw),
      durationSec: duration,
      durationText: formatDuration(duration),
      views: typeof stat.view === 'number' ? stat.view : 0,
      danmaku: typeof stat.danmaku === 'number' ? stat.danmaku : 0,
      pubdate: typeof item.pubdate === 'number' ? item.pubdate : 0,
      authorName: typeof owner.name === 'string' ? owner.name : '',
      authorMid: typeof owner.mid === 'number' ? owner.mid : 0,
      authorFace: normalizeHttpsUrl(typeof owner.face === 'string' ? owner.face : ''),
      badge: typeof reason.content === 'string' ? reason.content.trim() : '',
      href: `https://www.bilibili.com/video/${encodeURIComponent(bvid)}`,
    });
  }
  return out;
}

export function normalizeFollowingItems(data: unknown): HomeFeedPayload {
  if (!data || typeof data !== 'object') {
    return { cards: [], hasMore: false, nextOffset: '' };
  }
  const d = data as Record<string, unknown>;
  const items = Array.isArray(d.items) ? d.items : [];
  const cards: HomeVideoCard[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const modules = (item.modules ?? {}) as Record<string, unknown>;
    const author = (modules.module_author ?? {}) as Record<string, unknown>;
    const dyn = (modules.module_dynamic ?? {}) as Record<string, unknown>;
    const major = (dyn.major ?? {}) as Record<string, unknown>;
    if (major.type !== 'MAJOR_TYPE_ARCHIVE') continue;
    const archive = (major.archive ?? {}) as Record<string, unknown>;
    const bvid = typeof archive.bvid === 'string' ? archive.bvid.trim() : '';
    if (!bvid) continue;

    const stat = (archive.stat ?? {}) as Record<string, unknown>;
    const durationText = typeof archive.duration_text === 'string' ? archive.duration_text : '00:00';
    const normalizedJump =
      typeof archive.jump_url === 'string' && archive.jump_url
        ? normalizeHttpsUrl(archive.jump_url)
        : '';
    const jumpUrl = normalizedJump || `https://www.bilibili.com/video/${encodeURIComponent(bvid)}`;

    cards.push({
      id: bvid,
      bvid,
      cid: typeof archive.cid === 'number' ? archive.cid : 0,
      kind: 'video',
      title: typeof archive.title === 'string' ? archive.title : '',
      cover: optimizeBiliCover(typeof archive.cover === 'string' ? archive.cover : ''),
      durationSec: parseDurationText(durationText),
      durationText,
      views: parseChineseCount(stat.play as string | number | undefined),
      danmaku: parseChineseCount(stat.danmaku as string | number | undefined),
      pubdate: typeof author.pub_ts === 'number' ? author.pub_ts : 0,
      authorName: typeof author.name === 'string' ? author.name : '',
      authorMid: typeof author.mid === 'number' ? author.mid : 0,
      authorFace: normalizeHttpsUrl(typeof author.face === 'string' ? author.face : ''),
      badge: '',
      href: jumpUrl,
    });
  }

  return {
    cards,
    hasMore: Boolean(d.has_more),
    nextOffset: typeof d.offset === 'string' ? d.offset : '',
  };
}

export function normalizePopularItems(items: unknown): HomeVideoCard[] {
  if (!Array.isArray(items)) return [];
  return normalizeRecommendItems(
    items.map((item) => (item && typeof item === 'object' ? { goto: 'av', ...(item as object) } : item)),
  );
}

export function normalizeBangumiItems(items: unknown): HomeVideoCard[] {
  if (!Array.isArray(items)) return [];
  const out: HomeVideoCard[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const seasonId = item.season_id;
    const title = typeof item.title === 'string' ? item.title : '';
    if (!seasonId || !title) continue;

    const stat = (item.stat ?? {}) as Record<string, unknown>;
    const rating = (item.rating ?? {}) as Record<string, unknown>;
    const newEp = (item.new_ep ?? {}) as Record<string, unknown>;
    const score = typeof rating.score === 'number' && rating.score > 0 ? `${rating.score.toFixed(1)}分` : '';
    const badge = score || (typeof item.badge === 'string' ? item.badge : '');
    const normalizedUrl =
      typeof item.url === 'string' && item.url ? normalizeHttpsUrl(item.url) : '';
    const href =
      normalizedUrl || `https://www.bilibili.com/bangumi/play/ss${encodeURIComponent(String(seasonId))}`;

    out.push({
      id: `ss${seasonId}`,
      bvid: '',
      cid: 0,
      kind: 'bangumi',
      title,
      cover: optimizeBiliCover(typeof item.cover === 'string' ? item.cover : ''),
      durationSec: 0,
      durationText: typeof newEp.index_show === 'string' ? newEp.index_show : '番剧',
      views: typeof stat.view === 'number' ? stat.view : 0,
      danmaku: typeof stat.danmaku === 'number' ? stat.danmaku : 0,
      pubdate: 0,
      authorName: typeof item.badge === 'string' && item.badge ? item.badge : '哔哩哔哩番剧',
      authorMid: 0,
      authorFace: '',
      badge,
      href,
    });
  }
  return out;
}

export function filterHomeCards(
  cards: HomeVideoCard[],
  filters: BiliUiSettings['features']['homeFilters'],
  dismissedBvids: ReadonlySet<string>,
): HomeVideoCard[] {
  const blockedKw = filters.blockedKeywords.map((k) => k.toLowerCase());
  const blockedUps = new Set(filters.blockedUpNames.map((u) => u.toLowerCase()));

  return cards.filter((card) => {
    if (card.bvid && dismissedBvids.has(card.bvid)) return false;

    const titleLower = card.title.toLowerCase();
    for (const kw of blockedKw) {
      if (kw && titleLower.includes(kw)) return false;
    }

    if (card.authorName && blockedUps.has(card.authorName.toLowerCase())) {
      return false;
    }

    if (card.kind === 'video') {
      if (filters.minViews > 0 && card.views < filters.minViews) return false;
      if (filters.minDurationSec > 0 && card.durationSec < filters.minDurationSec) {
        return false;
      }
    }

    return true;
  });
}

export function pushDismissedBvid(list: string[], bvid: string): string[] {
  const clean = bvid.trim();
  if (!clean) return [...list];
  const next = [clean, ...list.filter((id) => id !== clean)];
  return next.slice(0, MAX_DISMISSED_BVIDS);
}

export function removeDismissedBvid(list: string[], bvid: string): string[] {
  return list.filter((id) => id !== bvid);
}
