<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { readBiliCsrf, readBiliMid } from '../../../src/adapters/library/library';
import type { PageId } from '../../../src/adapters/registry';
import { extractSearchKeywordFromUrl } from '../../../src/adapters/search/search-adapter';
import BuiIcon from '../../../src/components/BuiIcon.vue';
import BuiLogo from '../../../src/components/BuiLogo.vue';
import { SEARCH_HISTORY_STORAGE_KEY } from '../../../src/stores/settings';
import type { BiliUiSettings } from '../../../src/stores/settings-schema';
import type {
  BgProxyRequest,
  BgProxyResponse,
  NavProfileData,
  UnreadCountData,
  WatchLaterPreviewData,
} from '../../../src/utils/bg-proxy';
import { isEditableTarget } from '../../../src/utils/dom';

const props = defineProps<{
  activePage: PageId | null;
  currentUrl?: string;
  settings: BiliUiSettings;
  drawerOpen: boolean;
  hidden?: boolean;
}>();

const emit = defineEmits<{
  toggleDrawer: [];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);
const searchQuery = ref('');
const searchFocused = ref(false);
const suggestions = ref<string[]>([]);
const hotwords = ref<string[]>([]);
const searchHistory = ref<string[]>([]);
const barHiddenByScroll = ref(false);

const activeHover = ref<'watchlater' | 'messages' | 'profile' | null>(null);
let hoverCloseTimer: number | null = null;
let suggestTimer: number | null = null;
let blurTimer: number | null = null;
let suggestSeq = 0;
let watchLaterFetching = false;
let hotwordsLoaded = false;

const unread = ref<UnreadCountData>({ reply: 0, at: 0, like: 0, sysMsg: 0, total: 0 });
const watchLater = ref<WatchLaterPreviewData>({ total: 0, items: [] });
const profile = ref<NavProfileData>({
  isLogin: false,
  mid: 0,
  uname: '',
  face: '',
  level: 0,
  money: 0,
});

const linkTarget = computed(() => (props.settings.navigation.openVideoInNewTab ? '_blank' : '_self'));

async function proxyCall<T>(req: BgProxyRequest): Promise<T | null> {
  try {
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok) return res.data as T;
  } catch {
    // Ignore transient extension messaging errors
  }
  return null;
}

async function loadSearchHistory() {
  try {
    const res = await browser.storage.local.get(SEARCH_HISTORY_STORAGE_KEY);
    if (Array.isArray(res[SEARCH_HISTORY_STORAGE_KEY])) {
      searchHistory.value = res[SEARCH_HISTORY_STORAGE_KEY].filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      ).slice(0, 10);
    }
  } catch {
    // ignore
  }
}

async function recordSearchTerm(term: string) {
  const clean = term.trim();
  if (!clean) return;
  const next = [clean, ...searchHistory.value.filter((t) => t !== clean)].slice(0, 10);
  searchHistory.value = next;
  try {
    await browser.storage.local.set({ [SEARCH_HISTORY_STORAGE_KEY]: next });
  } catch {
    // ignore
  }
}

