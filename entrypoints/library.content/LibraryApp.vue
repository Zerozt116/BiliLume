<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  filterLibraryCardsByKeyword,
  groupHistoryCardsByTime,
  readBiliCsrf,
  readBiliMid,
  resolveInitialLibraryTab,
  type FavoriteFolder,
  type HistoryCursor,
  type LibraryCard,
  type LibraryFavFoldersPayload,
  type LibraryFavItemsPayload,
  type LibraryHistoryPayload,
  type LibraryTabId,
  type LibraryWatchLaterPayload,
} from '../../src/adapters/library/library';
import { isPageEnabled } from '../../src/adapters/registry';
import BuiIcon, { type BuiIconName } from '../../src/components/BuiIcon.vue';
import { useSettingsStore } from '../../src/stores/settings';
import { buildShadowTokenCss } from '../../src/theme/tokens';
import type { BgProxyRequest, BgProxyResponse } from '../../src/utils/bg-proxy';
import LibraryVideoCard from './components/LibraryVideoCard.vue';

const props = defineProps<{
  currentUrl: string;
  systemPrefersDark: boolean;
  updateShadowTokens: (css: string) => void;
}>();

const { settings } = useSettingsStore();

const routeState = computed(() => isPageEnabled(props.currentUrl, settings.value));
const isLibraryActive = computed(
  () => routeState.value.pageId === 'library' && routeState.value.active,
);

const tabs: ReadonlyArray<{ id: LibraryTabId; label: string; icon: BuiIconName }> = [
  { id: 'history', label: '观看历史', icon: 'clock' },
  { id: 'favorites', label: '我的收藏夹', icon: 'library' },
  { id: 'watchlater', label: '稍后再看', icon: 'play' },
];

const activeTab = ref<LibraryTabId>(resolveInitialLibraryTab(props.currentUrl));
const keyword = ref('');
const nativePeek = ref(false);

const cards = ref<LibraryCard[]>([]);
const folders = ref<FavoriteFolder[]>([]);
const activeFolderId = ref<number>(0);

const loading = ref(false);
const loadingMore = ref(false);
const hasMore = ref(false);
const requiresLogin = ref(false);
const errorMessage = ref('');
const historyCursor = ref<HistoryCursor | undefined>(undefined);
const currentPage = ref(1);
const activePreviewBvid = ref('');

const toastMsg = ref('');
let toastTimer: number | null = null;
let searchDebounce: number | null = null;

const sentinelRef = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const visibleCards = computed(() => {
  if (activeTab.value === 'watchlater') {
    return filterLibraryCardsByKeyword(cards.value, keyword.value);
  }
  return cards.value;
});

const historyGroups = computed(() => {
  if (activeTab.value !== 'history' || keyword.value.trim().length > 0) {
    return [];
  }
  return groupHistoryCardsByTime(visibleCards.value);
});

const playAllHref = computed(() => {
  if (activeTab.value === 'favorites' && activeFolderId.value > 0) {
    return `https://www.bilibili.com/list/ml${activeFolderId.value}`;
  }
  if (activeTab.value === 'watchlater') {
    return 'https://www.bilibili.com/list/watchlater';
  }
  return '';
});

const removeActionTitle = computed(() => {
  if (activeTab.value === 'history') return '删除此条观看历史';
  if (activeTab.value === 'favorites') return '移出当前收藏夹';
  return '移出稍后再看';
});

function showToast(msg: string) {
  toastMsg.value = msg;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg.value = '';
  }, 3200);
}

