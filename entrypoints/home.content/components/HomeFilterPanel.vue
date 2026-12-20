<script setup lang="ts">
import { ref } from 'vue';
import BuiIcon from '../../../src/components/BuiIcon.vue';
import { updateSettings } from '../../../src/stores/settings';
import type { BiliUiSettings } from '../../../src/stores/settings-schema';

const props = defineProps<{
  filters: BiliUiSettings['features']['homeFilters'];
  dismissedCount: number;
}>();

const emit = defineEmits<{
  clearDismissed: [];
}>();

const keywordDraft = ref('');
const upDraft = ref('');

function updateMinViews(e: Event) {
  const val = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
  void updateSettings((d) => {
    d.features.homeFilters.minViews = val;
  });
}

function updateMinDuration(e: Event) {
  const val = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
  void updateSettings((d) => {
    d.features.homeFilters.minDurationSec = val;
  });
}

function addKeyword() {
  const clean = keywordDraft.value.trim();
  if (!clean) return;
  keywordDraft.value = '';
  void updateSettings((d) => {
    if (!d.features.homeFilters.blockedKeywords.includes(clean)) {
      d.features.homeFilters.blockedKeywords.push(clean);
    }
  });
}

function removeKeyword(kw: string) {
  void updateSettings((d) => {
    d.features.homeFilters.blockedKeywords = d.features.homeFilters.blockedKeywords.filter(
      (k) => k !== kw,
    );
  });
}

function addBlockedUp() {
  const clean = upDraft.value.trim();
  if (!clean) return;
  upDraft.value = '';
  void updateSettings((d) => {
    if (!d.features.homeFilters.blockedUpNames.includes(clean)) {
      d.features.homeFilters.blockedUpNames.push(clean);
    }
  });
}

function removeBlockedUp(name: string) {
  void updateSettings((d) => {
    d.features.homeFilters.blockedUpNames = d.features.homeFilters.blockedUpNames.filter(
      (u) => u !== name,
    );
  });
}
</script>

<template>
  <section class="bui-filter-panel" aria-label="首页推荐流过滤规则">
    <div class="bui-filter-col">
      <div class="bui-filter-label">基础阈值过滤</div>
      <div class="bui-input-row">
        <input
          type="number"
          min="0"
          step="1000"
          class="bui-input"
          :value="props.filters.minViews"
          placeholder="最低播放量"
          @change="updateMinViews"
        />
        <span style="font-size: 12px; color: var(--bui-text-3)">播放以上</span>
      </div>
      <div class="bui-input-row">
        <input
          type="number"
          min="0"
          step="30"
          class="bui-input"
          :value="props.filters.minDurationSec"
          placeholder="最短时长(秒)"
          @change="updateMinDuration"
        />
        <span style="font-size: 12px; color: var(--bui-text-3)">秒以上</span>
      </div>
    </div>

    <div class="bui-filter-col">
      <div class="bui-filter-label">屏蔽标题关键词</div>
      <div class="bui-input-row">
        <input
          v-model="keywordDraft"
          type="text"
          class="bui-input"
          placeholder="输入关键词按回车"
          @keydown.enter.prevent="addKeyword"
        />
        <button type="button" class="bui-small-btn" @click="addKeyword">添加</button>
      </div>
      <div v-if="props.filters.blockedKeywords.length > 0" class="bui-tag-list">
        <span v-for="kw in props.filters.blockedKeywords" :key="kw" class="bui-tag">
          <span>{{ kw }}</span>
          <button type="button" class="bui-tag-remove" title="移除" @click="removeKeyword(kw)">
            <BuiIcon name="close" :size="12" />
          </button>
        </span>
      </div>
    </div>

    <div class="bui-filter-col">
      <div class="bui-filter-label">屏蔽 UP 主 & 本地隐藏</div>
      <div class="bui-input-row">
        <input
          v-model="upDraft"
          type="text"
          class="bui-input"
          placeholder="输入 UP 主昵称"
          @keydown.enter.prevent="addBlockedUp"
        />
        <button type="button" class="bui-small-btn" @click="addBlockedUp">添加</button>
      </div>
      <div v-if="props.filters.blockedUpNames.length > 0" class="bui-tag-list">
        <span v-for="up in props.filters.blockedUpNames" :key="up" class="bui-tag">
          <span>{{ up }}</span>
          <button type="button" class="bui-tag-remove" title="移除" @click="removeBlockedUp(up)">
            <BuiIcon name="close" :size="12" />
          </button>
        </span>
      </div>
      <div v-if="props.dismissedCount > 0" style="margin-top: 2px">
        <button type="button" class="bui-ghost-btn" @click="emit('clearDismissed')">
          <BuiIcon name="trash" :size="13" />
          <span>清空已隐藏视频 ({{ props.dismissedCount }})</span>
        </button>
      </div>
    </div>
  </section>
</template>
