<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import { syncDocumentTheme, useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import ThemeDrawer from './components/ThemeDrawer.vue';
import TopCapsuleBar from './components/TopCapsuleBar.vue';

const props = defineProps<{
  currentUrl: string;
  isFullscreen: boolean;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}>();

const { settings, localWallpaperDataUrl } = useSettingsStore();
const drawerOpen = ref(false);

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));

const visible = computed(() => routeState.value.active && !props.isFullscreen);

watch(
  [
    () => props.currentUrl,
    () => props.systemPrefersDark,
    settings,
    localWallpaperDataUrl,
  ],
  () => {
    const active = syncDocumentTheme(
      document,
      props.currentUrl,
      settings.value,
      localWallpaperDataUrl.value,
      props.systemPrefersDark,
    );
    if (active) {
      props.updateShadowTokens(buildShadowTokenCss(settings.value, props.systemPrefersDark));
    } else {
      drawerOpen.value = false;
    }
  },
  { immediate: true, deep: true },
);

watch(
  () => props.isFullscreen,
  (fs) => {
    if (routeState.value.active && fs) {
      document.documentElement.dataset.buiFullscreen = 'true';
      drawerOpen.value = false;
    } else {
      document.documentElement.removeAttribute('data-bui-fullscreen');
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="visible">
    <TopCapsuleBar
      :active-page="routeState.pageId"
      :current-url="props.currentUrl"
      :settings="settings"
      :drawer-open="drawerOpen"
      @toggle-drawer="drawerOpen = !drawerOpen"
    />
    <ThemeDrawer :settings="settings" :open="drawerOpen" @close="drawerOpen = false" />
  </div>
</template>
