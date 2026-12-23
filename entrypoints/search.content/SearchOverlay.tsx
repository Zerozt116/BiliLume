import { useEffect, useState } from 'react';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildSearchStyleCss,
  clearSearchDomTags,
  SEARCH_STYLE_ELEMENT_ID,
  tagSearchDomStructure,
  untagSearchDomStructure,
} from '../../src/adapters/search/search-adapter';
import BuiIcon from '../../src/components/BuiIcon';
import { TextureButton } from '../../src/components/cult';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

export interface SearchOverlayProps {
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean, hoverPreviewEnabled: boolean) => void;
}

function ensureSearchStyleInjected() {
  let styleEl = document.getElementById(SEARCH_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = SEARCH_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildSearchStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

export default function SearchOverlay({
  currentUrl,
  systemPrefersDark,
  updateShadowTokens,
  onActiveChange,
}: SearchOverlayProps) {
  const { settings } = useSettings();
  const [nativePeek, setNativePeek] = useState(false);

  const routeState = isPageEnabled(currentUrl, settings);
  const isSearchActive = routeState.pageId === 'search' && routeState.active;

  useEffect(() => {
    updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
  }, [settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (isSearchActive) {
      if (!nativePeek) {
        ensureSearchStyleInjected();
        tagSearchDomStructure(document);
      } else {
        document.getElementById(SEARCH_STYLE_ELEMENT_ID)?.remove();
      }
    } else {
      setNativePeek(false);
      untagSearchDomStructure(document);
    }
    onActiveChange(isSearchActive, nativePeek, settings.features.homeHoverPreview);
  }, [isSearchActive, nativePeek, settings.features.homeHoverPreview, onActiveChange]);

  useEffect(() => {
    return () => {
      untagSearchDomStructure(document);
    };
  }, []);

  const toggleNativePeek = () => {
    const next = !nativePeek;
    setNativePeek(next);
    if (next) {
      document.documentElement.dataset.buiSearchNative = 'true';
      document.documentElement.dataset.buiNativePeek = 'true';
      onActiveChange(isSearchActive, true, settings.features.homeHoverPreview);
      document.getElementById(SEARCH_STYLE_ELEMENT_ID)?.remove();
      clearSearchDomTags(document);
    } else {
      document.documentElement.removeAttribute('data-bui-search-native');
      document.documentElement.removeAttribute('data-bui-native-peek');
      ensureSearchStyleInjected();
      tagSearchDomStructure(document);
      onActiveChange(isSearchActive, false, settings.features.homeHoverPreview);
    }
  };

  if (!isSearchActive) return null;

  return (
    <TextureButton
      variant="glass"
      size="pill"
      className="bui-search-peek-btn"
      title={nativePeek ? '切换回 BiliLume 4 列毛玻璃搜索视图' : '临时对照原版搜索页'}
      onClick={toggleNativePeek}
    >
      <BuiIcon name="layout" size={14} />
      <span>{nativePeek ? '返回毛玻璃视图' : '原版搜索页'}</span>
    </TextureButton>
  );
}
