<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  DISMISSED_BVIDS_STORAGE_KEY,
  filterHomeCards,
  pushDismissedBvid,
  removeDismissedBvid,
  type HomeFeedPayload,
  type HomeTabId,
  type HomeVideoCard,
} from '../../src/adapters/home/feed';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon, { type BuiIconName } from '../../src/components/BuiIcon.vue';
import { updateSettings, useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import type { BgProxyRequest, BgProxyResponse } from '../../src/utils/bg-proxy';
import { isEditableTarget } from '../../src/utils/dom';
import HomeFilterPanel from './components/HomeFilterPanel.vue';
import VideoCard from './components/VideoCard.vue';

const props = defineProps<{
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}>();

const { settings } = useSettingsStore();

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));
const isHomeActive = computed(() => routeState.value.pageId === 'home' && routeState.value.active);

const tabs: ReadonlyArray<{ id: HomeTabId; label: string; icon: BuiIconName }> = [
  { id: 'recommend', label: '为你推荐', icon: 'sparkles' },
  { id: 'following', label: '正在关注', icon: 'users' },
  { id: 'popular', label: '热门', icon: 'flame' },
  { id: 'bangumi', label: '番剧', icon: 'film' },
];

const activeTab = ref<HomeTabId>('recommend');
const rawCards = ref<HomeVideoCard[]>([]);
const loading = ref(false);
const loadingMore = ref(false);
const errorMessage = ref('');
const requiresLogin = ref(false);
const hasMore = ref(true);
const currentPage = ref(1);
const nextOffset = ref('');

const FLOATING_REFRESH_SCROLL_Y = 320;
const filterOpen = ref(false);
const nativePeek = ref(false);
const scrolledPastThreshold = ref(false);
const showFloatingRefresh = computed(() => !nativePeek.value && scrolledPastThreshold.value);
const dismissedBvids = ref<string[]>([]);
const watchLaterAdded = ref<Set<string>>(new Set());
const activePreviewBvid = ref('');

interface ToastState {
  message: string;
  undoBvid?: string;
  blockUpName?: string;
}
const toast = ref<ToastState | null>(null);
let toastTimer: number | null = null;

const sentinelRef = ref<HTMLElement | null>(null);
const floatingRefreshBtnRef = ref<HTMLButtonElement | null>(null);
let observer: IntersectionObserver | null = null;

const dismissedSet = computed(() => new Set(dismissedBvids.value));

const visibleCards = computed(() =>
  filterHomeCards(rawCards.value, settings.value.features.homeFilters, dismissedSet.value),
);

const activeFilterCount = computed(() => {
  const f = settings.value.features.homeFilters;
  return (
    (f.minViews > 0 ? 1 : 0) +
    (f.minDurationSec > 0 ? 1 : 0) +
    f.blockedKeywords.length +
    f.blockedUpNames.length
  );
});

function showToast(next: ToastState) {
  toast.value = next;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.value = null;
  }, 4500);
}

function readCsrfCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)bili_jct=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

