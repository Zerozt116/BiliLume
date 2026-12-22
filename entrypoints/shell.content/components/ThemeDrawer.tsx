import { motion } from 'motion/react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { PAGE_LABELS, type PageId } from '../../../src/adapters/registry';
import BuiIcon from '../../../src/components/BuiIcon';
import BuiLogo from '../../../src/components/BuiLogo';
import {
  CultSwitch,
  DirectionAwareTabs,
  FloatingPanel,
  TextureCard,
  type DirectionAwareTabItem,
} from '../../../src/components/cult';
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

export interface ThemeDrawerProps {
  settings: BiliUiSettings;
  open: boolean;
  onClose: () => void;
}

const MODE_TABS: ReadonlyArray<DirectionAwareTabItem<ThemeMode>> = [
  { id: 'light', label: '浅色', icon: 'sun' },
  { id: 'dark', label: '深色', icon: 'moon' },
  { id: 'system', label: '跟随系统', icon: 'monitor' },
];

const BLUR_TABS: ReadonlyArray<DirectionAwareTabItem<GlassBlurLevel>> = [
  { id: 'standard', label: '标准 16px' },
  { id: 'lite', label: '轻量 8px' },
  { id: 'off', label: '无模糊 120Hz' },
];

const PAGE_ENTRIES = Object.entries(PAGE_LABELS) as Array<[PageId, string]>;