async function clearSearchHistory() {
  searchHistory.value = [];
  try {
    await browser.storage.local.remove(SEARCH_HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function submitSearch(termOverride?: string) {
  const query = (termOverride ?? searchQuery.value).trim();
  if (!query) return;
  suggestSeq++;
  void recordSearchTerm(query);
  searchFocused.value = false;
  const url = `https://search.bilibili.com/all?keyword=${encodeURIComponent(query)}`;
  if (props.activePage === 'search' || !props.settings.navigation.openVideoInNewTab) {
    window.location.href = url;
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function onSearchFocus() {
  if (blurTimer) {
    window.clearTimeout(blurTimer);
    blurTimer = null;
  }
  searchFocused.value = true;
  if (props.settings.navigation.showSearchHotwords && !hotwordsLoaded) {
    hotwordsLoaded = true;
    void proxyCall<string[]>({ type: 'bui:search-hotwords' }).then((data) => {
      if (data) hotwords.value = data;
      else hotwordsLoaded = false;
    });
  }
}

function onSearchInput() {
  if (suggestTimer) window.clearTimeout(suggestTimer);
  const seq = ++suggestSeq;
  const term = searchQuery.value.trim();
  if (!term) {
    suggestions.value = [];
    return;
  }
  suggestTimer = window.setTimeout(async () => {
    const data = await proxyCall<string[]>({ type: 'bui:search-suggest', term });
    if (seq !== suggestSeq || searchQuery.value.trim() !== term) return;
    if (data) suggestions.value = data;
  }, 180);
}

function openHover(panel: 'watchlater' | 'messages' | 'profile') {
  if (hoverCloseTimer) {
    window.clearTimeout(hoverCloseTimer);
    hoverCloseTimer = null;
  }
  const enteringWatchLater = panel === 'watchlater' && activeHover.value !== 'watchlater';
  activeHover.value = panel;
  if (enteringWatchLater && !watchLaterFetching) {
    watchLaterFetching = true;
    void proxyCall<WatchLaterPreviewData>({
      type: 'bui:watchlater-preview',
      authUid: readBiliMid(),
    })
      .then((data) => {
        if (data) watchLater.value = data;
      })
      .finally(() => {
        watchLaterFetching = false;
      });
  }
}

function scheduleCloseHover() {
  if (hoverCloseTimer) window.clearTimeout(hoverCloseTimer);
  hoverCloseTimer = window.setTimeout(() => {
    activeHover.value = null;
  }, 160);
}

function onHoverFocusOut(e: FocusEvent) {
  const el = e.currentTarget as HTMLElement | null;
  if (el) {
    if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
    try {
      if (el.matches(':hover')) return;
    } catch {
      // ignore if :hover selector is unsupported in synthetic test DOM
    }
  }
  scheduleCloseHover();
}

async function removeWatchLaterItem(bvid: string) {
  const csrf = readBiliCsrf();
  if (!bvid || !csrf) return;
  const res = await proxyCall<{ added: boolean }>({
    type: 'bui:watchlater-toggle',
    bvid,
    add: false,
    csrf,
  });
  if (res) {
    watchLater.value = {
      total: Math.max(0, watchLater.value.total - 1),
      items: watchLater.value.items.filter((item) => item.bvid !== bvid),
    };
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function onSearchBlur() {
  if (blurTimer) window.clearTimeout(blurTimer);
  blurTimer = window.setTimeout(() => {
    blurTimer = null;
    searchFocused.value = false;
  }, 150);
}

function handleGlobalKeydown(e: KeyboardEvent) {
  if (props.hidden || props.drawerOpen) return;
  if (e.key === 'Escape' && (searchFocused.value || activeHover.value !== null)) {
    activeHover.value = null;
    if (searchFocused.value) {
      searchFocused.value = false;
      searchInputRef.value?.blur();
    }
    return;
  }

  const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
  const isSlash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey;
  if (!isCmdK && !isSlash) return;

  const composedTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
  if (composedTarget !== searchInputRef.value && isEditableTarget(composedTarget ?? null)) return;

  e.preventDefault();
  searchInputRef.value?.focus();
  searchInputRef.value?.select();
  searchFocused.value = true;
}

let lastScrollY = 0;
function handleScroll() {
  if (props.hidden) return;
  if (!props.settings.navigation.autoHideOnScroll || searchFocused.value || props.drawerOpen) {
    barHiddenByScroll.value = false;
    return;
  }
  const y = window.scrollY;
  if (y > 120 && y > lastScrollY + 8) {
    barHiddenByScroll.value = true;
  } else if (y < lastScrollY - 8 || y <= 80) {
    barHiddenByScroll.value = false;
  }
  lastScrollY = y;
}

watch(
  [() => props.hidden, () => props.drawerOpen],
  ([isHidden, isDrawerOpen]) => {
    if (isHidden || isDrawerOpen) {
      activeHover.value = null;
      searchFocused.value = false;
    }
  },
);

watch(
  () => props.currentUrl,
  (url) => {
    if (!url || searchFocused.value) return;
    const kw = extractSearchKeywordFromUrl(url);
    if (kw !== null) {
      searchQuery.value = kw;
    }
  },
  { immediate: true },
);

onMounted(() => {
  void loadSearchHistory();
  const authUid = readBiliMid();
  void proxyCall<UnreadCountData>({ type: 'bui:unread-count', authUid }).then((data) => {
    if (data) unread.value = data;
  });
  void proxyCall<NavProfileData>({ type: 'bui:nav-profile', authUid }).then((data) => {
    if (data) profile.value = data;
  });

  window.addEventListener('keydown', handleGlobalKeydown, true);
  window.addEventListener('scroll', handleScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown, true);
  window.removeEventListener('scroll', handleScroll);
  if (hoverCloseTimer) window.clearTimeout(hoverCloseTimer);
  if (suggestTimer) window.clearTimeout(suggestTimer);
  if (blurTimer) window.clearTimeout(blurTimer);
});
</script>

<template>
  <div class="bui-shell-bar-wrap" :class="{ 'is-hidden': barHiddenByScroll }">
    <header class="bui-topbar" aria-label="BiliLume 全局导航">
      <!-- Left Frosted Capsule: Primary Navigation -->
      <nav class="bui-glass-capsule" aria-label="主导航">
        <a class="bui-brand" href="https://www.bilibili.com/" title="BiliLume 首页">
          <BuiLogo :size="24" variant="badge" />
        </a>
        <a
          class="bui-nav-link"
          :class="{ 'is-active': activePage === 'home' }"
          href="https://www.bilibili.com/"
        >
          首页
        </a>
        <a
          class="bui-nav-link"
          :class="{ 'is-active': activePage === 'moments' }"
          href="https://t.bilibili.com/"
        >
          动态
        </a>
        <a
          class="bui-nav-link"
          :class="{ 'is-active': activePage === 'library' }"
          href="https://www.bilibili.com/history"
        >
          收藏 / 历史
        </a>
      </nav>

      <!-- Center Persistent Frosted Search Capsule -->
      <div class="bui-search-wrap">
        <form
          class="bui-search-capsule"
          :class="{ 'is-focused': searchFocused }"
          @submit.prevent="submitSearch()"
        >
          <span class="bui-search-icon" aria-hidden="true">
            <BuiIcon name="search" :size="15" />
          </span>
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            type="text"
            class="bui-search-input"
            placeholder="搜索视频、番剧、UP 主..."
            autocomplete="off"
            @focus="onSearchFocus"
            @blur="onSearchBlur"
            @input="onSearchInput"
          />
          <span v-if="!searchQuery" class="bui-kbd">/</span>
          <button v-else type="submit" class="bui-search-btn">搜索</button>
        </form>

        <!-- Search Suggestions / History / Optional Hotwords Popover -->
        <div
          v-if="
            searchFocused &&
            (suggestions.length > 0 ||
              searchHistory.length > 0 ||
              (settings.navigation.showSearchHotwords && !searchQuery && hotwords.length > 0))
          "
          class="bui-popover bui-search-dropdown"
          @mousedown.prevent
        >
          <div v-if="suggestions.length > 0" class="bui-suggest-list">
            <div class="bui-dropdown-title"><span>搜索建议</span></div>
            <button
              v-for="item in suggestions"
              :key="item"
              type="button"
              class="bui-suggest-item"
              @click="submitSearch(item)"
            >
              <BuiIcon name="search" :size="14" />
              <span>{{ item }}</span>
            </button>
          </div>

          <div v-if="searchHistory.length > 0">
            <div class="bui-dropdown-title" style="margin-bottom: 6px">
              <span>最近搜索</span>
              <button type="button" class="bui-text-btn" @click="clearSearchHistory">清空</button>
            </div>
            <div class="bui-chip-row">
              <button
                v-for="term in searchHistory"
                :key="term"
                type="button"
                class="bui-chip"
                @click="submitSearch(term)"
              >
                {{ term }}
              </button>
            </div>
          </div>

          <div v-if="settings.navigation.showSearchHotwords && !searchQuery && hotwords.length > 0">
            <div class="bui-dropdown-title" style="margin-bottom: 6px">
              <span>B 站热搜</span>
            </div>
            <div class="bui-chip-row">
              <button
                v-for="term in hotwords"
                :key="term"
                type="button"
                class="bui-chip"
                @click="submitSearch(term)"
              >
                {{ term }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Frosted Capsule: Watch Later, Messages, Theme Drawer, Profile -->
      <div class="bui-glass-capsule">
        <!-- Watch Later -->
        <div
          class="bui-rel"
          @mouseenter="openHover('watchlater')"
          @mouseleave="scheduleCloseHover"
          @focusin="openHover('watchlater')"
          @focusout="onHoverFocusOut"
        >
          <a class="bui-icon-btn" href="https://www.bilibili.com/watchlater/#/list">
            <BuiIcon name="clock" :size="15" />
            <span>稍后再看</span>
          </a>
          <div
            v-if="activeHover === 'watchlater'"
            class="bui-popover bui-hover-card"
            @mouseenter="openHover('watchlater')"
            @mouseleave="scheduleCloseHover"
          >
            <div class="bui-dropdown-title">
              <span>稍后再看 ({{ watchLater.total }})</span>
              <a
                class="bui-text-btn"
                href="https://www.bilibili.com/watchlater/#/list"
                style="text-decoration: none; display: inline-flex; align-items: center; gap: 2px"
              >
                <span>查看全部</span>
                <BuiIcon name="chevron-right" :size="13" />
              </a>
            </div>
            <div v-if="watchLater.items.length === 0" class="bui-row-sub" style="padding: 8px 2px">
              暂无稍后再看视频或尚未登录
            </div>
            <div
              v-for="item in watchLater.items"
              :key="item.bvid"
              class="bui-wl-row"
            >
              <a
                class="bui-wl-item"
                :href="`https://www.bilibili.com/list/watchlater?bvid=${encodeURIComponent(item.bvid)}`"
                :target="linkTarget"
                rel="noopener noreferrer"
              >
                <img v-if="item.pic" class="bui-wl-thumb" :src="item.pic" alt="" loading="lazy" />
                <div class="bui-wl-meta">
                  <div class="bui-wl-title">{{ item.title }}</div>
                  <div class="bui-wl-sub">
                    {{ item.ownerName }} · {{ formatDuration(item.duration) }}
                  </div>
                </div>
              </a>
              <button
                type="button"
                class="bui-wl-remove-btn"
                title="移出稍后再看"
                @mousedown.prevent
                @click.prevent.stop="removeWatchLaterItem(item.bvid)"
              >
                <BuiIcon name="trash" :size="13" />
              </button>
            </div>
          </div>
        </div>

        <!-- Messages -->
        <div
          class="bui-rel"
          @mouseenter="openHover('messages')"
          @mouseleave="scheduleCloseHover"
          @focusin="openHover('messages')"
          @focusout="onHoverFocusOut"
        >
          <a
            class="bui-icon-btn"
            href="https://message.bilibili.com/#/reply"
            target="_blank"
            rel="noopener noreferrer"
            title="消息通知"
          >
            <BuiIcon name="bell" :size="16" />
            <span v-if="unread.total > 0" class="bui-badge">
              {{ unread.total > 99 ? '99+' : unread.total }}
            </span>
          </a>
          <div
            v-if="activeHover === 'messages'"
            class="bui-popover bui-hover-card compact"
            @mouseenter="openHover('messages')"
            @mouseleave="scheduleCloseHover"
          >
            <div class="bui-dropdown-title"><span>消息中心</span></div>
            <a
              class="bui-msg-link"
              href="https://message.bilibili.com/#/reply"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>回复我的</span>
              <span v-if="unread.reply > 0" class="bui-msg-count">{{ unread.reply }}</span>
            </a>
            <a
              class="bui-msg-link"
              href="https://message.bilibili.com/#/at"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>@ 我的</span>
              <span v-if="unread.at > 0" class="bui-msg-count">{{ unread.at }}</span>
            </a>
            <a
              class="bui-msg-link"
              href="https://message.bilibili.com/#/love"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>收到的赞</span>
              <span v-if="unread.like > 0" class="bui-msg-count">{{ unread.like }}</span>
            </a>
            <a
              class="bui-msg-link"
              href="https://message.bilibili.com/#/system"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>系统通知</span>
              <span v-if="unread.sysMsg > 0" class="bui-msg-count">{{ unread.sysMsg }}</span>
            </a>
          </div>
        </div>

        <!-- Theme & Custom Color Drawer Button -->
        <button
          type="button"
          class="bui-icon-btn"
          :class="{ 'is-accent': drawerOpen }"
          title="主题色与外观设置"
          @click="emit('toggleDrawer')"
        >
          <BuiIcon name="palette" :size="16" />
        </button>

        <!-- Profile Avatar -->
        <div
          class="bui-rel"
          @mouseenter="openHover('profile')"
          @mouseleave="scheduleCloseHover"
          @focusin="openHover('profile')"
          @focusout="onHoverFocusOut"
        >
          <a
            class="bui-avatar-btn"
            :href="
              profile.isLogin && profile.mid
                ? `https://space.bilibili.com/${profile.mid}`
                : 'https://passport.bilibili.com/login'
            "
            :title="profile.isLogin ? `${profile.uname} 的个人主页` : '登录 Bilibili'"
          >
            <img v-if="profile.isLogin && profile.face" :src="profile.face" alt="" />
            <BuiIcon v-else name="user" :size="15" />
          </a>
          <div
            v-if="activeHover === 'profile'"
            class="bui-popover bui-hover-card compact"
            @mouseenter="openHover('profile')"
            @mouseleave="scheduleCloseHover"
          >
            <template v-if="profile.isLogin">
              <div style="font-weight: 700; font-size: 13.5px">{{ profile.uname }}</div>
              <div class="bui-row-sub">
                LV{{ profile.level }} · 硬币 {{ profile.money }}
                <template v-if="profile.following !== undefined && profile.follower !== undefined">
                  · 关注 {{ profile.following }} · 粉丝 {{ profile.follower }}
                </template>
              </div>
              <a
                class="bui-msg-link"
                :href="`https://space.bilibili.com/${profile.mid}`"
              >
                <span>进入个人主页</span>
                <BuiIcon name="chevron-right" :size="14" />
              </a>
              <a
                class="bui-msg-link"
                href="https://www.bilibili.com/history?tab=favorites"
              >
                <span>我的收藏夹</span>
                <BuiIcon name="chevron-right" :size="14" />
              </a>
            </template>
            <template v-else>
              <div style="font-weight: 600; font-size: 13px">尚未登录</div>
              <div class="bui-row-sub">登录后即可同步个人主页、收藏夹与稍后再看。</div>
              <a class="bui-msg-link" href="https://passport.bilibili.com/login">
                <span>前往登录</span>
                <BuiIcon name="chevron-right" :size="14" />
              </a>
            </template>
          </div>
        </div>
      </div>
    </header>
  </div>
</template>
