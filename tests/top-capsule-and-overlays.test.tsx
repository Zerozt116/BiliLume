import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MomentsOverlay from '../entrypoints/moments.content/MomentsOverlay';
import PopupApp from '../entrypoints/popup/App';
import TopCapsuleBar from '../entrypoints/shell.content/components/TopCapsuleBar';
import SpaceOverlay from '../entrypoints/space.content/SpaceOverlay';
import VideoOverlay from '../entrypoints/video.content/VideoOverlay';
import { __resetSettingsStoreForTests, SETTINGS_STORAGE_KEY } from '../src/stores/settings';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';
import { installShadowEditableKeyGuard } from '../src/utils/dom';
import { createReactShadowBridge } from '../src/utils/react-shadow-ui';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  __resetSettingsStoreForTests();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  for (const attr of Array.from(document.documentElement.attributes)) {
    if (attr.name.startsWith('data-bui-')) {
      document.documentElement.removeAttribute(attr.name);
    }
  }
});

describe('TopCapsuleBar search layout & keyboard ergonomics', () => {
  it('keeps left nav bare inside single glass capsule, allows typing "/" inside search input, and closes on Escape', () => {
    vi.stubGlobal('browser', {
      runtime: { sendMessage: vi.fn().mockResolvedValue({ ok: false }) },
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: { addListener: vi.fn() },
      },
    });

    const { container } = render(
      <TopCapsuleBar
        activePage="home"
        currentUrl="https://www.bilibili.com/"
        settings={DEFAULT_SETTINGS}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
      />,
    );

    // Left nav must NOT nest a second .cult-texture-surface inside .bui-glass-capsule
    const leftNav = container.querySelector('nav.bui-glass-capsule');
    expect(leftNav).not.toBeNull();
    expect(leftNav?.querySelector('.cult-texture-surface')).toBeNull();

    // DynamicIslandSearch inner surface must be absolute so left/right capsules stay pinned
    const islandSurface = container.querySelector('.bui-search-wrap > div');
    expect(islandSurface?.className).toContain('absolute');
    expect(islandSurface?.className).toContain('top-0');

    // Focusing search input and typing "/" must NOT be prevented
    const input = container.querySelector('input.bui-search-input') as HTMLInputElement;
    expect(input).not.toBeNull();
    fireEvent.focus(input);

    const slashInside = new KeyboardEvent('keydown', {
      key: '/',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(slashInside);
    expect(slashInside.defaultPrevented).toBe(false);

    // Pressing Escape blurs and closes search
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(escEvent);
    expect(escEvent.defaultPrevented).toBe(true);
  });
});

describe('installShadowEditableKeyGuard', () => {
  it('blocks host-page shortcuts for trusted keys in BiliLume ShadowRoot inputs while preserving local keydown & Escape', () => {
    const uninstall = installShadowEditableKeyGuard(window);
    const hostSpy = vi.fn();
    window.addEventListener('keydown', hostSpy, true);

    const host = document.createElement('bili-glass-shell');
    const shadow = host.attachShadow({ mode: 'open' });
    const input = document.createElement('input');
    shadow.appendChild(input);
    document.body.appendChild(host);

    const localSpy = vi.fn();
    shadow.addEventListener('keydown', localSpy);

    const fEvent = new KeyboardEvent('keydown', {
      key: 'f',
      code: 'KeyF',
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    Object.defineProperty(fEvent, 'isTrusted', { value: true });
    input.dispatchEvent(fEvent);

    // Host listener registered after guard must NOT fire; shadow listener receives synthetic composed:false event
    expect(hostSpy).not.toHaveBeenCalled();
    expect(localSpy).toHaveBeenCalledTimes(1);
    expect((localSpy.mock.calls[0]?.[0] as KeyboardEvent).composed).toBe(false);

    // Escape passes through to window capture listeners
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    Object.defineProperty(escEvent, 'isTrusted', { value: true });
    input.dispatchEvent(escEvent);
    expect(hostSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener('keydown', hostSpy, true);
    uninstall();
  });
});

describe('createReactShadowBridge & Overlay Native Peek lifecycles', () => {
  it('seeds initial shadow token CSS synchronously before first render and bails out on identical state patches', () => {
    const bridge = createReactShadowBridge({ count: 1 }, 'bui-test-tokens');
    const listener = vi.fn();
    const unsub = bridge.subscribe(listener);

    bridge.setState({ count: 1 });
    expect(listener).not.toHaveBeenCalled();
    bridge.setState({ count: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();

    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    shadow.appendChild(container);
    document.body.appendChild(host);

    const root = bridge.mountRoot(
      container,
      shadow,
      (state) => <span>{state.count}</span>,
      ':host { --bui-accent: #fb7299; }',
    );
    expect(shadow.getElementById('bui-test-tokens')?.textContent).toBe(
      ':host { --bui-accent: #fb7299; }',
    );
    act(() => {
      root.unmount();
    });
  });

  it('toggles Native Peek cleanly on MomentsOverlay, VideoOverlay, and SpaceOverlay', () => {
    const onActive = vi.fn();
    const moments = render(
      <MomentsOverlay
        currentUrl="https://t.bilibili.com/"
        systemPrefersDark={false}
        nativeTabLabel="全部"
        hasVideoTab={true}
        isDetailRoute={false}
        updateShadowTokens={vi.fn()}
        onActiveChange={onActive}
      />,
    );
    const momentsPeekBtn = moments.getByText('原版动态').closest('button')!;
    fireEvent.click(momentsPeekBtn);
    expect(document.documentElement.dataset.buiMomentsNative).toBe('true');
    expect(document.documentElement.dataset.buiNativePeek).toBe('true');
    fireEvent.click(moments.getByText('返回沉浸流').closest('button')!);
    expect(document.documentElement.hasAttribute('data-bui-moments-native')).toBe(false);
    moments.unmount();

    const video = render(
      <VideoOverlay
        currentUrl="https://www.bilibili.com/video/BV1xx411c7mD/"
        isFullscreen={false}
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
        onActiveChange={vi.fn()}
      />,
    );
    fireEvent.click(video.getByText('原版播放页').closest('button')!);
    expect(document.documentElement.dataset.buiVideoNative).toBe('true');
    video.unmount();

    const space = render(
      <SpaceOverlay
        currentUrl="https://space.bilibili.com/12345"
        systemPrefersDark={false}
        updateShadowTokens={vi.fn()}
        onActiveChange={vi.fn()}
      />,
    );
    fireEvent.click(space.getByText('原版空间').closest('button')!);
    expect(document.documentElement.dataset.buiSpaceNative).toBe('true');
    space.unmount();
  });
});

describe('PopupApp dark mode theme & document sync', () => {
  it('applies light --bui-text-1 on .popup-wrap and syncs document colorScheme and body color in dark mode', async () => {
    const darkSettings = {
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        mode: 'dark' as const,
      },
    };
    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({ [SETTINGS_STORAGE_KEY]: darkSettings }),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: { addListener: vi.fn() },
      },
    });

    const { container, unmount } = render(<PopupApp />);

    await waitFor(() => {
      const wrap = container.querySelector('.popup-wrap') as HTMLElement | null;
      expect(wrap).not.toBeNull();
      expect(wrap?.style.getPropertyValue('--bui-text-1')).toBe('#F1F5F9');
      expect(document.documentElement.style.colorScheme).toBe('dark');
      expect(document.body.style.background).toBe('#0D1017');
      expect(document.body.style.color).toBe('#F1F5F9');
    });

    unmount();
    expect(document.documentElement.style.colorScheme).toBe('');
    expect(document.body.style.background).toBe('');
    expect(document.body.style.color).toBe('');
  });
});
