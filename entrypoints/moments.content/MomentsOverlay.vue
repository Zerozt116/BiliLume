<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  buildMomentsStyleCss,
  clearMomentsItemTags,
  MOMENTS_STYLE_ELEMENT_ID,
  removeMomentsCommentsShadowStyles,
  toggleMomentsVideoOnlyFilter,
  untagMomentsDomStructure,
} from '../../src/adapters/moments/moments-adapter';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon from '../../src/components/BuiIcon.vue';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';

const props = defineProps<{
  currentUrl: string;
  systemPrefersDark: boolean;
  nativeTabLabel: string | null;
  hasVideoTab: boolean;
  isDetailRoute: boolean;
  updateShadowTokens: (css: string) => void;
  onActiveChange: (active: boolean, nativePeek: boolean) => void;
}>();

const { settings } = useSettingsStore();
const nativePeek = ref(false);
const videoOnly = ref(false);
const showBackToTop = ref(false);

function handleScroll() {
  showBackToTop.value = window.scrollY > 520;
}

function scrollToTop() {
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
}

onMounted(() => {
  handleScroll();
  window.addEventListener('scroll', handleScroll, { passive: true });
});

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));
const isMomentsActive = computed(
  () => routeState.value.pageId === 'moments' && routeState.value.active,
);

function ensureMomentsStyleInjected() {
  let styleEl = document.getElementById(MOMENTS_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = MOMENTS_STYLE_ELEMENT_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const css = buildMomentsStyleCss();
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
}

function toggleVideoOnly() {
  videoOnly.value = !videoOnly.value;
  toggleMomentsVideoOnlyFilter(document, videoOnly.value);
}

function toggleNativePeek() {
  nativePeek.value = !nativePeek.value;
  if (nativePeek.value) {
    document.documentElement.dataset.buiMomentsNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
    clearMomentsItemTags(document);
    removeMomentsCommentsShadowStyles(document);
    if (videoOnly.value) {
      videoOnly.value = false;
      toggleMomentsVideoOnlyFilter(document, false);
    }
  } else {
    document.documentElement.removeAttribute('data-bui-moments-native');
    document.documentElement.removeAttribute('data-bui-native-peek');
  }
}

watch(
  () => props.isDetailRoute,
  (isDetail) => {
    if (isDetail && videoOnly.value) {
      videoOnly.value = false;
      document.documentElement.removeAttribute('data-bui-moments-video-only');
    }
  },
  { immediate: true },
);

watch(
  [() => props.nativeTabLabel, () => props.hasVideoTab],
  ([label, hasTab], [, prevHasTab]) => {
    if (props.isDetailRoute || nativePeek.value) return;
    // Returning from Single-UP sub-feed (no video tab) -> All-UPs feed while videoOnly is active
    if (!prevHasTab && hasTab && videoOnly.value && label !== '视频投稿') {
      toggleMomentsVideoOnlyFilter(document, true);
      return;
    }
    if (!hasTab || !label) return;
    if (label === '视频投稿') {
      if (!videoOnly.value) {
        videoOnly.value = true;
        document.documentElement.dataset.buiMomentsVideoOnly = 'true';
      }
    } else if (videoOnly.value) {
      videoOnly.value = false;
      document.documentElement.removeAttribute('data-bui-moments-video-only');
    }
  },
);

watch(
  [() => props.systemPrefersDark, settings],
  () => {
    props.updateShadowTokens(buildShadowTokenCss(settings.value, props.systemPrefersDark));
  },
  { immediate: true, deep: true },
);

watch(
  [isMomentsActive, nativePeek],
  ([active, peek]) => {
    if (active) {
      ensureMomentsStyleInjected();
    } else {
      nativePeek.value = false;
      videoOnly.value = false;
      untagMomentsDomStructure(document);
    }
    props.onActiveChange(active, peek);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll);
  untagMomentsDomStructure(document);
});
</script>

<template>
  <div v-if="isMomentsActive" class="bui-moments-fab-group">
    <button
      v-if="!nativePeek && showBackToTop"
      type="button"
      class="bui-moments-icon-btn"
      title="回到顶部"
      aria-label="回到顶部"
      @click="scrollToTop"
    >
      <BuiIcon name="arrow-up" :size="16" />
    </button>
    <button
      v-if="!nativePeek && !props.isDetailRoute"
      type="button"
      class="bui-moments-pill-btn"
      :class="{ 'is-active': videoOnly }"
      :aria-pressed="videoOnly"
      :title="videoOnly ? '点击取消仅看视频筛选' : '仅看视频投稿动态'"
      @click="toggleVideoOnly"
    >
      <BuiIcon name="film" :size="14" />
      <span>仅看视频</span>
    </button>
    <button
      type="button"
      class="bui-moments-pill-btn"
      :aria-pressed="nativePeek"
      :title="nativePeek ? '切换回 BiliLume 居中沉浸动态流' : '临时对照原版动态页'"
      @click="toggleNativePeek"
    >
      <BuiIcon name="layout" :size="14" />
      <span>{{ nativePeek ? '返回沉浸流' : '原版动态' }}</span>
    </button>
  </div>
</template>