async function sendProxy<T>(req: BgProxyRequest): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok) return { ok: true, data: res.data as T };
    return { ok: false, error: res?.error || '请求失败' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function loadDismissed() {
  try {
    const res = await browser.storage.local.get(DISMISSED_BVIDS_STORAGE_KEY);
    if (Array.isArray(res[DISMISSED_BVIDS_STORAGE_KEY])) {
      dismissedBvids.value = res[DISMISSED_BVIDS_STORAGE_KEY].filter(
        (id): id is string => typeof id === 'string',
      );
    }
  } catch {
    // ignore
  }
}

async function saveDismissed(list: string[]) {
  dismissedBvids.value = list;
  try {
    await browser.storage.local.set({ [DISMISSED_BVIDS_STORAGE_KEY]: list });
  } catch {
    // ignore
  }
}

let feedRequestSeq = 0;

async function fetchFeed(mode: 'reset' | 'append') {
  if (!isHomeActive.value) return;
  if (mode === 'reset') {
    loading.value = true;
    loadingMore.value = false;
    errorMessage.value = '';
    requiresLogin.value = false;
    currentPage.value = 1;
    nextOffset.value = '';
    hasMore.value = true;
  } else {
    if (loading.value || loadingMore.value || !hasMore.value) return;
    loadingMore.value = true;
  }

  const seq = ++feedRequestSeq;
  const pageToFetch = mode === 'reset' ? 1 : currentPage.value + 1;
  const res = await sendProxy<HomeFeedPayload>({
    type: 'bui:home-feed',
    tab: activeTab.value,
    page: pageToFetch,
    offset: mode === 'append' ? nextOffset.value : '',
  });
  if (seq !== feedRequestSeq) return;

  loading.value = false;
  loadingMore.value = false;

  if (!res.ok) {
    errorMessage.value = res.error;
    return;
  }

  const payload = res.data;
  requiresLogin.value = Boolean(payload.requiresLogin);
  hasMore.value = payload.hasMore;
  if (payload.nextOffset !== undefined) nextOffset.value = payload.nextOffset;
  currentPage.value = pageToFetch;

  if (mode === 'reset') {
    rawCards.value = payload.cards;
  } else {
    const seen = new Set(rawCards.value.map((c) => c.id));
    const fresh = payload.cards.filter((c) => !seen.has(c.id));
    rawCards.value = [...rawCards.value, ...fresh];
  }
}

function selectTab(tab: HomeTabId) {
  if (activeTab.value === tab && rawCards.value.length > 0) return;
  feedRequestSeq++;
  activeTab.value = tab;
  rawCards.value = [];
  void fetchFeed('reset');
}

function refreshCurrentTab() {
  if (loading.value) return;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  void fetchFeed('reset');
}

function clearHomeNativePeekAttr() {
  const ownedPeek = document.documentElement.hasAttribute('data-bui-home-native');
  document.documentElement.removeAttribute('data-bui-home-native');
  if (ownedPeek) {
    document.documentElement.removeAttribute('data-bui-native-peek');
  }
}

function setNativePeek(val: boolean) {
  nativePeek.value = val;
  if (val) {
    scrolledPastThreshold.value = false;
    activePreviewBvid.value = '';
    document.documentElement.dataset.buiHomeNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
  } else {
    clearHomeNativePeekAttr();
    void nextTick(handleScroll);
  }
}

async function handleToggleWatchLater(card: HomeVideoCard) {
  if (!card.bvid) return;
  const csrf = readCsrfCookie();
  if (!csrf) {
    showToast({ message: '请先登录 Bilibili 后再使用稍后再看' });
    return;
  }
  const currentlyAdded = watchLaterAdded.value.has(card.bvid);
  const res = await sendProxy<{ added: boolean }>({
    type: 'bui:watchlater-toggle',
    bvid: card.bvid,
    add: !currentlyAdded,
    csrf,
  });
  if (!res.ok) {
    showToast({ message: `操作失败：${res.error}` });
    return;
  }
  const next = new Set(watchLaterAdded.value);
  if (res.data.added) {
    next.add(card.bvid);
    showToast({ message: '已加入稍后再看' });
  } else {
    next.delete(card.bvid);
    showToast({ message: '已移出稍后再看' });
  }
  watchLaterAdded.value = next;
}

function handleDismiss(card: HomeVideoCard) {
  if (!card.bvid) return;
  const next = pushDismissedBvid(dismissedBvids.value, card.bvid);
  void saveDismissed(next);
  showToast({
    message: '已隐藏该视频',
    undoBvid: card.bvid,
    blockUpName: card.authorName || undefined,
  });
}

function undoDismiss() {
  if (!toast.value?.undoBvid) return;
  const next = removeDismissedBvid(dismissedBvids.value, toast.value.undoBvid);
  void saveDismissed(next);
  toast.value = null;
}

function blockUpFromToast() {
  const upName = toast.value?.blockUpName;
  if (!upName) return;
  void updateSettings((d) => {
    if (!d.features.homeFilters.blockedUpNames.includes(upName)) {
      d.features.homeFilters.blockedUpNames.push(upName);
    }
  });
  showToast({ message: `已屏蔽 UP 主：${upName}` });
}

function clearDismissed() {
  void saveDismissed([]);
  showToast({ message: '已清空本地隐藏记录' });
}

function handleScroll() {
  if (!isHomeActive.value || nativePeek.value) {
    scrolledPastThreshold.value = false;
    return;
  }
  scrolledPastThreshold.value = window.scrollY > FLOATING_REFRESH_SCROLL_Y;
}

function handleKeydown(e: KeyboardEvent) {
  if (!isHomeActive.value || nativePeek.value) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key.toLowerCase() !== 'r') return;
  const composedTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
  if (isEditableTarget(composedTarget ?? null)) return;
  e.preventDefault();
  refreshCurrentTab();
}

