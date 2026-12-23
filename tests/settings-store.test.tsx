import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PopupApp from '../entrypoints/popup/App';
import ThemeDrawer from '../entrypoints/shell.content/components/ThemeDrawer';
import {
  __resetSettingsStoreForTests,
  flushLiveSettings,
  isValidWallpaperDataUrl,
  saveLocalWallpaper,
  SETTINGS_STORAGE_KEY,
  syncDocumentTheme,
  updateSettings,
  updateSettingsLive,
  useSettingsStore,
  WALLPAPER_DATA_STORAGE_KEY,
} from '../src/stores/settings';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/stores/settings-schema';
import { EARLY_PAGE_MASK_STYLE_ID } from '../src/theme/early-page-styles';
import {
  EARLY_STATE_COOKIE_NAME,
  encodeEarlyCookiePayload,
  readEarlyCookieFromDocument,
} from '../src/theme/early-state';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  __resetSettingsStoreForTests();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-active');
  document.documentElement.removeAttribute('data-bui-page');
  document.documentElement.removeAttribute('data-bui-theme');
  document.documentElement.removeAttribute('data-bui-wallpaper');
  document.documentElement.removeAttribute('data-bui-native-peek');
});

describe('useSettingsStore & updateSettings', () => {
  it('updates observable settings without Proxy leakage and persists plain cloneable object', async () => {
    const setMock = vi.fn().mockResolvedValue(undefined);
    const getMock = vi.fn().mockResolvedValue({});
    const removeMock = vi.fn().mockResolvedValue(undefined);
    const addListenerMock = vi.fn();

    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: getMock,
          set: setMock,
          remove: removeMock,
        },
        onChanged: {
          addListener: addListenerMock,
        },
      },
    });

    const store = useSettingsStore();
    await store.ready();

    const updated = await updateSettings((d) => {
      d.theme.mode = 'dark';
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = '#38BDF8';
      d.theme.savedCustomColors.push('#38BDF8');
      d.features.videoAutoWidescreen = true;
      d.pageToggles.video = false;
    });

    expect(updated.theme.mode).toBe('dark');
    expect(store.settings.value.theme.mode).toBe('dark');
    expect(store.settings.value.theme.colorSource).toBe('custom');
    expect(store.settings.value.theme.customAccentHex).toBe('#38BDF8');
    expect(store.settings.value.theme.savedCustomColors).toEqual(['#38BDF8']);
    expect(store.settings.value.features.videoAutoWidescreen).toBe(true);
    expect(store.settings.value.pageToggles.video).toBe(false);

    expect(setMock).toHaveBeenCalledTimes(1);
    const persistedArg = setMock.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
    expect(persistedArg?.[SETTINGS_STORAGE_KEY]).toBeTruthy();
    expect(() => structuredClone(persistedArg)).not.toThrow();
  });

  it('sets data-bui-wallpaper="true", escapes wallpaper CSS URLs, and rejects non-image local data URLs', () => {
    expect(isValidWallpaperDataUrl('data:image/png;base64,AAAA')).toBe(true);
    expect(isValidWallpaperDataUrl('data:text/html;base64,AAAA')).toBe(false);

    const wpSettings = mergeSettings({
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        wallpaper: {
          enabled: true,
          source: 'url',
          url: 'https://example.com/bg.jpg',
          blurPx: 8,
          dimOpacity: 0.3,
        },
      },
    });

    syncDocumentTheme(document, 'https://www.bilibili.com/', wpSettings, '', false);
    expect(document.documentElement.dataset.buiWallpaper).toBe('true');
    const layer = document.getElementById('bui-wallpaper-layer');
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute('style')).toContain('https://example.com/bg.jpg');

    const badLocal = mergeSettings({
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        wallpaper: {
          enabled: true,
          source: 'local',
          url: 'bui-local:wallpaper',
          blurPx: 8,
          dimOpacity: 0.3,
        },
      },
    });
    syncDocumentTheme(
      document,
      'https://www.bilibili.com/',
      badLocal,
      'data:text/html;base64,bad',
      false,
    );
    expect(document.documentElement.hasAttribute('data-bui-wallpaper')).toBe(false);
    expect(document.getElementById('bui-wallpaper-layer')).toBeNull();
  });

  it('allows typing full 6-digit custom HEX (#10B981) without 3rd-digit #RGB clobber in ThemeDrawer and Popup', async () => {
    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({}),
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: {
          addListener: vi.fn(),
        },
      },
    });

    const store = useSettingsStore();
    await store.ready();

    const drawer = render(
      <ThemeDrawer settings={store.settings.value} open={true} onClose={vi.fn()} />,
    );
    const drawerEl = drawer.container.querySelector('input.bui-hex-input') as HTMLInputElement;
    expect(drawerEl).not.toBeNull();

    fireEvent.focus(drawerEl);
    fireEvent.change(drawerEl, { target: { value: '#10B' } });
    // Must NOT expand #10B to #1100BB mid-typing
    expect(drawerEl.value).toBe('#10B');

    await act(async () => {
      fireEvent.change(drawerEl, { target: { value: '#10B981' } });
    });
    expect(store.settings.value.theme.customAccentHex).toBe('#10B981');

    // 3-digit shorthand still commits cleanly on blur
    await act(async () => {
      fireEvent.change(drawerEl, { target: { value: '#F0A' } });
      fireEvent.blur(drawerEl);
    });
    expect(store.settings.value.theme.customAccentHex).toBe('#FF00AA');
    drawer.unmount();

    const popup = render(<PopupApp />);
    const popupEl = popup.container.querySelector('input.popup-hex') as HTMLInputElement;
    expect(popupEl).not.toBeNull();
    fireEvent.focus(popupEl);
    fireEvent.change(popupEl, { target: { value: '#38B' } });
    expect(popupEl.value).toBe('#38B');

    await act(async () => {
      fireEvent.change(popupEl, { target: { value: '#38BDF8' } });
    });
    expect(store.settings.value.theme.customAccentHex).toBe('#38BDF8');
    popup.unmount();
  });

  it('coalesces rapid live drag edits, suppresses stale storage.onChanged self-echoes, and hardens ThemeDrawer wallpaper/a11y', async () => {
    vi.useFakeTimers();
    const listenerHolder: {
      cb: ((changes: Record<string, { newValue?: unknown }>, areaName: string) => void) | null;
    } = { cb: null };
    const setMock = vi.fn().mockResolvedValue(undefined);
    const removeMock = vi.fn().mockResolvedValue(undefined);
    const getMock = vi.fn().mockResolvedValue({});

    vi.stubGlobal('browser', {
      storage: {
        local: { get: getMock, set: setMock, remove: removeMock },
        onChanged: {
          addListener: vi.fn((cb) => {
            listenerHolder.cb = cb;
          }),
        },
      },
    });

    const store = useSettingsStore();
    await store.ready();

    updateSettingsLive((d) => {
      d.theme.wallpaper.blurPx = 10;
    }, 80);
    updateSettingsLive((d) => {
      d.theme.wallpaper.blurPx = 22;
    }, 80);
    expect(store.settings.value.theme.wallpaper.blurPx).toBe(22);
    expect(setMock).toHaveBeenCalledTimes(0);

    listenerHolder.cb?.(
      {
        [SETTINGS_STORAGE_KEY]: {
          newValue: {
            ...DEFAULT_SETTINGS,
            theme: {
              ...DEFAULT_SETTINGS.theme,
              wallpaper: { ...DEFAULT_SETTINGS.theme.wallpaper, blurPx: 4 },
            },
          },
        },
      },
      'local',
    );
    expect(store.settings.value.theme.wallpaper.blurPx).toBe(22);

    await vi.advanceTimersByTimeAsync(90);
    expect(setMock).toHaveBeenCalledTimes(1);

    updateSettingsLive((d) => {
      d.theme.customAccentHex = '#8B5CF6';
    }, 80);
    expect(setMock).toHaveBeenCalledTimes(1);
    await flushLiveSettings();
    expect(setMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();

    expect(await saveLocalWallpaper('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);

    const onClose = vi.fn();
    const drawer = render(
      <ThemeDrawer
        settings={mergeSettings({
          ...store.settings.value,
          theme: {
            ...store.settings.value.theme,
            wallpaper: { ...store.settings.value.theme.wallpaper, enabled: true },
          },
        })}
        open={true}
        onClose={onClose}
      />,
    );

    const switches = drawer.container.querySelectorAll('button[role="switch"]');
    expect(switches.length).toBeGreaterThanOrEqual(13);
    expect(switches[0]?.getAttribute('aria-checked')).toBeDefined();

    const wpInput = drawer.container.querySelector(
      'input[placeholder*="https://"]',
    ) as HTMLInputElement;
    expect(wpInput).not.toBeNull();
    fireEvent.change(wpInput, { target: { value: 'https://example.com/wall.webp' } });
    const saveBtns = drawer.container.querySelectorAll('button.bui-save-btn');
    await act(async () => {
      fireEvent.click(saveBtns[1]!);
    });
    expect(removeMock).toHaveBeenCalledWith(WALLPAPER_DATA_STORAGE_KEY);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    drawer.unmount();
  });

  it('skips WALLPAPER_DATA_STORAGE_KEY unless includeWallpaper is opted in and deduplicates storage.onChanged self-echoes', async () => {
    const listenerHolder: {
      cb: ((changes: Record<string, { newValue?: unknown }>, areaName: string) => void) | null;
    } = { cb: null };
    const getMock = vi.fn().mockResolvedValue({
      [SETTINGS_STORAGE_KEY]: {
        ...DEFAULT_SETTINGS,
        theme: {
          ...DEFAULT_SETTINGS.theme,
          wallpaper: {
            enabled: true,
            source: 'local',
            url: 'bui-local:wallpaper',
            blurPx: 8,
            dimOpacity: 0.3,
          },
        },
      },
      [WALLPAPER_DATA_STORAGE_KEY]: 'data:image/png;base64,AAAA',
    });

    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: getMock,
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: {
          addListener: vi.fn((cb) => {
            listenerHolder.cb = cb;
          }),
        },
      },
    });

    const store = useSettingsStore();
    await store.ready();
    expect(getMock).toHaveBeenCalledWith(SETTINGS_STORAGE_KEY);
    expect(getMock).not.toHaveBeenCalledWith(WALLPAPER_DATA_STORAGE_KEY);
    expect(store.localWallpaperDataUrl.value).toBe('');

    const subSpy = vi.fn();
    const unsub = store.subscribe(subSpy);
    // Identical self-echo must NOT notify subscribers
    listenerHolder.cb?.(
      { [SETTINGS_STORAGE_KEY]: { newValue: store.settings.value } },
      'local',
    );
    expect(subSpy).not.toHaveBeenCalled();
    unsub();

    // Shell opt-in loads local wallpaper lazily
    const shellStore = useSettingsStore({ includeWallpaper: true });
    await shellStore.ready();
    expect(getMock).toHaveBeenCalledWith(WALLPAPER_DATA_STORAGE_KEY);
    expect(shellStore.localWallpaperDataUrl.value).toBe('data:image/png;base64,AAAA');
  });

  it('synchronously seeds store from early cookie before ready() resolves and mirrors updates to early cookie + page styles', async () => {
    const seeded = mergeSettings({
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        mode: 'dark',
        colorSource: 'custom',
        customAccentHex: '#38BDF8',
      },
      pageToggles: {
        ...DEFAULT_SETTINGS.pageToggles,
        video: false,
      },
    });
    document.cookie = `${EARLY_STATE_COOKIE_NAME}=${encodeEarlyCookiePayload(seeded, 1760000000000)}; path=/`;

    const deferred: { resolve: ((val: Record<string, unknown>) => void) | null } = {
      resolve: null,
    };
    const getMock = vi.fn(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          deferred.resolve = resolve;
        }),
    );

    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: getMock,
          set: vi.fn().mockResolvedValue(undefined),
          remove: vi.fn().mockResolvedValue(undefined),
        },
        onChanged: {
          addListener: vi.fn(),
        },
      },
    });

    const store = useSettingsStore();
    // Synchronously available before browser.storage.local.get resolves
    expect(store.initialized.value).toBe(false);
    expect(store.settings.value.theme.mode).toBe('dark');
    expect(store.settings.value.theme.colorSource).toBe('custom');
    expect(store.settings.value.theme.customAccentHex).toBe('#38BDF8');
    expect(store.settings.value.pageToggles.video).toBe(false);

    // Resolve async storage load with final settings
    deferred.resolve?.({
      [SETTINGS_STORAGE_KEY]: {
        ...seeded,
        theme: { ...seeded.theme, presetId: 'mint' },
      },
    });
    await store.ready();
    expect(store.initialized.value).toBe(true);
    expect(store.settings.value.theme.presetId).toBe('mint');

    // updateSettings persists early cookie immediately
    await updateSettings((d) => {
      d.theme.mode = 'light';
      d.theme.presetId = 'amber';
    });
    const cookie = readEarlyCookieFromDocument(document);
    expect(cookie?.settings.theme.mode).toBe('light');
    expect(cookie?.settings.theme.presetId).toBe('amber');

    // syncDocumentTheme injects early page mask on home and promotes to head
    syncDocumentTheme(document, 'https://www.bilibili.com/', store.settings.value, '', false);
    const maskEl = document.getElementById(EARLY_PAGE_MASK_STYLE_ID);
    expect(maskEl).not.toBeNull();
    expect(maskEl?.parentElement).toBe(document.head);
  });
});
