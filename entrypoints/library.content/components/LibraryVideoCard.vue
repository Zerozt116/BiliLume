<script lang="ts">
import { createPreviewDataCache } from '../../../src/utils/preview-cache';

const libraryPreviewCache = createPreviewDataCache();
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { formatCount, formatDuration } from '../../../src/adapters/home/feed';
import type { LibraryCard } from '../../../src/adapters/library/library';
import BuiIcon from '../../../src/components/BuiIcon.vue';
import type { BgProxyRequest, BgProxyResponse, VideoPreviewData } from '../../../src/utils/bg-proxy';

const props = defineProps<{
  card: LibraryCard;
  openInNewTab: boolean;
  hoverPreviewEnabled: boolean;
  isPreviewActive: boolean;
  removeTitle: string;
}>();

const emit = defineEmits<{
  remove: [card: LibraryCard];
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
const liveProgressPct = ref(0);

let hoverTimer: number | null = null;
let hoverSessionId = 0;

const target = computed(() => (props.openInNewTab ? '_blank' : '_self'));
const currentVideoSrc = computed(() => previewUrls.value[currentSrcIndex.value] ?? '');
const showVideoEl = computed(() => props.isPreviewActive && currentVideoSrc.value.length > 0);
const canPreview = computed(
  () => props.hoverPreviewEnabled && !props.card.invalid && props.card.bvid.length > 0,
);

const barPct = computed(() =>
  videoPlaying.value ? liveProgressPct.value : props.card.progressPct,
);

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
      // ignore
    }
  }
  isLoadingPreview.value = false;
  videoPlaying.value = false;
  currentTimeSec.value = 0;
  liveProgressPct.value = 0;
  currentSrcIndex.value = 0;
  previewUrls.value = [];
}

async function fetchPreviewStream(bvid: string, cid: number): Promise<VideoPreviewData | null> {
  const cacheKey = `${bvid}:${cid || 0}`;
  const cached = libraryPreviewCache.get(cacheKey);
  if (cached) return cached;
  try {
    const req: BgProxyRequest = { type: 'bui:video-preview', bvid, cid };
    const res = (await browser.runtime.sendMessage(req)) as BgProxyResponse | undefined;
    if (res && res.ok && 'url' in res.data) {
      libraryPreviewCache.set(cacheKey, res.data);
      return res.data;
    }
  } catch {
    // ignore
  }
  return null;
}

async function beginPreview() {
  if (!canPreview.value) return;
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
      isLoadingPreview.value = false;
    }
  }
}

function onMouseEnter() {
  if (!canPreview.value) return;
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
    liveProgressPct.value = Math.min(100, Math.max(0, (el.currentTime / total) * 100));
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
    if (props.card.bvid) libraryPreviewCache.delete(`${props.card.bvid}:${props.card.cid || 0}`);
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
    if (!active || !enabled) stopPlayback();
  },
);

onBeforeUnmount(() => {
  stopPlayback();
});
</script>

<template>
  <article
    class="bui-lib-card"
    :class="{ 'is-invalid': card.invalid }"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <a
      class="bui-cover-link"
      :href="card.invalid ? undefined : card.href"
      :target="card.invalid ? undefined : target"
      rel="noopener noreferrer"
    >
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
      <span
        v-else-if="card.badge && !videoPlaying"
        class="bui-badge-pill"
        :class="{ 'is-muted': card.invalid }"
      >
        {{ card.badge }}
      </span>

      <div class="bui-cover-actions" :class="{ 'is-pinned': videoPlaying }">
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
          :title="removeTitle"
          @click.prevent.stop="emit('remove', card)"
        >
          <BuiIcon name="trash" :size="14" />
        </button>
      </div>

      <div class="bui-cover-scrim">
        <div class="bui-stats-left">
          <span v-if="card.progressText && !videoPlaying" class="bui-stat-chip">
            {{ card.progressText }}
          </span>
          <template v-else-if="card.views > 0">
            <span class="bui-stat-chip">
              <BuiIcon name="play" :size="12" />
              <span>{{ formatCount(card.views) }}</span>
            </span>
            <span v-if="card.danmaku > 0" class="bui-stat-chip">
              <BuiIcon name="danmaku" :size="12" />
              <span>{{ formatCount(card.danmaku) }}</span>
            </span>
          </template>
        </div>
        <span v-if="durationDisplay" class="bui-dur-pill">{{ durationDisplay }}</span>
      </div>

      <div v-if="barPct > 0" class="bui-watch-progress" aria-hidden="true">
        <div class="bui-watch-progress-fill" :style="{ width: `${barPct}%` }" />
      </div>
    </a>

    <div class="bui-card-body">
      <a
        class="bui-card-title"
        :href="card.invalid ? undefined : card.href"
        :target="card.invalid ? undefined : target"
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

        <span v-if="card.timeLabel" class="bui-pubdate">{{ card.timeLabel }}</span>
      </div>
    </div>
  </article>
</template>
