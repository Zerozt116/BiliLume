import { useEffect, useState } from 'react';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildSpaceStyleCss,
  clearSpaceDomTags,
  SPACE_STYLE_ELEMENT_ID,
  tagSpaceDomStructure,
  untagSpaceDomStructure,
} from '../../src/adapters/space/space-adapter';
import BuiIcon from '../../src/components/BuiIcon';
import { TextureButton } from '../../src/components/cult';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

export interface SpaceOverlayProps {
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean, hoverPreviewEnabled: boolean) => void;
}

function ensureSpaceStyleInjected() {
  let styleEl = document.getElementById(SPACE_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = SPACE_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildSpaceStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

export default function SpaceOverlay({
  currentUrl,
  systemPrefersDark,
  updateShadowTokens,
  onActiveChange,
}: SpaceOverlayProps) {
  const { settings } = useSettings();
  const [nativePeek, setNativePeek] = useState(false);

  const routeState = isPageEnabled(currentUrl, settings);
  const isSpaceActive = routeState.pageId === 'space' && routeState.active;

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (isSpaceActive) {
      if (!nativePeek) {
        ensureSpaceStyleInjected();
        tagSpaceDomStructure(document);
      } else {
        document.getElementById(SPACE_STYLE_ELEMENT_ID)?.remove();
      }
    } else {
      setNativePeek(false);
      untagSpaceDomStructure(document);
    }
    onActiveChange(isSpaceActive, nativePeek, settings.features.homeHoverPreview);
  }, [isSpaceActive, nativePeek, settings.features.homeHoverPreview, onActiveChange]);

  useEffect(() => {
    return () => {
      untagSpaceDomStructure(document);
    };
  }, []);

  const toggleNativePeek = () => {
    const next = !nativePeek;
    setNativePeek(next);
    if (next) {
      document.documentElement.dataset.buiSpaceNative = 'true';
      document.documentElement.dataset.buiNativePeek = 'true';
      onActiveChange(isSpaceActive, true, settings.features.homeHoverPreview);
      document.getElementById(SPACE_STYLE_ELEMENT_ID)?.remove();
      clearSpaceDomTags(document);
    } else {
      document.documentElement.removeAttribute('data-bui-space-native');
      document.documentElement.removeAttribute('data-bui-native-peek');
      ensureSpaceStyleInjected();
      tagSpaceDomStructure(document);
      onActiveChange(isSpaceActive, false, settings.features.homeHoverPreview);
    }
  };

  if (!isSpaceActive) return null;

  return (
    <TextureButton
      variant="glass"
      size="pill"
      className="bui-space-peek-btn"
      title={nativePeek ? '切换回 BiliLume 紧凑毛玻璃个人空间' : '临时对照原版个人空间'}
      onClick={toggleNativePeek}
    >
      <BuiIcon name="layout" size={14} />
      <span>{nativePeek ? '返回紧凑空间' : '原版空间'}</span>
    </TextureButton>
  );
}
