import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import BuiIcon, { type BuiIconName } from '../src/components/BuiIcon.vue';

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

describe('BuiIcon', () => {
  it('renders crisp vector SVG geometry for every registered icon with zero emoji text', () => {
    for (const name of ALL_ICONS) {
      const wrapper = mount(BuiIcon, { props: { name, size: 16 } });
      const svg = wrapper.find('svg');
      expect(svg.exists()).toBe(true);
      expect(svg.attributes('width')).toBe('16');
      expect(svg.attributes('height')).toBe('16');
      expect(svg.findAll('path, circle, rect, line, polyline').length).toBeGreaterThan(0);
      expect(wrapper.text()).toBe('');
    }
  });
});
