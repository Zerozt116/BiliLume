<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildSearchStyleCss,
  SEARCH_STYLE_ELEMENT_ID,
  tagSearchDomStructure,
  untagSearchDomStructure,
} from '../../src/adapters/search/search-adapter';
import BuiIcon from '../../src/components/BuiIcon.vue';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

const props = defineProps<{
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean, hoverPreviewEnabled: boolean) => void;
}>();

const { settings } = useSettingsStore();
const nativePeek = ref(false);

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));
const isSearchActive = computed(
  () => routeState.value.pageId === 'search' && routeState.value.active,
);

function ensureSearchStyleInjected() {
  let styleEl = document.getElementById(SEARCH_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = SEARCH_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildSearchStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function toggleNativePeek() {
  nativePeek.value = !nativePeek.value;
  if (nativePeek.value) {
    document.documentElement.dataset.buiSearchNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
  } else {
    document.documentElement.removeAttribute('data-bui-search-native');
    document.documentElement.removeAttribute('data-bui-native-peek');
    tagSearchDomStructure(document);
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
  [isSearchActive, nativePeek, () => settings.value.features.homeHoverPreview],
  ([active, peek, hoverEnabled]) => {
    if (active) {
      ensureSearchStyleInjected();
      if (!peek) {
        tagSearchDomStructure(document);
      }
    } else {
      nativePeek.value = false;
      untagSearchDomStructure(document);
    }
    props.onActiveChange(active, peek, hoverEnabled);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  untagSearchDomStructure(document);
});
</script>

<template>
  <button
    v-if="isSearchActive"
    type="button"
    class="bui-search-peek-btn"
    :title="nativePeek ? '切换回 BiliLume 4 列毛玻璃搜索视图' : '临时对照原版搜索页'"
    @click="toggleNativePeek"
  >
    <BuiIcon name="layout" :size="14" />
    <span>{{ nativePeek ? '返回毛玻璃视图' : '原版搜索页' }}</span>
  </button>
</template>
