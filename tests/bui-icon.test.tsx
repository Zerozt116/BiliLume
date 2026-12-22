import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import BuiIcon, { type BuiIconName } from '../src/components/BuiIcon';

const ALL_ICONS: BuiIconName[] = [
  'bili',
  'home',
  'moments',
  'library',
  'clock',
  'search',
  'bell',
  'palette',
  'user',
  'sun',
  'moon',
  'monitor',
  'close',
  'chevron-right',
  'upload',
  'trash',
  'refresh',
  'filter',
  'eye-off',
  'play',
  'danmaku',
  'check',
  'flame',
  'sparkles',
  'users',
  'film',
  'layout',
  'volume-2',
  'volume-x',
  'arrow-up',
];

afterEach(() => {
  cleanup();
});

describe('BuiIcon', () => {
  it('renders crisp vector SVG geometry for every registered icon with zero emoji text', () => {
    for (const name of ALL_ICONS) {
      const { container, unmount } = render(<BuiIcon name={name} size={16} />);
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('width')).toBe('16');
      expect(svg?.getAttribute('height')).toBe('16');
      expect(svg?.querySelectorAll('path, circle, rect, line, polyline').length).toBeGreaterThan(0);
      expect(container.textContent).toBe('');
      unmount();
    }
  });
});