async function sendProxy<T>(
  req: BgProxyRequest,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok) return { ok: true, data: res.data as T };
    return { ok: false, error: res?.error || '请求失败' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

let libRequestSeq = 0;

async function loadHistory(mode: 'reset' | 'append') {
  if (mode === 'reset') {
    loading.value = true;
    loadingMore.value = false;
    errorMessage.value = '';
    requiresLogin.value = false;
    historyCursor.value = undefined;
    currentPage.value = 1;
    hasMore.value = true;
  } else {
    if (loading.value || loadingMore.value || !hasMore.value) return;
    loadingMore.value = true;
  }

  const seq = ++libRequestSeq;
  const kw = keyword.value.trim();
  const pageToFetch = mode === 'reset' ? 1 : currentPage.value + 1;
  const res = await sendProxy<LibraryHistoryPayload>({
    type: 'bui:library-history',
    cursor: mode === 'reset' ? undefined : historyCursor.value,
    keyword: kw || undefined,
    page: kw ? pageToFetch : undefined,
  });
  if (seq !== libRequestSeq) return;

  loading.value = false;
  loadingMore.value = false;

  if (!res.ok) {
    errorMessage.value = res.error;
    return;
  }
  if (res.data.requiresLogin) {
    requiresLogin.value = true;
    cards.value = [];
    hasMore.value = false;
    return;
  }

  currentPage.value = pageToFetch;
  historyCursor.value = res.data.nextCursor;
  hasMore.value = res.data.hasMore;

  if (mode === 'reset') {
    cards.value = res.data.cards;
  } else {
    const seen = new Set(cards.value.map((c) => c.id));
    cards.value = [...cards.value, ...res.data.cards.filter((c) => !seen.has(c.id))];
  }
}

async function loadFavoriteItems(mode: 'reset' | 'append') {
  if (!activeFolderId.value) return;
  if (mode === 'reset') {
    loading.value = true;
    loadingMore.value = false;
    errorMessage.value = '';
    requiresLogin.value = false;
    currentPage.value = 1;
    hasMore.value = true;
  } else {
    if (loading.value || loadingMore.value || !hasMore.value) return;
    loadingMore.value = true;
  }

  const seq = ++libRequestSeq;
  const pageToFetch = mode === 'reset' ? 1 : currentPage.value + 1;
  const res = await sendProxy<LibraryFavItemsPayload>({
    type: 'bui:library-fav-items',
    mediaId: activeFolderId.value,
    page: pageToFetch,
    keyword: keyword.value.trim() || undefined,
  });
  if (seq !== libRequestSeq) return;

  loading.value = false;
  loadingMore.value = false;

  if (!res.ok) {
    errorMessage.value = res.error;
    return;
  }
  if (res.data.requiresLogin) {
    requiresLogin.value = true;
    cards.value = [];
    hasMore.value = false;
    return;
  }

  currentPage.value = pageToFetch;
  hasMore.value = res.data.hasMore;

  if (mode === 'reset') {
    cards.value = res.data.cards;
  } else {
    const seen = new Set(cards.value.map((c) => c.id));
    cards.value = [...cards.value, ...res.data.cards.filter((c) => !seen.has(c.id))];
  }
}

async function loadFavoritesInit() {
  loading.value = true;
  loadingMore.value = false;
  errorMessage.value = '';
  requiresLogin.value = false;

  const seq = ++libRequestSeq;
  const folderRes = await sendProxy<LibraryFavFoldersPayload>({
    type: 'bui:library-fav-folders',
    authUid: readBiliMid(),
  });
  if (seq !== libRequestSeq) return;
  if (!folderRes.ok) {
    loading.value = false;
    errorMessage.value = folderRes.error;
    return;
  }
  if (folderRes.data.requiresLogin) {
    loading.value = false;
    requiresLogin.value = true;
    folders.value = [];
    cards.value = [];
    return;
  }

  folders.value = folderRes.data.folders;
  if (!folders.value.some((f) => f.id === activeFolderId.value)) {
    activeFolderId.value = folders.value[0]?.id ?? 0;
  }

  if (activeFolderId.value > 0) {
    await loadFavoriteItems('reset');
  } else {
    loading.value = false;
    cards.value = [];
    hasMore.value = false;
  }
}

async function loadWatchLater() {
  loading.value = true;
  loadingMore.value = false;
  errorMessage.value = '';
  requiresLogin.value = false;
  hasMore.value = false;

  const seq = ++libRequestSeq;
  const res = await sendProxy<LibraryWatchLaterPayload>({
    type: 'bui:library-watchlater',
  });
  if (seq !== libRequestSeq) return;
  loading.value = false;

  if (!res.ok) {
    errorMessage.value = res.error;
    return;
  }
  if (res.data.requiresLogin) {
    requiresLogin.value = true;
    cards.value = [];
    return;
  }
  cards.value = res.data.cards;
}

function clearSearchDebounce() {
  if (searchDebounce !== null) {
    window.clearTimeout(searchDebounce);
    searchDebounce = null;
  }
}

function clearLibraryNativePeekAttr() {
  const ownedPeek = document.documentElement.hasAttribute('data-bui-library-native');
  document.documentElement.removeAttribute('data-bui-library-native');
  if (ownedPeek) {
    document.documentElement.removeAttribute('data-bui-native-peek');
  }
}

async function refreshActiveTab() {
  clearSearchDebounce();
  if (!isLibraryActive.value) return;
  activePreviewBvid.value = '';
  if (activeTab.value === 'history') {
    await loadHistory('reset');
  } else if (activeTab.value === 'favorites') {
    if (folders.value.length === 0) {
      await loadFavoritesInit();
    } else {
      await loadFavoriteItems('reset');
    }
  } else {
    await loadWatchLater();
  }
}

function loadMoreActiveTab() {
  if (!isLibraryActive.value || nativePeek.value || !hasMore.value || loadingMore.value) return;
  if (activeTab.value === 'history') {
    void loadHistory('append');
  } else if (activeTab.value === 'favorites') {
    void loadFavoriteItems('append');
  }
}

const LIBRARY_HOST_HIDE_STYLE_ID = 'bui-library-host-hide';
const LIBRARY_HOST_HIDE_CSS = `
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #app,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) #i_cecream,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .bili-history,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .history-wrap,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .watch-later-list,
html[data-bui-active="true"][data-bui-page="library"]:not([data-bui-library-native="true"]) .palette-button-wrap {
  display: none !important;
}
`.trim();

function ensureLibraryHostHideStyle(active: boolean) {
  const existing = document.getElementById(LIBRARY_HOST_HIDE_STYLE_ID);
  if (!active) {
    existing?.remove();
    return;
  }
  if (!existing) {
    const style = document.createElement('style');
    style.id = LIBRARY_HOST_HIDE_STYLE_ID;
    style.textContent = LIBRARY_HOST_HIDE_CSS;
    (document.head || document.documentElement).appendChild(style);
  }
}

function selectTab(tab: LibraryTabId) {
  if (activeTab.value === tab) return;
  clearSearchDebounce();
  libRequestSeq++;
  activeTab.value = tab;
  keyword.value = '';
  cards.value = [];
  const nextPath =
    tab === 'history'
      ? '/history'
      : tab === 'favorites'
        ? '/history?tab=favorites'
        : '/watchlater/#/list';
  try {
    window.history.replaceState(null, '', nextPath);
  } catch {
    // ignore
  }
  void refreshActiveTab();
}

function selectFolder(folderId: number) {
  if (activeFolderId.value === folderId) return;
  clearSearchDebounce();
  libRequestSeq++;
  activeFolderId.value = folderId;
  cards.value = [];
  void loadFavoriteItems('reset');
}

function onKeywordInput() {
  if (activeTab.value === 'watchlater') return;
  if (searchDebounce) window.clearTimeout(searchDebounce);
  searchDebounce = window.setTimeout(() => {
    void refreshActiveTab();
  }, 360);
}

function clearKeyword() {
  clearSearchDebounce();
  keyword.value = '';
  if (activeTab.value !== 'watchlater') {
    void refreshActiveTab();
  }
}

async function handleRemoveCard(card: LibraryCard) {
  const csrf = readBiliCsrf();
  if (!csrf) {
    showToast('请先登录 Bilibili 账号后再操作');
    return;
  }

  let res: { ok: true; data: unknown } | { ok: false; error: string };
  if (activeTab.value === 'history') {
    res = await sendProxy<{ deleted: boolean }>({
      type: 'bui:library-history-delete',
      kid: `${card.business}_${card.oid}`,
      csrf,
    });
  } else if (activeTab.value === 'favorites') {
    res = await sendProxy<{ deleted: boolean }>({
      type: 'bui:library-fav-remove',
      mediaId: activeFolderId.value,
      resourceId: card.oid,
      resourceType: card.resourceType,
      csrf,
    });
  } else {
    res = await sendProxy<{ added: boolean }>({
      type: 'bui:watchlater-toggle',
      bvid: card.bvid,
      add: false,
      csrf,
    });
  }

  if (!res.ok) {
    showToast(`移除失败：${res.error}`);
    return;
  }

  cards.value = cards.value.filter((c) => c.id !== card.id);
  if (activeTab.value === 'favorites') {
    folders.value = folders.value.map((f) =>
      f.id === activeFolderId.value ? { ...f, mediaCount: Math.max(0, f.mediaCount - 1) } : f,
    );
  }
  showToast('已从列表移除');
}

function toggleNativePeek() {
  nativePeek.value = !nativePeek.value;
  if (nativePeek.value) {
    activePreviewBvid.value = '';
    document.documentElement.dataset.buiLibraryNative = 'true';
    document.documentElement.dataset.buiNativePeek = 'true';
  } else {
    clearLibraryNativePeekAttr();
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
  () => props.currentUrl,
  (url) => {
    if (!isLibraryActive.value) return;
    const nextTab = resolveInitialLibraryTab(url);
    if (nextTab !== activeTab.value) {
      activeTab.value = nextTab;
      keyword.value = '';
      void refreshActiveTab();
    }
  },
);

watch(
  isLibraryActive,
  (active) => {
    ensureLibraryHostHideStyle(active);
    if (!active) {
      libRequestSeq++;
      loading.value = false;
      loadingMore.value = false;
      clearSearchDebounce();
      nativePeek.value = false;
      activePreviewBvid.value = '';
      clearLibraryNativePeekAttr();
    } else {
      activeTab.value = resolveInitialLibraryTab(props.currentUrl);
      if (cards.value.length === 0 && !loading.value) {
        void refreshActiveTab();
      }
    }
  },
  { immediate: true },
);

onMounted(() => {
  observer = new IntersectionObserver(
    (entries) => {
      const hit = entries.some((e) => e.isIntersecting);
      if (!hit || !isLibraryActive.value || nativePeek.value || !hasMore.value) return;
      if (activeTab.value === 'history') {
        void loadHistory('append');
      } else if (activeTab.value === 'favorites') {
        void loadFavoriteItems('append');
      }
    },
    { rootMargin: '360px 0px' },
  );
  if (sentinelRef.value) {
    observer.observe(sentinelRef.value);
  }
});

watch(sentinelRef, (el, prev) => {
  if (prev) observer?.unobserve(prev);
  if (el) observer?.observe(el);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  if (toastTimer) window.clearTimeout(toastTimer);
  clearSearchDebounce();
  ensureLibraryHostHideStyle(false);
  clearLibraryNativePeekAttr();
});
</script>

<template>
  <div v-if="isLibraryActive">
    <!-- Native Peek Banner -->
    <div v-if="nativePeek" class="bui-native-banner">
      <span>已临时切换回 B 站原生历史 / 稍后再看页面</span>
      <button type="button" class="bui-lib-btn is-primary" @click="toggleNativePeek">
        返回 BiliLume 媒体库
      </button>
    </div>

    <main v-else class="bui-lib-wrap" aria-label="BiliLume 聚合媒体库">
      <!-- Top Collection Switcher & Tools -->
      <div class="bui-lib-subbar">
        <div class="bui-lib-pillbar" role="tablist" aria-label="媒体库集合切换">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="bui-lib-tab"
            :class="{ 'is-active': activeTab === tab.id }"
            :aria-selected="activeTab === tab.id"
            @click="selectTab(tab.id)"
          >
            <BuiIcon :name="tab.icon" :size="14" />
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="bui-lib-actions">
          <div class="bui-lib-search-box">
            <BuiIcon name="search" :size="14" />
            <input
              v-model="keyword"
              type="text"
              class="bui-lib-search-input"
              :placeholder="
                activeTab === 'history'
                  ? '搜索观看历史...'
                  : activeTab === 'favorites'
                    ? '搜索当前收藏夹...'
                    : '筛选稍后再看...'
              "
              @input="onKeywordInput"
              @keydown.enter.prevent="refreshActiveTab"
            />
            <button
              v-if="keyword"
              type="button"
              class="bui-lib-clear-btn"
              title="清空关键词"
              @click="clearKeyword"
            >
              <BuiIcon name="close" :size="13" />
            </button>
          </div>

          <a
            v-if="playAllHref && visibleCards.length > 0"
            class="bui-lib-btn is-primary"
            :href="playAllHref"
            :target="settings.navigation.openVideoInNewTab ? '_blank' : '_self'"
            rel="noopener noreferrer"
          >
            <BuiIcon name="play" :size="13" />
            <span>播放全部</span>
          </a>

          <button
            type="button"
            class="bui-lib-btn"
            :disabled="loading"
            @click="refreshActiveTab"
          >
            <BuiIcon name="refresh" :size="14" :class="{ 'is-spinning': loading }" />
            <span>刷新</span>
          </button>

          <button
            type="button"
            class="bui-lib-btn"
            title="临时切换回 B 站原生页面"
            @click="toggleNativePeek"
          >
            <BuiIcon name="layout" :size="14" />
            <span>原版视图</span>
          </button>
        </div>
      </div>

      <!-- Favorite Folders Horizontal Strip -->
      <div v-if="activeTab === 'favorites' && folders.length > 0" class="bui-fav-folders">
        <button
          v-for="folder in folders"
          :key="folder.id"
          type="button"
          class="bui-folder-pill"
          :class="{ 'is-active': folder.id === activeFolderId }"
          @click="selectFolder(folder.id)"
        >
          <span>{{ folder.title }}</span>
          <span class="bui-folder-count">{{ folder.mediaCount }}</span>
        </button>
      </div>

      <!-- Unauthenticated State -->
      <section v-if="requiresLogin" class="bui-empty-card">
        <div class="bui-empty-title">请先登录 Bilibili 账号</div>
        <div class="bui-empty-sub">登录后即可统一浏览你的观看历史、个人收藏夹与稍后再看。</div>
        <a class="bui-lib-btn is-primary" href="https://passport.bilibili.com/login">前往登录</a>
      </section>

      <!-- Error State -->
      <section v-else-if="errorMessage && visibleCards.length === 0" class="bui-empty-card">
        <div class="bui-empty-title">列表加载失败</div>
        <div class="bui-empty-sub">{{ errorMessage }}</div>
        <button type="button" class="bui-lib-btn is-primary" @click="refreshActiveTab">重试</button>
      </section>

      <!-- Initial Loading Skeleton -->
      <section v-else-if="loading && visibleCards.length === 0" class="bui-lib-grid">
        <div v-for="n in 12" :key="n" class="bui-skeleton-card">
          <div class="bui-skel-thumb" />
          <div class="bui-skel-line" />
          <div class="bui-skel-line short" />
        </div>
      </section>

      <!-- Empty State -->
      <section v-else-if="visibleCards.length === 0" class="bui-empty-card">
        <div class="bui-empty-title">
          {{ keyword ? '未找到匹配的视频' : '当前列表为空' }}
        </div>
        <div class="bui-empty-sub">
          {{ keyword ? '换个关键词试试，或清空筛选条件。' : '去首页发现感兴趣的内容吧。' }}
        </div>
        <button v-if="keyword" type="button" class="bui-lib-btn" @click="clearKeyword">
          清空关键词
        </button>
      </section>

      <!-- History Chronological Time-Grouped View -->
      <template v-else-if="activeTab === 'history' && historyGroups.length > 0">
        <section v-for="group in historyGroups" :key="group.key" class="bui-time-group">
          <div class="bui-time-group-head">
            <span class="bui-time-dot" aria-hidden="true" />
            <span>{{ group.label }}</span>
            <span class="bui-time-count">{{ group.cards.length }}</span>
          </div>
          <div class="bui-lib-grid">
            <LibraryVideoCard
              v-for="card in group.cards"
              :key="card.id"
              :card="card"
              :open-in-new-tab="settings.navigation.openVideoInNewTab"
              :hover-preview-enabled="settings.features.homeHoverPreview"
              :is-preview-active="Boolean(card.bvid && activePreviewBvid === card.bvid)"
              :remove-title="removeActionTitle"
              @remove="handleRemoveCard"
              @preview-start="activePreviewBvid = $event"
              @preview-stop="if (activePreviewBvid === $event) activePreviewBvid = '';"
            />
          </div>
        </section>
      </template>

      <!-- Flat 4/5-Column Frosted Grid (Favorites / Watch Later / History Search) -->
      <section v-else class="bui-lib-grid">
        <LibraryVideoCard
          v-for="card in visibleCards"
          :key="card.id"
          :card="card"
          :open-in-new-tab="settings.navigation.openVideoInNewTab"
          :hover-preview-enabled="settings.features.homeHoverPreview"
          :is-preview-active="Boolean(card.bvid && activePreviewBvid === card.bvid)"
          :remove-title="removeActionTitle"
          @remove="handleRemoveCard"
          @preview-start="activePreviewBvid = $event"
          @preview-stop="if (activePreviewBvid === $event) activePreviewBvid = '';"
        />
      </section>

      <!-- Infinite Scroll Sentinel + Wide-Screen Load More Fallback -->
      <div v-if="visibleCards.length > 0" ref="sentinelRef" class="bui-sentinel">
        <span v-if="loadingMore">正在加载更多...</span>
        <button
          v-else-if="hasMore"
          type="button"
          class="bui-lib-btn"
          @click="loadMoreActiveTab"
        >
          <BuiIcon name="refresh" :size="13" />
          <span>加载更多</span>
        </button>
        <span v-else>已经到底啦</span>
      </div>
    </main>

    <!-- Toast -->
    <div v-if="toastMsg" class="bui-toast" role="status">
      {{ toastMsg }}
    </div>
  </div>
</template>
