<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { PAGE_LABELS, type PageId } from '../../../src/adapters/registry';
import BuiIcon from '../../../src/components/BuiIcon.vue';
import BuiLogo from '../../../src/components/BuiLogo.vue';
import {
  clearLocalWallpaper,
  flushLiveSettings,
  saveLocalWallpaper,
  updateSettings,
  updateSettingsLive,
} from '../../../src/stores/settings';
import {
  normalizeHex,
  pushSavedCustomColor,
  type BiliUiSettings,
  type GlassBlurLevel,
  type PresetId,
  type ThemeMode,
} from '../../../src/stores/settings-schema';
import { PRESET_THEMES } from '../../../src/theme/presets';

const props = defineProps<{
  settings: BiliUiSettings;
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const hexDraft = ref(props.settings.theme.customAccentHex);
const hexFocused = ref(false);
const hexInvalid = ref(false);
const wallpaperUrlDraft = ref(
  props.settings.theme.wallpaper.source === 'url' ? props.settings.theme.wallpaper.url : '',
);
const wallpaperUrlInvalid = ref(false);
const wallpaperError = ref('');

function onDrawerKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    e.preventDefault();
    e.stopPropagation();
    emit('close');
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      window.addEventListener('keydown', onDrawerKeydown, true);
    } else {
      window.removeEventListener('keydown', onDrawerKeydown, true);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onDrawerKeydown, true);
});

watch(
  () => props.settings.theme.customAccentHex,
  (val) => {
    if (!hexFocused.value) {
      hexDraft.value = val;
      hexInvalid.value = false;
    }
  },
);

watch(
  [() => props.settings.theme.wallpaper.source, () => props.settings.theme.wallpaper.url],
  ([source, val]) => {
    wallpaperUrlDraft.value = source === 'url' ? val : '';
  },
);

const pageEntries = Object.entries(PAGE_LABELS) as Array<[PageId, string]>;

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

function onNativeColorInput(e: Event) {
  const value = (e.target as HTMLInputElement).value;
  const normalized = normalizeHex(value);
  if (!normalized) return;
  hexDraft.value = normalized;
  hexInvalid.value = false;
  updateSettingsLive((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = normalized;
  });
}

function onHexInput() {
  const raw = hexDraft.value.trim();
  if (/^(?:#)?[0-9a-fA-F]{6}$/.test(raw)) {
    const normalized = normalizeHex(raw);
    if (!normalized) return;
    hexInvalid.value = false;
    void updateSettings((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = normalized;
    });
    return;
  }
  hexInvalid.value = raw.length > 0 && !/^(?:#)?[0-9a-fA-F]{0,6}$/.test(raw);
}

function commitHexInput(isBlur = false) {
  if (isBlur) hexFocused.value = false;
  const normalized = normalizeHex(hexDraft.value);
  if (!normalized) {
    hexInvalid.value = hexDraft.value.trim().length > 0;
    return;
  }
  hexDraft.value = normalized;
  hexInvalid.value = false;
  void updateSettings((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = normalized;
  });
}

function saveCurrentCustomColor() {
  const normalized = normalizeHex(hexDraft.value);
  if (!normalized) {
    hexInvalid.value = true;
    return;
  }
  void updateSettings((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = normalized;
    d.theme.savedCustomColors = pushSavedCustomColor(d.theme.savedCustomColors, normalized);
  });
}

function applySavedColor(hex: string) {
  hexDraft.value = hex;
  hexInvalid.value = false;
  void updateSettings((d) => {
    d.theme.colorSource = 'custom';
    d.theme.customAccentHex = hex;
  });
}

function removeSavedColor(hex: string) {
  void updateSettings((d) => {
    d.theme.savedCustomColors = d.theme.savedCustomColors.filter((c) => c !== hex);
  });
}

function setBlurLevel(level: GlassBlurLevel) {
  void updateSettings((d) => {
    d.theme.glassBlurLevel = level;
  });
}

function toggleAmbientFollow() {
  void updateSettings((d) => {
    d.theme.ambientFollowAccent = !d.theme.ambientFollowAccent;
  });
}

function toggleWallpaperEnabled() {
  void updateSettings((d) => {
    d.theme.wallpaper.enabled = !d.theme.wallpaper.enabled;
    if (d.theme.wallpaper.enabled && d.theme.wallpaper.source === 'none') {
      d.theme.wallpaper.source = 'url';
    }
  });
}

async function commitWallpaperUrl() {
  const url = wallpaperUrlDraft.value.trim();
  if (!url) {
    wallpaperUrlInvalid.value = false;
    wallpaperError.value = '';
    await clearLocalWallpaper();
    await updateSettings((d) => {
      d.theme.wallpaper.source = 'none';
      d.theme.wallpaper.url = '';
      d.theme.wallpaper.enabled = false;
    });
    return;
  }

  let parsed: URL | null = null;
  try {
    if (!url.startsWith('bui-local:')) {
      const candidate = new URL(url);
      if (candidate.protocol === 'https:') {
        parsed = candidate;
      }
    }
  } catch {
    parsed = null;
  }

  if (!parsed) {
    wallpaperUrlInvalid.value = true;
    wallpaperError.value = '请输入有效的 https:// 图片地址';
    return;
  }

  wallpaperUrlInvalid.value = false;
  wallpaperError.value = '';
  wallpaperUrlDraft.value = parsed.href;
  await clearLocalWallpaper();
  await updateSettings((d) => {
    d.theme.wallpaper.source = 'url';
    d.theme.wallpaper.url = parsed.href;
    d.theme.wallpaper.enabled = true;
  });
}

function onLocalWallpaperFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file.type) || file.size > 10 * 1024 * 1024) {
    wallpaperError.value = '仅支持 PNG / JPG / WebP / GIF / AVIF 图片（不超过 10MB）';
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    input.value = '';
    if (typeof reader.result !== 'string') return;
    void saveLocalWallpaper(reader.result).then((ok) => {
      if (!ok) {
        wallpaperError.value = '图片数据格式无效，未能应用壁纸';
        return;
      }
      wallpaperError.value = '';
      wallpaperUrlInvalid.value = false;
      return updateSettings((d) => {
        d.theme.wallpaper.enabled = true;
        d.theme.wallpaper.source = 'local';
        d.theme.wallpaper.url = 'bui-local:wallpaper';
      });
    });
  };
  reader.readAsDataURL(file);
}