watch(
  [() => props.systemPrefersDark, settings],
  () => {
    props.updateShadowTokens(buildShadowTokenCss(settings.value, props.systemPrefersDark));
  },
  { immediate: true, deep: true },
);

watch(
  isHomeActive,
  (active) => {
    if (!active) {
      feedRequestSeq++;
      loading.value = false;
      loadingMore.value = false;
      activePreviewBvid.value = '';
      filterOpen.value = false;
      scrolledPastThreshold.value = false;
      setNativePeek(false);
      return;
    }
    if (rawCards.value.length === 0 && !loading.value) {
      void fetchFeed('reset');
    }
  },
  { immediate: true },
);

watch(showFloatingRefresh, (visible) => {
  if (!visible) {
    floatingRefreshBtnRef.value?.blur();
  }
});

watch(sentinelRef, (el) => {
  observer?.disconnect();
  if (!el) return;
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && isHomeActive.value && !nativePeek.value) {
        void fetchFeed('append');
      }
    },
    { rootMargin: '420px' },
  );
  observer.observe(el);
});

onMounted(() => {
  void loadDismissed();
  handleScroll();
  window.addEventListener('keydown', handleKeydown, true);
  window.addEventListener('scroll', handleScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, true);
  window.removeEventListener('scroll', handleScroll);
  observer?.disconnect();
  if (toastTimer) window.clearTimeout(toastTimer);
  clearHomeNativePeekAttr();
});
</script>

