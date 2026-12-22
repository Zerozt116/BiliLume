import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BRAND_DESCRIPTION,
  BRAND_DISPLAY_NAME,
  BRAND_MANIFEST_NAME,
  BRAND_NAME_EN,
} from '../src/brand';
import BuiLogo from '../src/components/BuiLogo';
import { SETTINGS_STORAGE_KEY } from '../src/stores/settings';
import { EARLY_STATE_STORAGE_KEY } from '../src/theme/early-state';

interface MinimalFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: 'utf8'): string;
  readFileSync(p: string): Uint8Array;
}

interface MinimalPath {
  resolve(...parts: string[]): string;
  dirname(p: string): string;
  join(...parts: string[]): string;
}

interface MinimalUrl {
  fileURLToPath(url: string): string;
}

async function loadNodeHelpers() {
  const fsMod = 'node:fs';
  const pathMod = 'node:path';
  const urlMod = 'node:url';
  const fs = (await import(/* @vite-ignore */ fsMod)) as MinimalFs;
  const path = (await import(/* @vite-ignore */ pathMod)) as MinimalPath;
  const { fileURLToPath } = (await import(/* @vite-ignore */ urlMod)) as MinimalUrl;
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return { fs, path, rootDir };
}

afterEach(() => {
  cleanup();
});

describe('BiliLume brand identity & logo system', () => {
  it('exports official BiliLume brand constants without Chinese brand suffix', () => {
    expect(BRAND_NAME_EN).toBe('BiliLume');
    expect(BRAND_DISPLAY_NAME).toBe('BiliLume');
    expect(BRAND_MANIFEST_NAME).toBe('BiliLume — Bilibili 极简毛玻璃 UI');
    expect(BRAND_DESCRIPTION).toContain('毛玻璃');
  });

  it('renders BuiLogo badge & mark variants as crisp vector SVGs with OKLCH contrast tokens and unique gradient IDs', () => {
    const badgeA = render(<BuiLogo size={26} variant="badge" />);
    const badgeB = render(<BuiLogo size={20} variant="badge" />);
    const mark = render(<BuiLogo size={18} variant="mark" />);

    const svgA = badgeA.container.querySelector('svg');
    const svgB = badgeB.container.querySelector('svg');
    const svgMark = mark.container.querySelector('svg');

    expect(svgA).not.toBeNull();
    expect(svgA?.getAttribute('width')).toBe('26');
    expect(svgA?.getAttribute('height')).toBe('26');
    expect(badgeA.container.textContent).toBe('');

    expect(svgMark).not.toBeNull();
    expect(svgMark?.getAttribute('width')).toBe('18');
    expect(svgMark?.getAttribute('height')).toBe('18');
    expect(mark.container.textContent).toBe('');

    const htmlA = badgeA.container.innerHTML;
    expect(htmlA).toContain('--bui-accent');
    expect(htmlA).toContain('#ffffff');
    expect(htmlA).not.toContain('--bui-accent-fg');
    expect(htmlA).not.toContain('#111318');

    const gradIdA = badgeA.container.querySelector('linearGradient')?.getAttribute('id');
    const gradIdB = badgeB.container.querySelector('linearGradient')?.getAttribute('id');
    expect(gradIdA).toBeTruthy();
    expect(gradIdB).toBeTruthy();
    expect(gradIdA).not.toBe(gradIdB);
  });

  it('ships valid master logo.svg and RGBA PNG extension icons at 16/32/48/96/128px', async () => {
    const { fs, path, rootDir } = await loadNodeHelpers();

    const svgPath = path.join(rootDir, 'public/icon/logo.svg');
    expect(fs.existsSync(svgPath)).toBe(true);
    const svgText = fs.readFileSync(svgPath, 'utf8');
    expect(svgText).toContain('viewBox="0 0 128 128"');
    expect(svgText).toContain('<rect');
    expect(svgText).toContain('<path');

    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (const size of [16, 32, 48, 96, 128]) {
      const iconPath = path.join(rootDir, `public/icon/${size}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      const bytes = fs.readFileSync(iconPath);
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      expect(Array.from(bytes.subarray(0, 8))).toEqual(pngMagic);
      const ihdr = String.fromCharCode(...Array.from(bytes.subarray(12, 16)));
      expect(ihdr).toBe('IHDR');
      const width = view.getUint32(16, false);
      const height = view.getUint32(20, false);
      const colorType = bytes[25];
      expect(width).toBe(size);
      expect(height).toBe(size);
      expect(colorType).toBe(6);
    }
  });

  it('preserves stable bui:* storage keys for user theme and early-state persistence', () => {
    expect(SETTINGS_STORAGE_KEY).toBe('bui:settings-v1');
    expect(EARLY_STATE_STORAGE_KEY).toBe('bui:early-state-v1');
  });
});
