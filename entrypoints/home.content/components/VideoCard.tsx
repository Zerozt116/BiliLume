import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatCount,
  formatDuration,
  formatRelativeTime,
  type HomeVideoCard,
} from '../../../src/adapters/home/feed';
import BuiIcon from '../../../src/components/BuiIcon';
import { MinimalCard, MinimalCardBody } from '../../../src/components/cult';
import type { BgProxyRequest, BgProxyResponse, VideoPreviewData } from '../../../src/utils/bg-proxy';
import { createPreviewDataCache } from '../../../src/utils/preview-cache';

const previewUrlCache = createPreviewDataCache();

export interface VideoCardProps {
  card: HomeVideoCard;
  openInNewTab: boolean;
  inWatchLater: boolean;
  hoverPreviewEnabled: boolean;
  isPreviewActive: boolean;
  onToggleWatchLater: (card: HomeVideoCard) => void;
  onDismiss: (card: HomeVideoCard) => void;
  onPreviewStart: (cardId: string) => void;
  onPreviewStop: (cardId: string) => void;
}

function teardownVideoElement(el: HTMLVideoElement | null): void {
  if (!el) return;
  try {
    el.pause();
    el.removeAttribute('src');
    el.load();
  } catch {
    // ignore teardown errors
  }
}

async function fetchPreviewStream(bvid: string, cid: number): Promise<VideoPreviewData | null> {
  const cacheKey = `${bvid}:${cid || 0}`;
  const cached = previewUrlCache.get(cacheKey);
  if (cached) return cached;
  try {
    const req: BgProxyRequest = { type: 'bui:video-preview', bvid, cid };
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok && 'url' in res.data) {
      previewUrlCache.set(cacheKey, res.data);
      return res.data;
    }
  } catch {
    // ignore transient errors
  }
  return null;
}

