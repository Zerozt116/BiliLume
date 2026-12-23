import { useEffect, useState } from 'react';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildVideoStyleCss,
  clearVideoClutterTags,
  clearVideoHeaderClearance,
  removeVideoCommentsShadowStyles,
  tagVideoDomStructure,
  untagVideoDomStructure,
  VIDEO_STYLE_ELEMENT_ID,
} from '../../src/adapters/video/video-adapter';
import BuiIcon from '../../src/components/BuiIcon';
import { TextureButton } from '../../src/components/cult';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

export interface VideoOverlayProps {
  currentUrl: string;
  isFullscreen: boolean;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean, autoWidescreen: boolean) => void;
}

function ensureVideoStyleInjected() {
  let styleEl = document.getElementById(VIDEO_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = VIDEO_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildVideoStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

export default function VideoOverlay({
  currentUrl,
  isFullscreen,
  systemPrefersDark,
  updateShadowTokens,
  onActiveChange,
}: VideoOverlayProps) {
  const { settings } = useSettings();
  const [nativePeek, setNativePeek] = useState(false);

  const routeState = isPageEnabled(currentUrl, settings);
  const isVideoActive = routeState.pageId === 'video' && routeState.active;

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (isVideoActive) {
      if (!nativePeek) {
        ensureVideoStyleInjected();
        tagVideoDomStructure(document);
      } else {
        document.getElementById(VIDEO_STYLE_ELEMENT_ID)?.remove();
      }
    } else {
      setNativePeek(false);
      untagVideoDomStructure(document);
    }
    onActiveChange(isVideoActive, nativePeek, settings.features.videoAutoWidescreen);
  }, [isVideoActive, nativePeek, settings.features.videoAutoWidescreen, onActiveChange]);

  useEffect(() => {
    return () => {
      untagVideoDomStructure(document);
    };
  }, []);

  const toggleNativePeek = () => {
    const next = !nativePeek;
    setNativePeek(next);
    if (next) {
      document.documentElement.dataset.buiVideoNative = 'true';
      document.documentElement.dataset.buiNativePeek = 'true';
      onActiveChange(isVideoActive, next, settings.features.videoAutoWidescreen);
      document.getElementById(VIDEO_STYLE_ELEMENT_ID)?.remove();
      clearVideoHeaderClearance(document);
      clearVideoClutterTags(document);
      removeVideoCommentsShadowStyles(document);
    } else {
      document.documentElement.removeAttribute('data-bui-video-native');
      document.documentElement.removeAttribute('data-bui-native-peek');
      onActiveChange(isVideoActive, next, settings.features.videoAutoWidescreen);
      ensureVideoStyleInjected();
      tagVideoDomStructure(document);
    }
  };

  if (!isVideoActive || isFullscreen) return null;

  return (
    <TextureButton
      variant="glass"
      size="pill"
      className="bui-video-peek-btn"
      title={nativePeek ? '切换回 BiliLume 影院毛玻璃播放页' : '临时对照原版播放页'}
      onClick={toggleNativePeek}
    >
      <BuiIcon name="layout" size={14} />
      <span>{nativePeek ? '返回影院视图' : '原版播放页'}</span>
    </TextureButton>
  );
}
