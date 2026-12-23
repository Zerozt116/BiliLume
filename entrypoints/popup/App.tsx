import { useEffect, useMemo, useState, type ChangeEvent, type CSSProperties } from 'react';
import { PAGE_LABELS, type PageId } from '../../src/adapters/registry';
import BuiLogo from '../../src/components/BuiLogo';
import {
  CultSwitch,
  DirectionAwareTabs,
  TextureCard,
  type DirectionAwareTabItem,
} from '../../src/components/cult';
import {
  flushLiveSettings,
  updateSettings,
  updateSettingsLive,
  useSettings,
} from '../../src/stores/settings';
import { normalizeHex, type PresetId, type ThemeMode } from '../../src/stores/settings-schema';
import { PRESET_THEMES } from '../../src/theme/presets';
import { deriveThemePalette, resolveColorMode, resolveSeedHex } from '../../src/theme/tokens';

const MODE_TABS: ReadonlyArray<DirectionAwareTabItem<ThemeMode>> = [
  { id: 'light', label: '浅色', icon: 'sun' },
  { id: 'dark', label: '深色', icon: 'moon' },
  { id: 'system', label: '跟随系统', icon: 'monitor' },
];

const PAGE_ENTRIES = Object.entries(PAGE_LABELS) as Array<[PageId, string]>;

export default function PopupApp() {
  const { settings } = useSettings();
  const [hexDraft, setHexDraft] = useState(settings.theme.customAccentHex);
  const [hexFocused, setHexFocused] = useState(false);
  const [hexInvalid, setHexInvalid] = useState(false);
  const [systemDark, setSystemDark] = useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!hexFocused) {
      setHexDraft(settings.theme.customAccentHex);
      setHexInvalid(false);
    }
  }, [settings.theme.customAccentHex, hexFocused]);

  const resolvedMode = resolveColorMode(settings.theme.mode, systemDark);

  const popupStyleVars = useMemo(() => {
    const seed = resolveSeedHex(settings.theme);
    return deriveThemePalette(seed, resolvedMode, {
      ambientFollowAccent: settings.theme.ambientFollowAccent,
      glassBlurLevel: settings.theme.glassBlurLevel,
    }).vars as CSSProperties;
  }, [settings.theme, resolvedMode]);

  useEffect(() => {
    const prevColorScheme = document.documentElement.style.colorScheme;
    const prevBg = document.body.style.background;
    const prevColor = document.body.style.color;
    document.documentElement.style.colorScheme = resolvedMode;
    document.body.style.background = String(
      popupStyleVars['--bui-bg-canvas' as keyof CSSProperties] ?? '',
    );
    document.body.style.color = String(popupStyleVars['--bui-text-1' as keyof CSSProperties] ?? '');
    return () => {
      document.documentElement.style.colorScheme = prevColorScheme;
      document.body.style.background = prevBg;
      document.body.style.color = prevColor;
    };
  }, [resolvedMode, popupStyleVars]);

  const toggleMaster = () => {
    void updateSettings((d) => {
      d.enabled = !d.enabled;
    });
  };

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

  const onColorChange = (e: ChangeEvent<HTMLInputElement>) => {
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
      if (isBlur) {
        setHexDraft(settings.theme.customAccentHex);
        setHexInvalid(false);
      } else {
        setHexInvalid(hexDraft.trim().length > 0);
      }
      return;
    }
    setHexDraft(normalized);
    setHexInvalid(false);
    void updateSettings((d) => {
      d.theme.colorSource = 'custom';
      d.theme.customAccentHex = normalized;
    });
  };

  const togglePage = (id: PageId) => {
    void updateSettings((d) => {
      d.pageToggles[id] = !d.pageToggles[id];
    });
  };

  return (
    <div className="popup-wrap" style={popupStyleVars}>
      <div className="popup-head">
        <div className="popup-brand">
          <BuiLogo size={26} variant="badge" />
          <span>BiliLume</span>
        </div>
        <CultSwitch
          compact
          checked={settings.enabled}
          ariaLabel="全局启用或关闭 BiliLume"
          title="全局启用 / 关闭 BiliLume"
          onToggle={toggleMaster}
        />
      </div>

      <TextureCard variant="elevated" className="popup-card">
        <div className="popup-label">外观与主题色（预设 + 自定义）</div>
        <DirectionAwareTabs
          tabs={MODE_TABS}
          activeId={settings.theme.mode}
          layoutId="bui-popup-mode"
          variant="track"
          size="sm"
          className="grid w-full grid-cols-3"
          itemClassName="w-full"
          onSelect={(id) => setMode(id)}
        />

        <div className="popup-swatches">
          {PRESET_THEMES.map((p) => {
            const active = settings.theme.colorSource === 'preset' && settings.theme.presetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`popup-dot${active ? ' is-active' : ''}`}
                style={{ background: p.hex }}
                title={p.name}
                aria-label={p.name}
                onClick={() => selectPreset(p.id)}
              />
            );
          })}
        </div>

        <div className="popup-custom-row">
          <input
            type="color"
            className="popup-color-input"
            value={settings.theme.customAccentHex}
            title="自定义主题色"
            onChange={onColorChange}
            onBlur={() => {
              void flushLiveSettings();
            }}
          />
          <input
            value={hexDraft}
            type="text"
            className={`popup-hex${hexInvalid ? ' is-invalid' : ''}`}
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
        </div>
      </TextureCard>

      <TextureCard variant="elevated" className="popup-card">
        <div className="popup-label">单页开关（关闭即 100% 回退原生）</div>
        <div className="popup-pages">
          {PAGE_ENTRIES.map(([pageId, label]) => (
            <div key={pageId} className="popup-page-item">
              <span>{label}</span>
              <CultSwitch
                compact
                checked={settings.pageToggles[pageId]}
                ariaLabel={`开关 ${label}`}
                onToggle={() => togglePage(pageId)}
              />
            </div>
          ))}
        </div>
      </TextureCard>
    </div>
  );
}