export default function VideoCard({
  card,
  openInNewTab,
  inWatchLater,
  hoverPreviewEnabled,
  isPreviewActive,
  onToggleWatchLater,
  onDismiss,
  onPreviewStart,
  onPreviewStop,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [currentSrcIndex, setCurrentSrcIndex] = useState(0);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [progressPct, setProgressPct] = useState(0);

  const hoverTimerRef = useRef<number | null>(null);
  const hoverSessionIdRef = useRef(0);

  const target = openInNewTab ? '_blank' : '_self';
  const pubdateLabel = useMemo(() => formatRelativeTime(card.pubdate), [card.pubdate]);
  const currentVideoSrc = previewUrls[currentSrcIndex] ?? '';
  const showVideoEl = isPreviewActive && currentVideoSrc.length > 0;
  const durationDisplay =
    videoPlaying && currentTimeSec > 0 && card.durationText
      ? `${formatDuration(currentTimeSec)} / ${card.durationText}`
      : card.durationText;

  const setVideoRef = useCallback((node: HTMLVideoElement | null) => {
    if (videoRef.current && videoRef.current !== node) {
      teardownVideoElement(videoRef.current);
    }
    videoRef.current = node;
  }, []);

  const stopPlayback = useCallback(() => {
    hoverSessionIdRef.current += 1;
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    teardownVideoElement(videoRef.current);
    setIsLoadingPreview(false);
    setVideoPlaying(false);
    setIsMuted(true);
    setCurrentTimeSec(0);
    setProgressPct(0);
    setCurrentSrcIndex(0);
    setPreviewUrls([]);
  }, []);

  const beginPreview = useCallback(async () => {
    if (!hoverPreviewEnabled || card.kind !== 'video' || !card.bvid) return;
    const session = ++hoverSessionIdRef.current;
    onPreviewStart(card.id);
    setIsLoadingPreview(true);

    const data = await fetchPreviewStream(card.bvid, card.cid);
    if (session !== hoverSessionIdRef.current) return;

    if (!data) {
      setIsLoadingPreview(false);
      return;
    }

    const urls = [data.url, ...(data.backupUrls ?? [])].filter(Boolean);
    if (urls.length === 0) {
      setIsLoadingPreview(false);
      return;
    }

    setPreviewUrls(urls);
    setCurrentSrcIndex(0);
  }, [card.bvid, card.cid, card.id, card.kind, hoverPreviewEnabled, onPreviewStart]);

  useEffect(() => {
    if (!showVideoEl) return;
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    void el.play().catch(() => {
      setIsLoadingPreview(false);
    });
  }, [showVideoEl, currentVideoSrc, isMuted]);

  useEffect(() => {
    if (!isPreviewActive || !hoverPreviewEnabled) {
      stopPlayback();
    }
  }, [isPreviewActive, hoverPreviewEnabled, stopPlayback]);

  useEffect(() => stopPlayback, [stopPlayback]);

  const onMouseEnter = () => {
    if (!hoverPreviewEnabled || card.kind !== 'video' || !card.bvid) return;
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      void beginPreview();
    }, 320);
  };

  const onMouseLeave = () => {
    stopPlayback();
    onPreviewStop(card.id);
  };

  const handleOpenVideo = () => {
    stopPlayback();
    onPreviewStop(card.id);
  };

  const onVideoTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    setCurrentTimeSec(el.currentTime);
    const total = el.duration && Number.isFinite(el.duration) ? el.duration : card.durationSec;
    if (total > 0) {
      setProgressPct(Math.min(100, Math.max(0, (el.currentTime / total) * 100)));
    }
  };

  const onVideoError = () => {
    if (currentSrcIndex + 1 < previewUrls.length) {
      setCurrentSrcIndex((idx) => idx + 1);
    } else {
      if (card.bvid) previewUrlCache.delete(`${card.bvid}:${card.cid || 0}`);
      setIsLoadingPreview(false);
      setVideoPlaying(false);
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = next;
      }
      return next;
    });
  };

  return (
    <MinimalCard className="bui-vcard" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <a
        className="bui-cover-link"
        href={card.href}
        target={target}
        rel="noopener noreferrer"
        onClick={handleOpenVideo}
      >
        {card.cover && (
          <img
            className="bui-cover-img"
            src={card.cover}
            alt={card.title}
            loading="lazy"
            decoding="async"
          />
        )}

        {showVideoEl && (
          <video
            ref={setVideoRef}
            className={`bui-preview-video${videoPlaying ? ' is-playing' : ''}`}
            src={currentVideoSrc}
            muted={isMuted}
            autoPlay
            playsInline
            loop
            preload="auto"
            onPlaying={() => {
              setIsLoadingPreview(false);
              setVideoPlaying(true);
            }}
            onTimeUpdate={onVideoTimeUpdate}
            onError={onVideoError}
          />
        )}

        {isLoadingPreview && !videoPlaying ? (
          <span className="bui-preview-loading" aria-hidden="true" />
        ) : card.badge && !videoPlaying ? (
          <span className="bui-reason-badge">{card.badge}</span>
        ) : null}

        {card.kind === 'video' && card.bvid && (
          <div className={`bui-cover-actions${inWatchLater || videoPlaying ? ' is-pinned' : ''}`}>
            {videoPlaying && (
              <button
                type="button"
                className="bui-cover-act-btn"
                title={isMuted ? '开启预览声音' : '静音预览'}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleMute();
                }}
              >
                <BuiIcon name={isMuted ? 'volume-x' : 'volume-2'} size={14} />
              </button>
            )}
            <button
              type="button"
              className={`bui-cover-act-btn${inWatchLater ? ' is-done' : ''}`}
              title={inWatchLater ? '移出稍后再看' : '加入稍后再看'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleWatchLater(card);
              }}
            >
              <BuiIcon name={inWatchLater ? 'check' : 'clock'} size={14} />
            </button>
            <button
              type="button"
              className="bui-cover-act-btn"
              title="不感兴趣（本地隐藏）"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDismiss(card);
              }}
            >
              <BuiIcon name="eye-off" size={14} />
            </button>
          </div>
        )}

        <div className="bui-cover-scrim">
          <div className="bui-stats-left">
            {card.views > 0 && (
              <span className="bui-stat-chip">
                <BuiIcon name="play" size={12} />
                <span>{formatCount(card.views)}</span>
              </span>
            )}
            {card.danmaku > 0 && (
              <span className="bui-stat-chip">
                <BuiIcon name="danmaku" size={12} />
                <span>{formatCount(card.danmaku)}</span>
              </span>
            )}
          </div>
          {durationDisplay && <span className="bui-dur-pill">{durationDisplay}</span>}
        </div>

        {videoPlaying && (
          <div className="bui-preview-progress" aria-hidden="true">
            <div className="bui-preview-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </a>

      <MinimalCardBody className="bui-card-body">
        <a
          className="bui-card-title"
          href={card.href}
          target={target}
          rel="noopener noreferrer"
          title={card.title}
          onClick={handleOpenVideo}
        >
          {card.title}
        </a>

        <div className="bui-card-footer">
          {card.authorMid > 0 ? (
            <a
              className="bui-author-link"
              href={`https://space.bilibili.com/${card.authorMid}`}
              target={target}
              rel="noopener noreferrer"
            >
              {card.authorFace && (
                <img className="bui-author-face" src={card.authorFace} alt="" loading="lazy" />
              )}
              <span className="bui-author-name">{card.authorName}</span>
            </a>
          ) : (
            <span className="bui-author-name">{card.authorName}</span>
          )}

          {pubdateLabel && <span className="bui-pubdate">{pubdateLabel}</span>}
        </div>
      </MinimalCardBody>
    </MinimalCard>
  );
}
