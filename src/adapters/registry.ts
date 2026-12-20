import type { BiliUiSettings, PageId } from '../stores/settings-schema';

export type { PageId };

export const PAGE_LABELS: Record<PageId, string> = {
  home: '首页',
  space: '个人主页',
  video: '视频播放页',
  moments: '动态页',
  search: '搜索页',
  library: '历史与收藏',
};

/**
 * Strict route allowlist with deterministic precedence:
 * 1. Library exact routes (/account/history, /watchlater*)
 * 2. Video player routes (/video/*, /list/* including /list/watchlater)
 * 3. Homepage exact routes (www.bilibili.com/ or /index.html)
 * 4. Subdomain adapters (space, t, search)
 * Unlisted pages return null (100% native hands-off).
 */
export function resolveBiliPage(urlStr: string): PageId | null {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  if (host === 'www.bilibili.com') {
    // 1. Media Library (must be checked before /list/*, note /list/watchlater is video player!)
    if (
      path === '/history' ||
      path.startsWith('/history/') ||
      path === '/account/history' ||
      path.startsWith('/account/history/') ||
      path === '/watchlater' ||
      path.startsWith('/watchlater/')
    ) {
      return 'library';
    }

    // 2. Video Playback (/video/* and /list/* including /list/watchlater)
    if (path.startsWith('/video/') || path.startsWith('/list/')) {
      return 'video';
    }

    // 3. Homepage exact match
    if (path === '/' || path === '' || path === '/index.html') {
      return 'home';
    }

    return null;
  }

  if (host === 'space.bilibili.com') {
    return 'space';
  }

  if (host === 't.bilibili.com') {
    return 'moments';
  }

  if (host === 'search.bilibili.com') {
    return 'search';
  }

  return null;
}

export function isPageEnabled(
  urlStr: string,
  settings: Pick<BiliUiSettings, 'enabled' | 'pageToggles'>,
): { pageId: PageId | null; active: boolean } {
  const pageId = resolveBiliPage(urlStr);
  if (!pageId) {
    return { pageId: null, active: false };
  }
  return {
    pageId,
    active: Boolean(settings.enabled && settings.pageToggles[pageId]),
  };
}