function removeWallpaper() {
  wallpaperUrlDraft.value = '';
  wallpaperUrlInvalid.value = false;
  wallpaperError.value = '';
  void clearLocalWallpaper().then(() =>
    updateSettings((d) => {
      d.theme.wallpaper.enabled = false;
      d.theme.wallpaper.source = 'none';
      d.theme.wallpaper.url = '';
    }),
  );
}

function onWallpaperBlur(e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  updateSettingsLive((d) => {
    d.theme.wallpaper.blurPx = val;
  });
}

function onWallpaperDim(e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  updateSettingsLive((d) => {
    d.theme.wallpaper.dimOpacity = val;
  });
}

function togglePage(pageId: PageId) {
  void updateSettings((d) => {
    d.pageToggles[pageId] = !d.pageToggles[pageId];
  });
}

function toggleNavFlag(key: 'openVideoInNewTab' | 'autoHideOnScroll' | 'showSearchHotwords') {
  void updateSettings((d) => {
    d.navigation[key] = !d.navigation[key];
  });
}

function toggleHomeHoverPreview() {
  void updateSettings((d) => {
    d.features.homeHoverPreview = !d.features.homeHoverPreview;
  });
}

function toggleVideoAutoWidescreen() {
  void updateSettings((d) => {
    d.features.videoAutoWidescreen = !d.features.videoAutoWidescreen;
  });
}
</script>

