<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { isPageEnabled } from '../../src/adapters/registry';
import {
  buildSpaceStyleCss,
  removeSpaceInjectedDates,
  SPACE_STYLE_ELEMENT_ID,
  tagSpaceDomStructure,
  untagSpaceDomStructure,
} from '../../src/adapters/space/space-adapter';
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
const isSpaceActive = computed(() => routeState.value.pageId === 'space' && routeState.value.active);

function ensureSpaceStyleInjected() {
  let styleEl = document.getElementById(SPACE_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = SPACE_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildSpaceStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function toggleNativePeek() {
  nativePeek.value = !nativePeek.value;
  if (nativePeek.value) {
    document.documentElement.dataset.buiSpaceNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
    removeSpaceInjectedDates(document);
  } else {
    document.documentElement.removeAttribute('data-bui-space-native');
    document.documentElement.removeAttribute('data-bui-native-peek');
    tagSpaceDomStructure(document);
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
  [isSpaceActive, nativePeek, () => settings.value.features.homeHoverPreview],
  ([active, peek, hoverEnabled]) => {
    if (active) {
      ensureSpaceStyleInjected();
      if (!peek) {
        tagSpaceDomStructure(document);
      }
    } else {
      nativePeek.value = false;
      untagSpaceDomStructure(document);
    }
    props.onActiveChange(active, peek, hoverEnabled);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  untagSpaceDomStructure(document);
});
</script>

<template>
  <button
    v-if="isSpaceActive"
    type="button"
    class="bui-space-peek-btn"
    :title="nativePeek ? '切换回 BiliLume 紧凑毛玻璃个人空间' : '临时对照原版个人空间'"
    @click="toggleNativePeek"
  >
    <BuiIcon name="layout" :size="14" />
    <span>{{ nativePeek ? '返回紧凑空间' : '原版空间' }}</span>
  </button>
</template>
