<script setup lang="ts">
import { computed } from 'vue';
import {
  formatCount,
  formatRelativeTime,
  type HomeVideoCard,
} from '../../../src/adapters/home/feed';
import BuiIcon from '../../../src/components/BuiIcon.vue';

const props = defineProps<{
  card: HomeVideoCard;
  openInNewTab: boolean;
  inWatchLater: boolean;
}>();

const emit = defineEmits<{
  toggleWatchLater: [card: HomeVideoCard];
  dismiss: [card: HomeVideoCard];
}>();

const target = computed(() => (props.openInNewTab ? '_blank' : '_self'));
const pubdateLabel = computed(() => formatRelativeTime(props.card.pubdate));
</script>

<template>
  <article class="bui-vcard">
    <a class="bui-cover-link" :href="card.href" :target="target" rel="noopener noreferrer">
      <img
        v-if="card.cover"
        class="bui-cover-img"
        :src="card.cover"
        :alt="card.title"
        loading="lazy"
        decoding="async"
      />
      <span v-if="card.badge" class="bui-reason-badge">{{ card.badge }}</span>

      <div
        v-if="card.kind === 'video' && card.bvid"
        class="bui-cover-actions"
        :class="{ 'is-pinned': inWatchLater }"
      >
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
        <span v-if="card.durationText" class="bui-dur-pill">{{ card.durationText }}</span>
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
