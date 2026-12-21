<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildVideoStyleCss,
  clearVideoHeaderClearance,
  removeVideoCommentsShadowStyles,
  tagVideoDomStructure,
  untagVideoDomStructure,
  VIDEO_STYLE_ELEMENT_ID,
} from '../../src/adapters/video/video-adapter';
import BuiIcon from '../../src/components/BuiIcon.vue';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

const props = defineProps<{
  currentUrl: string;
  isFullscreen: boolean;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean, autoWidescreen: boolean) => void;
}>();

const { settings } = useSettingsStore();
const nativePeek = ref(false);

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));
const isVideoActive = computed(() => routeState.value.pageId === 'video' && routeState.value.active);

function ensureVideoStyleInjected() {
  let styleEl = document.getElementById(VIDEO_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = VIDEO_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildVideoStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function toggleNativePeek() {
  nativePeek.value = !nativePeek.value;
  if (nativePeek.value) {
    document.documentElement.dataset.buiVideoNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
    clearVideoHeaderClearance(document);
    removeVideoCommentsShadowStyles(document);
  } else {
    document.documentElement.removeAttribute('data-bui-video-native');
    document.documentElement.removeAttribute('data-bui-native-peek');
    tagVideoDomStructure(document);
  }
}

watch(
  [() => props.systemPrefersDark, settings],
  () => {
    props.updateShadowTokens(buildShadowTokenCss(settings.value, props.systemPrefersDark));
  },
  { immediate: true, deep: true },
);

watch(
  [isVideoActive, nativePeek, () => settings.value.features.videoAutoWidescreen],
  ([active, peek, autoWidescreen]) => {
    if (active) {
      ensureVideoStyleInjected();
      if (!peek) {
        tagVideoDomStructure(document);
      }
    } else {
      nativePeek.value = false;
      untagVideoDomStructure(document);
    }
    props.onActiveChange(active, peek, autoWidescreen);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  untagVideoDomStructure(document);
});
</script>

<template>
  <button
    v-if="isVideoActive && !isFullscreen"
    type="button"
    class="bui-video-peek-btn"
    :title="nativePeek ? '切换回 BiliLume 影院毛玻璃播放页' : '临时对照原版播放页'"
    @click="toggleNativePeek"
  >
    <BuiIcon name="layout" :size="14" />
    <span>{{ nativePeek ? '返回影院视图' : '原版播放页' }}</span>
  </button>
</template>
