import { defineConfig } from 'wxt';
import {
  BRAND_DESCRIPTION,
  BRAND_DISPLAY_NAME,
  BRAND_MANIFEST_NAME,
  BRAND_NAME_EN,
} from './src/brand';

export default defineConfig({
  outDir: 'dist',
  modules: ['@wxt-dev/module-vue'],
  zip: {
    excludeSources: ['docs/**'],
  },
  manifest: {
    name: BRAND_MANIFEST_NAME,
    short_name: BRAND_NAME_EN,
    description: BRAND_DESCRIPTION,
    action: {
      default_title: BRAND_DISPLAY_NAME,
      default_icon: {
        '16': 'icon/16.png',
        '32': 'icon/32.png',
        '48': 'icon/48.png',
        '96': 'icon/96.png',
        '128': 'icon/128.png',
      },
    },
    permissions: ['storage', 'unlimitedStorage'],
    host_permissions: ['*://*.bilibili.com/*'],
    browser_specific_settings: {
      gecko: {
        id: 'bililume@zerozt116.github.io',
        strict_min_version: '115.0',
      },
    },
  },
});
