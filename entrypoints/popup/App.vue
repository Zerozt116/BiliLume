<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { PAGE_LABELS, type PageId } from '../../src/adapters/registry';
import BuiIcon from '../../src/components/BuiIcon.vue';
import { updateSettings, useSettingsStore } from '../../src/stores/settings';
import { normalizeHex, type PresetId, type ThemeMode } from '../../src/stores/settings-schema';
import { PRESET_THEMES } from '../../src/theme/presets';
import { deriveThemePalette, resolveColorMode, resolveSeedHex } from '../../src/theme/tokens';

const { settings } = useSettingsStore();
const hexDraft = ref(settings.value.theme.customAccentHex);
const systemDark = ref(
  typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches,
);

const pageEntries = Object.entries(PAGE_LABELS) as Array<[PageId, string]>;

watch(
  () => settings.value.theme.customAccentHex,
  (v) => {
    hexDraft.value = v;
  },
);

const popupStyleVars = computed(() => {
  const mode = resolveColorMode(settings.value.theme.mode, systemDark.value);
  const seed = resolveSeedHex(settings.value.theme);
  return deriveThemePalette(seed, mode, {
    ambientFollowAccent: settings.value.theme.ambientFollowAccent,
    glassBlurLevel: settings.value.theme.glassBlurLevel,
  }).vars;
});

function toggleMaster() {
  void updateSettings((d) => {
    d.enabled = !d.enabled;
  });
}

function setMode(mode: ThemeMode) {
  void updateSettings((d) => {
    d.theme.mode = mode;
  });
}

function selectPreset(id: PresetId) {
  void updateSettings((d) => {
    d.theme.colorSource = 'preset';
    d.theme.presetId = id;
  });
}

function onColorInput(e: Event) {
  const normalized = normalizeHex((e.target as HTMLInputElement).value);
  if (!normalized) return;
  hexDraft.value = normalized;
  void updateSettings((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = normalized;
  });
}

function onHexInput() {
  const normalized = normalizeHex(hexDraft.value);
  if (!normalized) return;
  void updateSettings((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = normalized;
  });
}

function togglePage(id: PageId) {
  void updateSettings((d) => {
    d.pageToggles[id] = !d.pageToggles[id];
  });
}
</script>

<template>
  <div class="popup-wrap" :style="popupStyleVars">
    <div class="popup-head">
      <div class="popup-brand">
        <span class="popup-logo">
          <BuiIcon name="bili" :size="15" />
        </span>
        <span>BiliGlass</span>
      </div>
      <button
        type="button"
        class="popup-toggle"
        :class="{ 'is-on': settings.enabled }"
        title="全局启用 / 关闭 BiliGlass"
        @click="toggleMaster"
      />
    </div>

    <div class="popup-card">
      <div class="popup-label">外观与主题色（预设 + 自定义）</div>
      <div class="popup-seg">
        <button
          type="button"
          :class="{ 'is-active': settings.theme.mode === 'light' }"
          @click="setMode('light')"
        >
          <BuiIcon name="sun" :size="13" />
          <span>浅色</span>
        </button>
        <button
          type="button"
          :class="{ 'is-active': settings.theme.mode === 'dark' }"
          @click="setMode('dark')"
        >
          <BuiIcon name="moon" :size="13" />
          <span>深色</span>
        </button>
        <button
          type="button"
          :class="{ 'is-active': settings.theme.mode === 'system' }"
          @click="setMode('system')"
        >
          <BuiIcon name="monitor" :size="13" />
          <span>跟随系统</span>
        </button>
      </div>

      <div class="popup-swatches">
        <button
          v-for="p in PRESET_THEMES"
          :key="p.id"
          type="button"
          class="popup-dot"
          :class="{
            'is-active': settings.theme.colorSource === 'preset' && settings.theme.presetId === p.id,
          }"
          :style="{ background: p.hex }"
          :title="p.name"
          @click="selectPreset(p.id)"
        />
      </div>

      <div class="popup-custom-row">
        <input
          type="color"
          class="popup-color-input"
          :value="settings.theme.customAccentHex"
          title="自定义主题色"
          @input="onColorInput"
        />
        <input
          v-model="hexDraft"
          type="text"
          class="popup-hex"
          placeholder="#FB7299"
          maxlength="7"
          @input="onHexInput"
        />
      </div>
    </div>

    <div class="popup-card">
      <div class="popup-label">单页开关（关闭即 100% 回退原生）</div>
      <div class="popup-pages">
        <div v-for="[pageId, label] in pageEntries" :key="pageId" class="popup-page-item">
          <span>{{ label }}</span>
          <button
            type="button"
            class="popup-toggle"
            :class="{ 'is-on': settings.pageToggles[pageId] }"
            @click="togglePage(pageId)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