<template>
  <div v-if="open" class="bui-drawer-backdrop" @click="emit('close')" />
  <aside v-if="open" class="bui-drawer" aria-label="BiliLume 外观与主题色设置">
    <div class="bui-drawer-head">
      <span class="bui-drawer-title">
        <BuiLogo :size="20" variant="badge" />
        <span>BiliLume 外观与主题色</span>
      </span>
      <button type="button" class="bui-icon-btn" title="关闭" @click="emit('close')">
        <BuiIcon name="close" :size="16" />
      </button>
    </div>

    <div class="bui-drawer-body">
      <!-- 1. Theme Mode -->
      <section class="bui-section">
        <div class="bui-section-label">外观模式</div>
        <div class="bui-seg-group">
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.mode === 'light' }"
            @click="setMode('light')"
          >
            <BuiIcon name="sun" :size="14" />
            <span>浅色</span>
          </button>
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.mode === 'dark' }"
            @click="setMode('dark')"
          >
            <BuiIcon name="moon" :size="14" />
            <span>深色</span>
          </button>
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.mode === 'system' }"
            @click="setMode('system')"
          >
            <BuiIcon name="monitor" :size="14" />
            <span>跟随系统</span>
          </button>
        </div>
      </section>

      <!-- 2. Preset + Custom Theme Color -->
      <section class="bui-section">
        <div class="bui-section-label">预设主题色</div>
        <div class="bui-preset-grid">
          <button
            v-for="preset in PRESET_THEMES"
            :key="preset.id"
            type="button"
            class="bui-preset-btn"
            :class="{
              'is-active':
                settings.theme.colorSource === 'preset' && settings.theme.presetId === preset.id,
            }"
            @click="selectPreset(preset.id)"
          >
            <span class="bui-swatch-dot" :style="{ background: preset.hex }" />
            <span>{{ preset.name }}</span>
          </button>
        </div>

        <div class="bui-section-label" style="margin-top: 4px">自定义主题色（OKLCH 自动对比度保护）</div>
        <div class="bui-custom-color-box">
          <div class="bui-custom-row">
            <input
              type="color"
              class="bui-color-native"
              :value="settings.theme.customAccentHex"
              title="选择自定义主题色"
              @input="onNativeColorInput"
              @change="flushLiveSettings"
            />
            <input
              v-model="hexDraft"
              type="text"
              class="bui-hex-input"
              :class="{ 'is-invalid': hexInvalid }"
              placeholder="#FB7299"
              maxlength="7"
              @focus="hexFocused = true"
              @input="onHexInput"
              @change="commitHexInput(false)"
              @blur="commitHexInput(true)"
              @keydown.enter.prevent="commitHexInput(false)"
            />
            <button type="button" class="bui-save-btn" @click="saveCurrentCustomColor">保存</button>
          </div>
          <div v-if="settings.theme.savedCustomColors.length > 0" class="bui-saved-swatches">
            <span class="bui-row-sub">已存：</span>
            <button
              v-for="hex in settings.theme.savedCustomColors"
              :key="hex"
              type="button"
              class="bui-saved-chip"
              :class="{
                'is-active':
                  settings.theme.colorSource === 'custom' &&
                  settings.theme.customAccentHex === hex,
              }"
              :style="{ background: hex }"
              :title="`${hex}（点击应用 / 右键或 Delete 删除）`"
              :aria-label="`应用已保存主题色 ${hex}`"
              @click="applySavedColor(hex)"
              @contextmenu.prevent="removeSavedColor(hex)"
              @keydown.delete.prevent="removeSavedColor(hex)"
              @keydown.backspace.prevent="removeSavedColor(hex)"
            />
          </div>
        </div>
      </section>

      <!-- 3. Ambient & Glass Feel -->
      <section class="bui-section">
        <div class="bui-section-label">毛玻璃与背景氛围</div>
        <div class="bui-row-switch">
          <div>
            <div>背景雾光跟随主题色</div>
            <div class="bui-row-sub">关闭后保持纯净中性底色</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="背景雾光跟随主题色"
            :aria-checked="settings.theme.ambientFollowAccent"
            class="bui-toggle"
            :class="{ 'is-on': settings.theme.ambientFollowAccent }"
            @click="toggleAmbientFollow"
          />
        </div>

        <div class="bui-seg-group">
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.glassBlurLevel === 'standard' }"
            @click="setBlurLevel('standard')"
          >
            标准 16px
          </button>
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.glassBlurLevel === 'lite' }"
            @click="setBlurLevel('lite')"
          >
            轻量 8px
          </button>
          <button
            type="button"
            class="bui-seg-btn"
            :class="{ 'is-active': settings.theme.glassBlurLevel === 'off' }"
            @click="setBlurLevel('off')"
          >
            无模糊 120Hz
          </button>
        </div>

        <div class="bui-row-switch" style="margin-top: 4px">
          <span>自定义壁纸</span>
          <button
            type="button"
            role="switch"
            aria-label="自定义壁纸"
            :aria-checked="settings.theme.wallpaper.enabled"
            class="bui-toggle"
            :class="{ 'is-on': settings.theme.wallpaper.enabled }"
            @click="toggleWallpaperEnabled"
          />
        </div>

        <div v-if="settings.theme.wallpaper.enabled" class="bui-custom-color-box">
          <div class="bui-custom-row">
            <input
              v-model="wallpaperUrlDraft"
              type="text"
              class="bui-hex-input"
              :class="{ 'is-invalid': wallpaperUrlInvalid }"
              placeholder="输入壁纸 https:// 图片地址"
              @change="commitWallpaperUrl"
              @keydown.enter.prevent="commitWallpaperUrl"
            />
            <button type="button" class="bui-save-btn" @click="commitWallpaperUrl">应用</button>
          </div>
          <div v-if="wallpaperError" class="bui-row-sub" style="color: #ef4444">
            {{ wallpaperError }}
          </div>
          <div class="bui-custom-row" style="justify-content: space-between">
            <label class="bui-chip" style="cursor: pointer">
              <BuiIcon name="upload" :size="13" />
              <span>上传本地图片</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                style="display: none"
                @change="onLocalWallpaperFile"
              />
            </label>
            <button type="button" class="bui-text-btn" @click="removeWallpaper">清除壁纸</button>
          </div>
          <label class="bui-slider-row">
            <span>壁纸模糊度：{{ settings.theme.wallpaper.blurPx }}px</span>
            <input
              type="range"
              min="0"
              max="32"
              step="1"
              :value="settings.theme.wallpaper.blurPx"
              @input="onWallpaperBlur"
              @change="flushLiveSettings"
            />
          </label>
          <label class="bui-slider-row">
            <span>遮罩浓度：{{ Math.round(settings.theme.wallpaper.dimOpacity * 100) }}%</span>
            <input
              type="range"
              min="0"
              max="0.85"
              step="0.05"
              :value="settings.theme.wallpaper.dimOpacity"
              @input="onWallpaperDim"
              @change="flushLiveSettings"
            />
          </label>
        </div>
      </section>

      <!-- 4. Navigation & Per-Page Kill Switch -->
      <section class="bui-section">
        <div class="bui-section-label">导航习惯与单页独立开关</div>
        <div class="bui-row-switch">
          <span>新标签页打开搜索与视频</span>
          <button
            type="button"
            role="switch"
            aria-label="新标签页打开搜索与视频"
            :aria-checked="settings.navigation.openVideoInNewTab"
            class="bui-toggle"
            :class="{ 'is-on': settings.navigation.openVideoInNewTab }"
            @click="toggleNavFlag('openVideoInNewTab')"
          />
        </div>
        <div class="bui-row-switch">
          <span>向下滚动自动收起顶部胶囊</span>
          <button
            type="button"
            role="switch"
            aria-label="向下滚动自动收起顶部胶囊"
            :aria-checked="settings.navigation.autoHideOnScroll"
            class="bui-toggle"
            :class="{ 'is-on': settings.navigation.autoHideOnScroll }"
            @click="toggleNavFlag('autoHideOnScroll')"
          />
        </div>
        <div class="bui-row-switch">
          <span>搜索下拉显示 B 站热搜词</span>
          <button
            type="button"
            role="switch"
            aria-label="搜索下拉显示 B 站热搜词"
            :aria-checked="settings.navigation.showSearchHotwords"
            class="bui-toggle"
            :class="{ 'is-on': settings.navigation.showSearchHotwords }"
            @click="toggleNavFlag('showSearchHotwords')"
          />
        </div>
        <div class="bui-row-switch">
          <span>首页视频悬停自动预览播放</span>
          <button
            type="button"
            role="switch"
            aria-label="首页视频悬停自动预览播放"
            :aria-checked="settings.features.homeHoverPreview"
            class="bui-toggle"
            :class="{ 'is-on': settings.features.homeHoverPreview }"
            @click="toggleHomeHoverPreview"
          />
        </div>
        <div class="bui-row-switch">
          <span>播放页默认自动宽屏</span>
          <button
            type="button"
            role="switch"
            aria-label="播放页默认自动宽屏"
            :aria-checked="settings.features.videoAutoWidescreen"
            class="bui-toggle"
            :class="{ 'is-on': settings.features.videoAutoWidescreen }"
            @click="toggleVideoAutoWidescreen"
          />
        </div>

        <div class="bui-row-sub">关闭任一页面后将 100% 回退原生 B 站（可从浏览器工具栏扩展图标重新开启）</div>
        <div class="bui-page-grid">
          <div v-for="[pageId, label] in pageEntries" :key="pageId" class="bui-page-card">
            <span>{{ label }}</span>
            <button
              type="button"
              role="switch"
              :aria-label="`开关 ${label}`"
              :aria-checked="settings.pageToggles[pageId]"
              class="bui-toggle"
              :class="{ 'is-on': settings.pageToggles[pageId] }"
              @click="togglePage(pageId)"
            />
          </div>
        </div>
      </section>
    </div>
  </aside>
</template>