export default function ThemeDrawer({ settings, open, onClose }: ThemeDrawerProps) {
  const [hexDraft, setHexDraft] = useState(settings.theme.customAccentHex);
  const [hexFocused, setHexFocused] = useState(false);
  const [hexInvalid, setHexInvalid] = useState(false);
  const [wallpaperUrlDraft, setWallpaperUrlDraft] = useState(
    settings.theme.wallpaper.source === 'url' ? settings.theme.wallpaper.url : '',
  );
  const [wallpaperUrlInvalid, setWallpaperUrlInvalid] = useState(false);
  const [wallpaperError, setWallpaperError] = useState('');

  useEffect(() => {
    if (!hexFocused) {
      setHexDraft(settings.theme.customAccentHex);
      setHexInvalid(false);
    }
  }, [settings.theme.customAccentHex, hexFocused]);

  useEffect(() => {
    setWallpaperUrlDraft(
      settings.theme.wallpaper.source === 'url' ? settings.theme.wallpaper.url : '',
    );
  }, [settings.theme.wallpaper.source, settings.theme.wallpaper.url]);

  const setMode = (mode: ThemeMode) => {
    void updateSettings((d) => {
      d.theme.mode = mode;
    });
  };

  const selectPreset = (id: PresetId) => {
    void updateSettings((d) => {
      d.theme.colorSource = 'preset';
      d.theme.presetId = id;
    });
  };

  const onNativeColorChange = (e: ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeHex(e.target.value);
    if (!normalized) return;
    setHexDraft(normalized);
    setHexInvalid(false);
    updateSettingsLive((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = normalized;
    });
  };

  const onHexChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHexDraft(val);
    const raw = val.trim();
    if (/^(?:#)?[0-9a-fA-F]{6}$/.test(raw)) {
      const normalized = normalizeHex(raw);
      if (!normalized) return;
      setHexInvalid(false);
      void updateSettings((d) => {
        d.theme.colorSource = 'custom';
        d.theme.customAccentHex = normalized;
      });
      return;
    }
    setHexInvalid(raw.length > 0 && !/^(?:#)?[0-9a-fA-F]{0,6}$/.test(raw));
  };

  const commitHexInput = (isBlur = false) => {
    if (isBlur) setHexFocused(false);
    const normalized = normalizeHex(hexDraft);
    if (!normalized) {
      setHexInvalid(hexDraft.trim().length > 0);
      return;
    }
    setHexDraft(normalized);
    setHexInvalid(false);
    void updateSettings((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = normalized;
    });
  };

  const saveCurrentCustomColor = () => {
    const normalized = normalizeHex(hexDraft);
    if (!normalized) {
      setHexInvalid(true);
      return;
    }
    void updateSettings((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = normalized;
      d.theme.savedCustomColors = pushSavedCustomColor(d.theme.savedCustomColors, normalized);
    });
  };

  const applySavedColor = (hex: string) => {
    setHexDraft(hex);
    setHexInvalid(false);
    void updateSettings((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = hex;
    });
  };

  const removeSavedColor = (hex: string) => {
    void updateSettings((d) => {
      d.theme.savedCustomColors = d.theme.savedCustomColors.filter((c) => c !== hex);
    });
  };

  const setBlurLevel = (level: GlassBlurLevel) => {
    void updateSettings((d) => {
      d.theme.glassBlurLevel = level;
    });
  };

  const toggleAmbientFollow = () => {
    void updateSettings((d) => {
      d.theme.ambientFollowAccent = !d.theme.ambientFollowAccent;
    });
  };

  const toggleWallpaperEnabled = () => {
    void updateSettings((d) => {
      d.theme.wallpaper.enabled = !d.theme.wallpaper.enabled;
      if (d.theme.wallpaper.enabled && d.theme.wallpaper.source === 'none') {
        d.theme.wallpaper.source = 'url';
      }
    });
  };

  const commitWallpaperUrl = async () => {
    const url = wallpaperUrlDraft.trim();
    if (!url) {
      setWallpaperUrlInvalid(false);
      setWallpaperError('');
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
      setWallpaperUrlInvalid(true);
      setWallpaperError('请输入有效的 https:// 图片地址');
      return;
    }

    setWallpaperUrlInvalid(false);
    setWallpaperError('');
    setWallpaperUrlDraft(parsed.href);
    await clearLocalWallpaper();
    await updateSettings((d) => {
      d.theme.wallpaper.source = 'url';
      d.theme.wallpaper.url = parsed.href;
      d.theme.wallpaper.enabled = true;
    });
  };

  const onLocalWallpaperFile = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file.type) || file.size > 10 * 1024 * 1024) {
      setWallpaperError('仅支持 PNG / JPG / WebP / GIF / AVIF 图片（不超过 10MB）');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      input.value = '';
      if (typeof reader.result !== 'string') return;
      void saveLocalWallpaper(reader.result).then((ok) => {
        if (!ok) {
          setWallpaperError('图片数据格式无效，未能应用壁纸');
          return;
        }
        setWallpaperError('');
        setWallpaperUrlInvalid(false);
        return updateSettings((d) => {
          d.theme.wallpaper.enabled = true;
          d.theme.wallpaper.source = 'local';
          d.theme.wallpaper.url = 'bui-local:wallpaper';
        });
      });
    };
    reader.readAsDataURL(file);
  };

  const removeWallpaper = () => {
    setWallpaperUrlDraft('');
    setWallpaperUrlInvalid(false);
    setWallpaperError('');
    void clearLocalWallpaper().then(() =>
      updateSettings((d) => {
        d.theme.wallpaper.enabled = false;
        d.theme.wallpaper.source = 'none';
        d.theme.wallpaper.url = '';
      }),
    );
  };

  const togglePage = (pageId: PageId) => {
    void updateSettings((d) => {
      d.pageToggles[pageId] = !d.pageToggles[pageId];
    });
  };

  const toggleNavFlag = (key: 'openVideoInNewTab' | 'autoHideOnScroll' | 'showSearchHotwords') => {
    void updateSettings((d) => {
      d.navigation[key] = !d.navigation[key];
    });
  };

  return (
    <FloatingPanel
      open={open}
      onClose={onClose}
      backdrop
      ariaLabel="BiliLume 外观与主题色设置"
      transformOrigin="top right"
      className="bui-drawer"
    >
      <div className="bui-drawer-head">
        <span className="bui-drawer-title">
          <BuiLogo size={20} variant="badge" />
          <span>BiliLume 外观与主题色</span>
        </span>
        <button type="button" className="bui-icon-btn" title="关闭" onClick={onClose}>
          <BuiIcon name="close" size={16} />
        </button>
      </div>

      <motion.div className="bui-drawer-body" layoutScroll>
        {/* 1. Theme Mode */}
        <section className="bui-section">
          <div className="bui-section-label">外观模式</div>
          <DirectionAwareTabs
            tabs={MODE_TABS}
            activeId={settings.theme.mode}
            layoutId="bui-drawer-mode"
            variant="track"
            size="sm"
            className="grid w-full grid-cols-3"
            itemClassName="w-full"
            onSelect={(id) => setMode(id)}
          />
        </section>

        {/* 2. Preset + Custom Theme Color */}
        <section className="bui-section">
          <div className="bui-section-label">预设主题色</div>
          <div className="bui-preset-grid">
            {PRESET_THEMES.map((preset) => {
              const active =
                settings.theme.colorSource === 'preset' && settings.theme.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`bui-preset-btn${active ? ' is-active' : ''}`}
                  onClick={() => selectPreset(preset.id)}
                >
                  <span className="bui-swatch-dot" style={{ background: preset.hex }} />
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>

          <div className="bui-section-label" style={{ marginTop: 4 }}>
            自定义主题色（OKLCH 自动对比度保护）
          </div>
          <TextureCard variant="inner" className="bui-custom-color-box">
            <div className="bui-custom-row">
              <input
                type="color"
                className="bui-color-native"
                value={settings.theme.customAccentHex}
                title="选择自定义主题色"
                onChange={onNativeColorChange}
                onBlur={() => {
                  void flushLiveSettings();
                }}
              />
              <input
                value={hexDraft}
                type="text"
                className={`bui-hex-input${hexInvalid ? ' is-invalid' : ''}`}
                placeholder="#FB7299"
                maxLength={7}
                onFocus={() => setHexFocused(true)}
                onChange={onHexChange}
                onBlur={() => commitHexInput(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitHexInput(false);
                  }
                }}
              />
              <button type="button" className="bui-save-btn" onClick={saveCurrentCustomColor}>
                保存
              </button>
            </div>
            {settings.theme.savedCustomColors.length > 0 && (
              <div className="bui-saved-swatches">
                <span className="bui-row-sub">已存：</span>
                {settings.theme.savedCustomColors.map((hex) => {
                  const active =
                    settings.theme.colorSource === 'custom' &&
                    settings.theme.customAccentHex === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      className={`bui-saved-chip${active ? ' is-active' : ''}`}
                      style={{ background: hex }}
                      title={`${hex}（点击应用 / 右键或 Delete 删除）`}
                      aria-label={`应用已保存主题色 ${hex}`}
                      onClick={() => applySavedColor(hex)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        removeSavedColor(hex);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Delete' || e.key === 'Backspace') {
                          e.preventDefault();
                          removeSavedColor(hex);
                        }
                      }}
                    />
                  );
                })}
              </div>
            )}
          </TextureCard>
        </section>

        {/* 3. Ambient & Glass Feel */}
        <section className="bui-section">
          <div className="bui-section-label">毛玻璃与背景氛围</div>
          <div className="bui-row-switch">
            <div>
              <div>背景雾光跟随主题色</div>
              <div className="bui-row-sub">关闭后保持纯净中性底色</div>
            </div>
            <CultSwitch
              checked={settings.theme.ambientFollowAccent}
              ariaLabel="背景雾光跟随主题色"
              onToggle={toggleAmbientFollow}
            />
          </div>

          <DirectionAwareTabs
            tabs={BLUR_TABS}
            activeId={settings.theme.glassBlurLevel}
            layoutId="bui-drawer-blur"
            variant="track"
            size="sm"
            className="grid w-full grid-cols-3"
            itemClassName="w-full"
            onSelect={(id) => setBlurLevel(id)}
          />

          <div className="bui-row-switch" style={{ marginTop: 4 }}>
            <span>自定义壁纸</span>
            <CultSwitch
              checked={settings.theme.wallpaper.enabled}
              ariaLabel="自定义壁纸"
              onToggle={toggleWallpaperEnabled}
            />
          </div>

          {settings.theme.wallpaper.enabled && (
            <TextureCard variant="inner" className="bui-custom-color-box">
              <div className="bui-custom-row">
                <input
                  value={wallpaperUrlDraft}
                  type="text"
                  className={`bui-hex-input${wallpaperUrlInvalid ? ' is-invalid' : ''}`}
                  placeholder="输入壁纸 https:// 图片地址"
                  onChange={(e) => setWallpaperUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void commitWallpaperUrl();
                    }
                  }}
                />
                <button
                  type="button"
                  className="bui-save-btn"
                  onClick={() => {
                    void commitWallpaperUrl();
                  }}
                >
                  应用
                </button>
              </div>
              {wallpaperError && (
                <div className="bui-row-sub" style={{ color: '#ef4444' }}>
                  {wallpaperError}
                </div>
              )}
              <div className="bui-custom-row" style={{ justifyContent: 'space-between' }}>
                <label className="bui-chip" style={{ cursor: 'pointer' }}>
                  <BuiIcon name="upload" size={13} />
                  <span>上传本地图片</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    style={{ display: 'none' }}
                    onChange={onLocalWallpaperFile}
                  />
                </label>
                <button type="button" className="bui-text-btn" onClick={removeWallpaper}>
                  清除壁纸
                </button>
              </div>
              <label className="bui-slider-row">
                <span>壁纸模糊度：{settings.theme.wallpaper.blurPx}px</span>
                <input
                  type="range"
                  min={0}
                  max={32}
                  step={1}
                  value={settings.theme.wallpaper.blurPx}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateSettingsLive((d) => {
                      d.theme.wallpaper.blurPx = val;
                    });
                  }}
                  onPointerUp={() => {
                    void flushLiveSettings();
                  }}
                  onMouseUp={() => {
                    void flushLiveSettings();
                  }}
                  onBlur={() => {
                    void flushLiveSettings();
                  }}
                />
              </label>
              <label className="bui-slider-row">
                <span>遮罩浓度：{Math.round(settings.theme.wallpaper.dimOpacity * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={settings.theme.wallpaper.dimOpacity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateSettingsLive((d) => {
                      d.theme.wallpaper.dimOpacity = val;
                    });
                  }}
                  onPointerUp={() => {
                    void flushLiveSettings();
                  }}
                  onMouseUp={() => {
                    void flushLiveSettings();
                  }}
                  onBlur={() => {
                    void flushLiveSettings();
                  }}
                />
              </label>
            </TextureCard>
          )}
        </section>

        {/* 4. Navigation & Per-Page Kill Switch */}
        <section className="bui-section">
          <div className="bui-section-label">导航习惯与单页独立开关</div>
          <div className="bui-row-switch">
            <span>新标签页打开搜索与视频</span>
            <CultSwitch
              checked={settings.navigation.openVideoInNewTab}
              ariaLabel="新标签页打开搜索与视频"
              onToggle={() => toggleNavFlag('openVideoInNewTab')}
            />
          </div>
          <div className="bui-row-switch">
            <span>向下滚动自动收起顶部胶囊</span>
            <CultSwitch
              checked={settings.navigation.autoHideOnScroll}
              ariaLabel="向下滚动自动收起顶部胶囊"
              onToggle={() => toggleNavFlag('autoHideOnScroll')}
            />
          </div>
          <div className="bui-row-switch">
            <span>搜索下拉显示 B 站热搜词</span>
            <CultSwitch
              checked={settings.navigation.showSearchHotwords}
              ariaLabel="搜索下拉显示 B 站热搜词"
              onToggle={() => toggleNavFlag('showSearchHotwords')}
            />
          </div>
          <div className="bui-row-switch">
            <span>首页视频悬停自动预览播放</span>
            <CultSwitch
              checked={settings.features.homeHoverPreview}
              ariaLabel="首页视频悬停自动预览播放"
              onToggle={() => {
                void updateSettings((d) => {
                  d.features.homeHoverPreview = !d.features.homeHoverPreview;
                });
              }}
            />
          </div>
          <div className="bui-row-switch">
            <span>播放页默认自动宽屏</span>
            <CultSwitch
              checked={settings.features.videoAutoWidescreen}
              ariaLabel="播放页默认自动宽屏"
              onToggle={() => {
                void updateSettings((d) => {
                  d.features.videoAutoWidescreen = !d.features.videoAutoWidescreen;
                });
              }}
            />
          </div>

          <div className="bui-row-sub">
            关闭任一页面后将 100% 回退原生 B 站（可从浏览器工具栏扩展图标重新开启）
          </div>
          <div className="bui-page-grid">
            {PAGE_ENTRIES.map(([pageId, label]) => (
              <div key={pageId} className="bui-page-card">
                <span>{label}</span>
                <CultSwitch
                  checked={settings.pageToggles[pageId]}
                  ariaLabel={`开关 ${label}`}
                  onToggle={() => togglePage(pageId)}
                />
              </div>
            ))}
          </div>
        </section>
      </motion.div>
    </FloatingPanel>
  );
}
