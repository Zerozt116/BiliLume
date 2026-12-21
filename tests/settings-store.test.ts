import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import PopupApp from '../entrypoints/popup/App.vue';
import ThemeDrawer from '../entrypoints/shell.content/components/ThemeDrawer.vue';
import {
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

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bui-active');
  document.documentElement.removeAttribute('data-bui-page');
  document.documentElement.removeAttribute('data-bui-theme');
  document.documentElement.removeAttribute('data-bui-wallpaper');
  document.documentElement.removeAttribute('data-bui-native-peek');
});

describe('useSettingsStore & updateSettings', () => {
  it('updates reactive Vue ref settings without throwing DataCloneError and persists plain cloneable object', async () => {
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
    // Prove zero Vue reactive Proxy leakage into browser.storage.local.set payload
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

    // Invalid local data URL must not mount wallpaper layer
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
    syncDocumentTheme(document, 'https://www.bilibili.com/', badLocal, 'data:text/html;base64,bad', false);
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

    const drawer = mount(ThemeDrawer, {
      props: { settings: store.settings.value, open: true },
    });
    const drawerInput = drawer.find('input.bui-hex-input');
    const drawerEl = drawerInput.element as HTMLInputElement;
    await drawerInput.trigger('focus');
    drawerEl.value = '#10B';
    await drawerInput.trigger('input');
    await nextTick();
    // Must NOT expand #10B to #1100BB mid-typing!
    expect(drawerEl.value).toBe('#10B');

    drawerEl.value = '#10B981';
    await drawerInput.trigger('input');
    await nextTick();
    expect(store.settings.value.theme.customAccentHex).toBe('#10B981');

    // 3-digit shorthand still commits cleanly on blur
    drawerEl.value = '#F0A';
    await drawerInput.trigger('input');
    await drawerInput.trigger('blur');
    await nextTick();
    expect(store.settings.value.theme.customAccentHex).toBe('#FF00AA');
    drawer.unmount();

    const popup = mount(PopupApp);
    const popupInput = popup.find('input.popup-hex');
    const popupEl = popupInput.element as HTMLInputElement;
    await popupInput.trigger('focus');
    popupEl.value = '#38B';
    await popupInput.trigger('input');
    await nextTick();
    expect(popupEl.value).toBe('#38B');
    popupEl.value = '#38BDF8';
    await popupInput.trigger('input');
    await nextTick();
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

    // Rapid live slider drags update synchronously and coalesce storage.set
    updateSettingsLive((d) => {
      d.theme.wallpaper.blurPx = 10;
    }, 80);
    updateSettingsLive((d) => {
      d.theme.wallpaper.blurPx = 22;
    }, 80);
    expect(store.settings.value.theme.wallpaper.blurPx).toBe(22);
    expect(setMock).toHaveBeenCalledTimes(0);

    // Stale self-echo during pending live write must NOT overwrite latest drag value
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

    // flushLiveSettings immediately persists pending drag edits before 80ms elapses (e.g. popup close)
    updateSettingsLive((d) => {
      d.theme.customAccentHex = '#8B5CF6';
    }, 80);
    expect(setMock).toHaveBeenCalledTimes(1);
    await flushLiveSettings();
    expect(setMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();

    // saveLocalWallpaper rejects unsupported MIME types with false
    expect(await saveLocalWallpaper('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);

    // ThemeDrawer Escape closes drawer, toggles expose ARIA switch semantics, and URL wallpaper clears local storage
    const onClose = vi.fn();
    const drawer = mount(ThemeDrawer, {
      props: {
        settings: mergeSettings({
          ...store.settings.value,
          theme: {
            ...store.settings.value.theme,
            wallpaper: { ...store.settings.value.theme.wallpaper, enabled: true },
          },
        }),
        open: true,
        onClose,
      },
    });

    const switches = drawer.findAll('button[role="switch"]');
    expect(switches.length).toBeGreaterThanOrEqual(13);
    expect(switches[0]?.attributes('aria-checked')).toBeDefined();

    const wpInput = drawer.find('input[placeholder*="https://"]');
    await wpInput.setValue('https://example.com/wall.webp');
    await drawer.findAll('button.bui-save-btn')[1]?.trigger('click');
    await nextTick();
    expect(removeMock).toHaveBeenCalledWith(WALLPAPER_DATA_STORAGE_KEY);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    drawer.unmount();
  });
});
