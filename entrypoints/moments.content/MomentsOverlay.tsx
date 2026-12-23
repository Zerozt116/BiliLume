import { AnimatePresence } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
  clearMomentsItemTags,
  ensureMomentsStyleInjected,
  MOMENTS_STYLE_ELEMENT_ID,
  removeMomentsCommentsShadowStyles,
  tagMomentsDomStructure,
  toggleMomentsVideoOnlyFilter,
  untagMomentsDomStructure,
} from '../../src/adapters/moments/moments-adapter';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon from '../../src/components/BuiIcon';
import { TextureButton } from '../../src/components/cult';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

export interface MomentsOverlayProps {
  currentUrl: string;
  systemPrefersDark: boolean;
  nativeTabLabel: string | null;
  hasVideoTab: boolean;
  isDetailRoute: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean) => void;
}

export default function MomentsOverlay({
  currentUrl,
  systemPrefersDark,
  nativeTabLabel,
  hasVideoTab,
  isDetailRoute,
  updateShadowTokens,
  onActiveChange,
}: MomentsOverlayProps) {
  const { settings } = useSettings();
  const [nativePeek, setNativePeek] = useState(false);
  const [videoOnly, setVideoOnly] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const prevHasVideoTabRef = useRef<boolean>(hasVideoTab);
  const videoOnlyRef = useRef(videoOnly);
  videoOnlyRef.current = videoOnly;

  const routeState = isPageEnabled(currentUrl, settings);
  const isMomentsActive = routeState.pageId === 'moments' && routeState.active;

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 520);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      untagMomentsDomStructure(document);
    };
  }, []);

  useEffect(() => {
    if (isDetailRoute && videoOnlyRef.current) {
      setVideoOnly(false);
      document.documentElement.removeAttribute('data-bui-moments-video-only');
    }
  }, [isDetailRoute]);

  useEffect(() => {
    const prevHasTab = prevHasVideoTabRef.current;
    prevHasVideoTabRef.current = hasVideoTab;
    if (isDetailRoute || nativePeek) return;
    if (!prevHasTab && hasVideoTab && videoOnlyRef.current && nativeTabLabel !== '视频投稿') {
      toggleMomentsVideoOnlyFilter(document, true);
      return;
    }
    if (!hasVideoTab || !nativeTabLabel) return;
    if (nativeTabLabel === '视频投稿') {
      if (!videoOnlyRef.current) {
        setVideoOnly(true);
        document.documentElement.dataset.buiMomentsVideoOnly = 'true';
      }
    } else if (videoOnlyRef.current) {
      setVideoOnly(false);
      document.documentElement.removeAttribute('data-bui-moments-video-only');
    }
  }, [nativeTabLabel, hasVideoTab, isDetailRoute, nativePeek]);

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (isMomentsActive) {
      if (!nativePeek) {
        ensureMomentsStyleInjected(document);
      } else {
        document.getElementById(MOMENTS_STYLE_ELEMENT_ID)?.remove();
      }
    } else {
      setNativePeek(false);
      setVideoOnly(false);
      untagMomentsDomStructure(document);
    }
    onActiveChange(isMomentsActive, nativePeek);
  }, [isMomentsActive, nativePeek, onActiveChange]);

  const scrollToTop = () => {
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const toggleVideoOnly = () => {
    const next = !videoOnly;
    setVideoOnly(next);
    toggleMomentsVideoOnlyFilter(document, next);
  };

  const toggleNativePeek = () => {
    const next = !nativePeek;
    setNativePeek(next);
    if (next) {
      document.documentElement.dataset.buiMomentsNative = 'true';
      document.documentElement.dataset.buiNativePeek = 'true';
      onActiveChange(isMomentsActive, next);
      document.getElementById(MOMENTS_STYLE_ELEMENT_ID)?.remove();
      clearMomentsItemTags(document);
      removeMomentsCommentsShadowStyles(document);
      if (videoOnly) {
        setVideoOnly(false);
        toggleMomentsVideoOnlyFilter(document, false);
      }
    } else {
      document.documentElement.removeAttribute('data-bui-moments-native');
      document.documentElement.removeAttribute('data-bui-native-peek');
      onActiveChange(isMomentsActive, next);
      ensureMomentsStyleInjected(document);
      tagMomentsDomStructure(document);
    }
  };

  if (!isMomentsActive) return null;

  return (
    <div className="bui-moments-fab-group">
      <AnimatePresence>
        {!nativePeek && showBackToTop && (
          <TextureButton
            key="bui-moments-backtop"
            variant="icon"
            size="fab"
            initial={{ opacity: 0, scale: 0.85, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 6 }}
            className="bui-moments-icon-btn"
            title="回到顶部"
            aria-label="回到顶部"
            onClick={scrollToTop}
          >
            <BuiIcon name="arrow-up" size={16} />
          </TextureButton>
        )}
      </AnimatePresence>
      {!nativePeek && !isDetailRoute && (
        <TextureButton
          variant="glass"
          size="pill"
          active={videoOnly}
          className={`bui-moments-pill-btn${videoOnly ? ' is-active' : ''}`}
          aria-pressed={videoOnly}
          title={videoOnly ? '点击取消仅看视频筛选' : '仅看视频投稿动态'}
          onClick={toggleVideoOnly}
        >
          <BuiIcon name="film" size={14} />
          <span>仅看视频</span>
        </TextureButton>
      )}
      <TextureButton
        variant="glass"
        size="pill"
        className="bui-moments-pill-btn"
        aria-pressed={nativePeek}
        title={nativePeek ? '切换回 BiliLume 居中沉浸动态流' : '临时对照原版动态页'}
        onClick={toggleNativePeek}
      >
        <BuiIcon name="layout" size={14} />
        <span>{nativePeek ? '返回沉浸流' : '原版动态'}</span>
      </TextureButton>
    </div>
  );
}
