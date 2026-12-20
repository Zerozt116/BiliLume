import type { VideoPreviewData } from './bg-proxy';

interface CachedPreviewEntry {
  data: VideoPreviewData;
  expiresAt: number;
}

export interface PreviewDataCache {
  get(bvid: string): VideoPreviewData | null;
  set(bvid: string, data: VideoPreviewData): void;
  delete(bvid: string): void;
  clear(): void;
}

/**
 * Bounded LRU + TTL cache for signed Bilibili hover-preview stream URLs.
 * Evicts expired entries and supports explicit deletion on playback errors.
 */
export function createPreviewDataCache(
  maxEntries = 150,
  ttlMs = 20 * 60 * 1000,
  now: () => number = () => Date.now(),
): PreviewDataCache {
  const store = new Map<string, CachedPreviewEntry>();

  return {
    get(bvid: string): VideoPreviewData | null {
      const hit = store.get(bvid);
      if (!hit) return null;
      if (hit.expiresAt <= now()) {
        store.delete(bvid);
        return null;
      }
      // Refresh LRU recency
      store.delete(bvid);
      store.set(bvid, hit);
      return hit.data;
    },

    set(bvid: string, data: VideoPreviewData): void {
      if (store.has(bvid)) {
        store.delete(bvid);
      } else if (store.size >= maxEntries) {
        const current = now();
        for (const [k, entry] of store.entries()) {
          if (entry.expiresAt <= current) {
            store.delete(k);
          }
        }
        while (store.size >= maxEntries) {
          const oldest = store.keys().next().value;
          if (oldest === undefined) break;
          store.delete(oldest);
        }
      }
      store.set(bvid, { data, expiresAt: now() + ttlMs });
    },

    delete(bvid: string): void {
      store.delete(bvid);
    },

    clear(): void {
      store.clear();
    },
  };
}
