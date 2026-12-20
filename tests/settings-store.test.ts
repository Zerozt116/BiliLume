import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SETTINGS_STORAGE_KEY,
  updateSettings,
  useSettingsStore,
} from '../src/stores/settings';

afterEach(() => {
  vi.unstubAllGlobals();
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
});