<template>
  <template v-if="isHomeActive">
    <!-- Floating return pill when peeking native Bilibili homepage -->
    <button
      v-if="nativePeek"
      type="button"
      class="bui-native-return-btn"
      @click="setNativePeek(false)"
    >
      <BuiIcon name="layout" :size="15" />
      <span>返回 BiliLume 首页</span>
    </button>

    <!-- BiliLume 4/5-Column Frosted Glass Homepage -->
    <main v-else class="bui-home-wrap" aria-label="BiliLume 首页">
      <div class="bui-home-subbar">
        <div class="bui-home-pillbar" role="tablist" aria-label="首页内容源">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="bui-tab-btn"
            :class="{ 'is-active': activeTab === tab.id }"
            :aria-selected="activeTab === tab.id"
            @click="selectTab(tab.id)"
          >
            <BuiIcon :name="tab.icon" :size="14" />
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="bui-home-pillbar">
          <button
            type="button"
            class="bui-tab-btn"
            :class="{ 'is-accent-soft': filterOpen || activeFilterCount > 0 }"
            @click="filterOpen = !filterOpen"
          >
            <BuiIcon name="filter" :size="14" />
            <span>过滤</span>
            <span v-if="activeFilterCount > 0" class="bui-count-pill">{{ activeFilterCount }}</span>
          </button>

          <button
            type="button"
            class="bui-tab-btn"
            title="临时查看原版 B 站首页"
            @click="setNativePeek(true)"
          >
            <BuiIcon name="layout" :size="14" />
            <span>原版视图</span>
          </button>

          <button
            type="button"
            class="bui-tab-btn"
            title="换一换（快捷键 R）"
            @click="refreshCurrentTab"
          >
            <BuiIcon name="refresh" :size="14" :class="{ 'bui-spin': loading }" />
            <span>换一换</span>
          </button>
        </div>
      </div>

      <HomeFilterPanel
        v-if="filterOpen"
        :filters="settings.features.homeFilters"
        :dismissed-count="dismissedBvids.length"
        @clear-dismissed="clearDismissed"
      />

      <!-- Initial Skeleton Loading -->
      <div v-if="loading && visibleCards.length === 0" class="bui-home-grid">
        <div v-for="n in 12" :key="n" class="bui-vcard">
          <div class="bui-skel-box" />
          <div class="bui-card-body">
            <div class="bui-skel-line" />
            <div class="bui-skel-line short" />
          </div>
        </div>
      </div>

      <!-- Login Required State -->
      <div v-else-if="requiresLogin" class="bui-state-box">
        <BuiIcon name="user" :size="28" />
        <div style="font-weight: 700; font-size: 15px">登录后查看正在关注的 UP 主更新</div>
        <a
          class="bui-small-btn"
          href="https://passport.bilibili.com/login"
          style="text-decoration: none; display: inline-flex; align-items: center"
        >
          前往登录 Bilibili
        </a>
      </div>

      <!-- Error State -->
      <div v-else-if="errorMessage && visibleCards.length === 0" class="bui-state-box">
        <div style="font-weight: 700; font-size: 15px">内容加载受阻</div>
        <div style="font-size: 12.5px; color: var(--bui-text-2)">{{ errorMessage }}</div>
        <button type="button" class="bui-small-btn" @click="fetchFeed('reset')">重新加载</button>
      </div>

      <!-- Video Grid -->
      <template v-else>
        <div class="bui-home-grid">
          <VideoCard
            v-for="card in visibleCards"
            :key="card.id"
            :card="card"
            :open-in-new-tab="settings.navigation.openVideoInNewTab"
            :in-watch-later="Boolean(card.bvid && watchLaterAdded.has(card.bvid))"
            :hover-preview-enabled="settings.features.homeHoverPreview"
            :is-preview-active="Boolean(card.bvid && activePreviewBvid === card.bvid)"
            @preview-start="activePreviewBvid = $event"
            @preview-stop="if (activePreviewBvid === $event) activePreviewBvid = '';"
            @toggle-watch-later="handleToggleWatchLater"
            @dismiss="handleDismiss"
          />
        </div>

        <div ref="sentinelRef" class="bui-loadmore-wrap">
          <button
            v-if="hasMore"
            type="button"
            class="bui-ghost-btn"
            :disabled="loadingMore"
            @click="fetchFeed('append')"
          >
            <BuiIcon name="refresh" :size="13" :class="{ 'bui-spin': loadingMore }" />
            <span>{{ loadingMore ? '正在加载更多...' : '加载更多' }}</span>
          </button>
          <span v-else style="font-size: 12px; color: var(--bui-text-3)">已展示当前全部内容</span>
        </div>
      </template>

      <!-- Floating Refresh Button (icon-only rounded square, appears after scrolling past first screen) -->
      <button
        ref="floatingRefreshBtnRef"
        type="button"
        class="bui-floating-refresh-btn"
        :class="{ 'is-visible': showFloatingRefresh }"
        :tabindex="showFloatingRefresh ? 0 : -1"
        :aria-hidden="!showFloatingRefresh"
        :disabled="loading"
        aria-label="刷新推荐内容"
        title="刷新推荐内容并回到顶部（快捷键 R）"
        @click="refreshCurrentTab"
      >
        <span class="bui-floating-refresh-icon">
          <BuiIcon name="refresh" :size="18" :class="{ 'bui-spin': loading }" />
        </span>
      </button>

      <!-- Dismissal / WatchLater Toast -->
      <div v-if="toast" class="bui-toast" role="status">
        <span>{{ toast.message }}</span>
        <button v-if="toast.undoBvid" type="button" class="bui-toast-act" @click="undoDismiss">
          撤销
        </button>
        <button
          v-if="toast.blockUpName"
          type="button"
          class="bui-toast-act"
          @click="blockUpFromToast"
        >
          屏蔽 UP：{{ toast.blockUpName }}
        </button>
      </div>
    </main>
  </template>
</template>
