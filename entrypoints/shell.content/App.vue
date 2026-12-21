<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import ThemeDrawer from './components/ThemeDrawer.vue';
import TopCapsuleBar from './components/TopCapsuleBar.vue';

const props = defineProps<{
  currentUrl: string;
  isFullscreen: boolean;
  isNativePeek: boolean;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}>();

const { settings } = useSettingsStore();
const drawerOpen = ref(false);

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));

const shellHidden = computed(() => props.isFullscreen || props.isNativePeek);

watch(
  [() => props.systemPrefersDark, settings, () => routeState.value.active],
  ([sysDark, curSettings, active]) => {
    if (active) {
      props.updateShadowTokens(buildShadowTokenCss(curSettings, sysDark));
    } else {
      drawerOpen.value = false;
    }
  },
  { immediate: true, deep: true },
);

watch(
  [() => props.isFullscreen, () => routeState.value.active, () => props.isNativePeek],
  ([fs, active, peek]) => {
    if (active && fs && !peek) {
      document.documentElement.dataset.buiFullscreen = 'true';
      drawerOpen.value = false;
    } else {
      document.documentElement.removeAttribute('data-bui-fullscreen');
      if (peek) drawerOpen.value = false;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="routeState.active" v-show="!shellHidden">
    <TopCapsuleBar
      :active-page="routeState.pageId"
      :current-url="props.currentUrl"
      :settings="settings"
      :drawer-open="drawerOpen"
      :hidden="shellHidden"
      @toggle-drawer="drawerOpen = !drawerOpen"
    />
    <ThemeDrawer :settings="settings" :open="drawerOpen" @close="drawerOpen = false" />
  </div>
</template>
