import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/stores/settings-schema';
import {
  applyEarlyStateToDocument,
  EARLY_STYLE_ELEMENT_ID,
  serializeEarlyState,
} from '../src/theme/early-state';

describe('applyEarlyStateToDocument', () => {
  it('injects zero-FOUC style and active attributes on allowlisted enabled pages', () => {
    document.documentElement.removeAttribute('data-bui-active');
    document.getElementById(EARLY_STYLE_ELEMENT_ID)?.remove();

    const snapshot = serializeEarlyState(DEFAULT_SETTINGS);
    const active = applyEarlyStateToDocument(document, 'https://www.bilibili.com/', snapshot);

    expect(active).toBe(true);
    expect(document.documentElement.dataset.buiActive).toBe('true');
    expect(document.documentElement.dataset.buiPage).toBe('home');
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).not.toBeNull();
  });

  it('performs 100% full native rollback when page toggle is disabled or URL is unlisted', () => {
    const disabledSpace = serializeEarlyState({
      ...DEFAULT_SETTINGS,
      pageToggles: { ...DEFAULT_SETTINGS.pageToggles, space: false },
    });

    const spaceActive = applyEarlyStateToDocument(
      document,
      'https://space.bilibili.com/12345',
      disabledSpace,
    );
    expect(spaceActive).toBe(false);
    expect(document.documentElement.dataset.buiActive).toBeUndefined();
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).toBeNull();

    const bangumiActive = applyEarlyStateToDocument(
      document,
      'https://www.bilibili.com/bangumi/play/ep123',
      serializeEarlyState(DEFAULT_SETTINGS),
    );
    expect(bangumiActive).toBe(false);
    expect(document.documentElement.dataset.buiActive).toBeUndefined();
  });

  it('falls back safely without throwing on corrupt JSON snapshot', () => {
    const active = applyEarlyStateToDocument(
      document,
      'https://www.bilibili.com/',
      '{corrupt-json',
    );
    expect(active).toBe(true);
    expect(document.getElementById(EARLY_STYLE_ELEMENT_ID)).not.toBeNull();
  });
});
