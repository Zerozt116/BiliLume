import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  normalizeHex,
  pushSavedCustomColor,
} from '../src/stores/settings-schema';

describe('normalizeHex', () => {
  it('normalizes 3-digit and 6-digit hex strings to uppercase #RRGGBB', () => {
    expect(normalizeHex('#fb7299')).toBe('#FB7299');
    expect(normalizeHex('  #abc  ')).toBe('#AABBCC');
    expect(normalizeHex('38bdf8')).toBe('#38BDF8');
  });

  it('rejects malformed or unsafe color inputs', () => {
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('#GGGGGG')).toBeNull();
    expect(normalizeHex('javascript:alert(1)')).toBeNull();
    expect(normalizeHex('')).toBeNull();
  });
});

describe('mergeSettings', () => {
  it('fills missing fields from DEFAULT_SETTINGS and clamps numeric ranges', () => {
    const merged = mergeSettings({
      theme: {
        mode: 'dark',
        colorSource: 'custom',
        customAccentHex: '#123456',
        wallpaper: {
          enabled: true,
          source: 'url',
          url: 'https://example.com/bg.jpg',
          blurPx: 999,
          dimOpacity: 2.5,
        },
      },
    });

    expect(merged.theme.mode).toBe('dark');
    expect(merged.theme.colorSource).toBe('custom');
    expect(merged.theme.customAccentHex).toBe('#123456');
    expect(merged.theme.wallpaper.blurPx).toBe(32);
    expect(merged.theme.wallpaper.dimOpacity).toBe(0.85);
    expect(merged.pageToggles.space).toBe(true);
    expect(merged.navigation.openVideoInNewTab).toBe(true);
    expect(DEFAULT_SETTINGS.features.homeHoverPreview).toBe(true);
    expect(mergeSettings({ features: { homeHoverPreview: false } }).features.homeHoverPreview).toBe(
      false,
    );
  });

  it('falls back invalid customAccentHex and deduplicates/caps savedCustomColors at 6', () => {
    const merged = mergeSettings({
      theme: {
        customAccentHex: 'not-a-color',
        savedCustomColors: [
          '#fb7299',
          '#FB7299',
          'not-hex',
          '#111111',
          '#222222',
          '#333333',
          '#444444',
          '#555555',
          '#666666',
        ],
      },
    });

    expect(merged.theme.customAccentHex).toBe(DEFAULT_SETTINGS.theme.customAccentHex);
    expect(merged.theme.savedCustomColors).toEqual([
      '#FB7299',
      '#111111',
      '#222222',
      '#333333',
      '#444444',
      '#555555',
    ]);
  });

  it('handles non-object corrupted storage gracefully', () => {
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings('corrupt')).toEqual(DEFAULT_SETTINGS);
  });
});

describe('pushSavedCustomColor', () => {
  it('prepends normalized hex, deduplicates, and caps length at 6', () => {
    const initial = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'];
    expect(pushSavedCustomColor(initial, '#333333')).toEqual([
      '#333333',
      '#111111',
      '#222222',
      '#444444',
      '#555555',
      '#666666',
    ]);
    expect(pushSavedCustomColor(initial, '#abc')).toEqual([
      '#AABBCC',
      '#111111',
      '#222222',
      '#333333',
      '#444444',
      '#555555',
    ]);
    expect(pushSavedCustomColor(initial, 'invalid')).toEqual(initial);
  });
});
