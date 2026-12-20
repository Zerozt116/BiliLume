import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'dist',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: 'BiliGlass - Bilibili 极简毛玻璃 UI',
    description: '浮光毛玻璃 + 三段式常驻搜索顶部胶囊 + 自定义主题色 Bilibili 界面美化扩展',
    permissions: ['storage', 'unlimitedStorage'],
    host_permissions: ['*://*.bilibili.com/*'],
  },
});
