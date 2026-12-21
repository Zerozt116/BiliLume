<script lang="ts">
import { createPreviewDataCache } from '../../../src/utils/preview-cache';

// Bounded TTL + LRU preview URL cache across cards for instant re-hover playback
const previewUrlCache = createPreviewDataCache();
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  formatCount,
  formatDuration,
  formatRelativeTime,
  type HomeVideoCard,
} from '../../../src/adapters/home/feed';
import BuiIcon from '../../../src/components/BuiIcon.vue';
import type { BgProxyRequest, BgProxyResponse, VideoPreviewData } from '../../../src/utils/bg-proxy';

const props = defineProps<{
  card: HomeVideoCard;
  openInNewTab: boolean;
  inWatchLater: boolean;
  hoverPreviewEnabled: boolean;
  isPreviewActive: boolean;
}>();

const emit = defineEmits<{
  toggleWatchLater: [card: HomeVideoCard];
  dismiss: [card: HomeVideoCard];
  previewStart: [bvid: string];
  previewStop: [bvid: string];
}>();

const videoRef = ref<HTMLVideoElement | null>(null);
const previewUrls = ref<string[]>([]);
const currentSrcIndex = ref(0);
const isLoadingPreview = ref(false);
const videoPlaying = ref(false);
const isMuted = ref(true);
const currentTimeSec = ref(0);
const progressPct = ref(0);

let hoverTimer: number | null = null;
let hoverSessionId = 0;

const target = computed(() => (props.openInNewTab ? '_blank' : '_self'));
const pubdateLabel = computed(() => formatRelativeTime(props.card.pubdate));
const currentVideoSrc = computed(() => previewUrls.value[currentSrcIndex.value] ?? '');
const showVideoEl = computed(() => props.isPreviewActive && currentVideoSrc.value.length > 0);
const durationDisplay = computed(() => {
  if (videoPlaying.value && currentTimeSec.value > 0 && props.card.durationText) {
    return `${formatDuration(currentTimeSec.value)} / ${props.card.durationText}`;
  }
  return props.card.durationText;
});

function stopPlayback() {
  hoverSessionId++;
  if (hoverTimer !== null) {
    window.clearTimeout(hoverTimer);
    hoverTimer = null;
  }
  const el = videoRef.value;
  if (el) {
    try {
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch {
      // ignore teardown errors
    }
  }
  isLoadingPreview.value = false;
  videoPlaying.value = false;
  currentTimeSec.value = 0;
  progressPct.value = 0;
  currentSrcIndex.value = 0;
  previewUrls.value = [];
}

async function fetchPreviewStream(bvid: string, cid: number): Promise<VideoPreviewData | null> {
  const cacheKey = `${bvid}:${cid || 0}`;
  const cached = previewUrlCache.get(cacheKey);
  if (cached) return cached;
  try {
    const req: BgProxyRequest = { type: 'bui:video-preview', bvid, cid };
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok && 'url' in res.data) {
      previewUrlCache.set(cacheKey, res.data);
      return res.data;
    }
  } catch {
    // ignore transient errors
  }
  return null;
}

async function beginPreview() {
  if (!props.hoverPreviewEnabled || props.card.kind !== 'video' || !props.card.bvid) return;
  const session = ++hoverSessionId;
  emit('previewStart', props.card.bvid);
  isLoadingPreview.value = true;

  const data = await fetchPreviewStream(props.card.bvid, props.card.cid);
  if (session !== hoverSessionId) return;

  if (!data || !data.url) {
    isLoadingPreview.value = false;
    return;
  }

  previewUrls.value = [data.url, ...data.backupUrls];
  currentSrcIndex.value = 0;

  await nextTick();
  if (session !== hoverSessionId) return;

  const el = videoRef.value;
  if (el) {
    el.muted = isMuted.value;
    try {
      await el.play();
    } catch {
      // Autoplay blocked or aborted; fail silently and keep cover visible
      isLoadingPreview.value = false;
    }
  }
}

function onMouseEnter() {
  if (!props.hoverPreviewEnabled || props.card.kind !== 'video' || !props.card.bvid) return;
  if (hoverTimer !== null) window.clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => {
    hoverTimer = null;
    void beginPreview();
  }, 320);
}

function onMouseLeave() {
  const bvid = props.card.bvid;
  stopPlayback();
  if (bvid) emit('previewStop', bvid);
}

function onVideoPlaying() {
  isLoadingPreview.value = false;
  videoPlaying.value = true;
}

function onVideoTimeUpdate() {
  const el = videoRef.value;
  if (!el) return;
  currentTimeSec.value = el.currentTime;
  const total = el.duration && Number.isFinite(el.duration) ? el.duration : props.card.durationSec;
  if (total > 0) {
    progressPct.value = Math.min(100, Math.max(0, (el.currentTime / total) * 100));
  }
}

