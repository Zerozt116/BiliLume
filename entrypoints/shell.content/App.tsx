import { useEffect, useState } from 'react';
import { isPageEnabled } from '../../src/adapters/registry';
import { useSettings } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import ThemeDrawer from './components/ThemeDrawer';
import TopCapsuleBar from './components/TopCapsuleBar';

export interface ShellAppProps {
  currentUrl: string;
  isFullscreen: boolean;
  isNativePeek: boolean;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}

export default function App({
  currentUrl,
  isFullscreen,
  isNativePeek,
  systemPrefersDark,
  updateShadowTokens,
}: ShellAppProps) {
  const { settings } = useSettings();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const routeState = isPageEnabled(currentUrl, settings);
  const shellHidden = isFullscreen || isNativePeek;

  useEffect(() => {
    if (routeState.active) {
      updateShadowTokens(buildShadowTokenCss(settings, systemPrefersDark));
    } else {
      setDrawerOpen(false);
    }
  }, [routeState.active, settings, systemPrefersDark, updateShadowTokens]);

  useEffect(() => {
    if (routeState.active && isFullscreen && !isNativePeek) {
      document.documentElement.dataset.buiFullscreen = 'true';
      setDrawerOpen(false);
    } else {
      document.documentElement.removeAttribute('data-bui-fullscreen');
      if (isNativePeek) setDrawerOpen(false);
    }
  }, [isFullscreen, routeState.active, isNativePeek]);

  useEffect(() => {
    if (routeState.active && drawerOpen && !shellHidden) {
      document.documentElement.dataset.buiDrawerOpen = 'true';
    } else {
      document.documentElement.removeAttribute('data-bui-drawer-open');
    }
    return () => {
      document.documentElement.removeAttribute('data-bui-drawer-open');
    };
  }, [routeState.active, drawerOpen, shellHidden]);

  if (!routeState.active) return null;

  return (
    <div style={{ display: shellHidden ? 'none' : undefined }}>
      <TopCapsuleBar
        activePage={routeState.pageId}
        currentUrl={currentUrl}
        settings={settings}
        drawerOpen={drawerOpen}
        hidden={shellHidden}
        onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
      />
      <ThemeDrawer
        settings={settings}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