function onVideoError() {
  if (currentSrcIndex.value + 1 < previewUrls.value.length) {
    currentSrcIndex.value += 1;
    void nextTick(() => {
      const el = videoRef.value;
      if (el) {
        el.muted = isMuted.value;
        void el.play().catch(() => {
          isLoadingPreview.value = false;
        });
      }
    });
  } else {
    if (props.card.bvid) previewUrlCache.delete(`${props.card.bvid}:${props.card.cid || 0}`);
    isLoadingPreview.value = false;
    videoPlaying.value = false;
  }
}

function toggleMute() {
  isMuted.value = !isMuted.value;
  if (videoRef.value) {
    videoRef.value.muted = isMuted.value;
  }
}

watch(
  [() => props.isPreviewActive, () => props.hoverPreviewEnabled],
  ([active, enabled]) => {
    if (!active || !enabled) {
      stopPlayback();
    }
  },
);

onBeforeUnmount(() => {
  stopPlayback();
});
</script>

<template>
  <article class="bui-vcard" @mouseenter="onMouseEnter" @mouseleave="onMouseLeave">
    <a class="bui-cover-link" :href="card.href" :target="target" rel="noopener noreferrer">
      <img
        v-if="card.cover"
        class="bui-cover-img"
        :src="card.cover"
        :alt="card.title"
        loading="lazy"
        decoding="async"
      />

      <video
        v-if="showVideoEl"
        ref="videoRef"
        class="bui-preview-video"
        :class="{ 'is-playing': videoPlaying }"
        :src="currentVideoSrc"
        :muted="isMuted"
        autoplay
        playsinline
        loop
        preload="auto"
        @playing="onVideoPlaying"
        @timeupdate="onVideoTimeUpdate"
        @error="onVideoError"
      />

      <span v-if="isLoadingPreview && !videoPlaying" class="bui-preview-loading" aria-hidden="true" />
      <span v-else-if="card.badge && !videoPlaying" class="bui-reason-badge">{{ card.badge }}</span>

      <div
        v-if="card.kind === 'video' && card.bvid"
        class="bui-cover-actions"
        :class="{ 'is-pinned': inWatchLater || videoPlaying }"
      >
        <button
          v-if="videoPlaying"
          type="button"
          class="bui-cover-act-btn"
          :title="isMuted ? '开启预览声音' : '静音预览'"
          @click.prevent.stop="toggleMute"
        >
          <BuiIcon :name="isMuted ? 'volume-x' : 'volume-2'" :size="14" />
        </button>
        <button
          type="button"
          class="bui-cover-act-btn"
          :class="{ 'is-done': inWatchLater }"
          :title="inWatchLater ? '移出稍后再看' : '加入稍后再看'"
          @click.prevent.stop="emit('toggleWatchLater', card)"
        >
          <BuiIcon :name="inWatchLater ? 'check' : 'clock'" :size="14" />
        </button>
        <button
          type="button"
          class="bui-cover-act-btn"
          title="不感兴趣（本地隐藏）"
          @click.prevent.stop="emit('dismiss', card)"
        >
          <BuiIcon name="eye-off" :size="14" />
        </button>
      </div>

      <div class="bui-cover-scrim">
        <div class="bui-stats-left">
          <span v-if="card.views > 0" class="bui-stat-chip">
            <BuiIcon name="play" :size="12" />
            <span>{{ formatCount(card.views) }}</span>
          </span>
          <span v-if="card.danmaku > 0" class="bui-stat-chip">
            <BuiIcon name="danmaku" :size="12" />
            <span>{{ formatCount(card.danmaku) }}</span>
          </span>
        </div>
        <span v-if="durationDisplay" class="bui-dur-pill">{{ durationDisplay }}</span>
      </div>

      <div v-if="videoPlaying" class="bui-preview-progress" aria-hidden="true">
        <div class="bui-preview-progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>
    </a>

    <div class="bui-card-body">
      <a
        class="bui-card-title"
        :href="card.href"
        :target="target"
        rel="noopener noreferrer"
        :title="card.title"
      >
        {{ card.title }}
      </a>

      <div class="bui-card-footer">
        <a
          v-if="card.authorMid > 0"
          class="bui-author-link"
          :href="`https://space.bilibili.com/${card.authorMid}`"
          :target="target"
          rel="noopener noreferrer"
        >
          <img
            v-if="card.authorFace"
            class="bui-author-face"
            :src="card.authorFace"
            alt=""
            loading="lazy"
          />
          <span class="bui-author-name">{{ card.authorName }}</span>
        </a>
        <span v-else class="bui-author-name">{{ card.authorName }}</span>

        <span v-if="pubdateLabel" class="bui-pubdate">{{ pubdateLabel }}</span>
      </div>
    </div>
  </article>
</template>
