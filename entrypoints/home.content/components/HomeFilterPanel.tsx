import { motion } from 'motion/react';
import { useState } from 'react';
import BuiIcon from '../../../src/components/BuiIcon';
import { TextureButton, TextureCard } from '../../../src/components/cult';
import { updateSettings } from '../../../src/stores/settings';
import type { BiliUiSettings } from '../../../src/stores/settings-schema';

export interface HomeFilterPanelProps {
  filters: BiliUiSettings['features']['homeFilters'];
  dismissedCount: number;
  onClearDismissed: () => void;
}

export default function HomeFilterPanel({
  filters,
  dismissedCount,
  onClearDismissed,
}: HomeFilterPanelProps) {
  const [keywordDraft, setKeywordDraft] = useState('');
  const [upDraft, setUpDraft] = useState('');

  const updateMinViews = (valStr: string) => {
    const val = Math.max(0, Number(valStr) || 0);
    void updateSettings((d) => {
      d.features.homeFilters.minViews = val;
    });
  };

  const updateMinDuration = (valStr: string) => {
    const val = Math.max(0, Number(valStr) || 0);
    void updateSettings((d) => {
      d.features.homeFilters.minDurationSec = val;
    });
  };

  const addKeyword = () => {
    const clean = keywordDraft.trim();
    if (!clean) return;
    setKeywordDraft('');
    void updateSettings((d) => {
      if (!d.features.homeFilters.blockedKeywords.includes(clean)) {
        d.features.homeFilters.blockedKeywords.push(clean);
      }
    });
  };

  const removeKeyword = (kw: string) => {
    void updateSettings((d) => {
      d.features.homeFilters.blockedKeywords = d.features.homeFilters.blockedKeywords.filter(
        (k) => k !== kw,
      );
    });
  };

  const addBlockedUp = () => {
    const clean = upDraft.trim();
    if (!clean) return;
    setUpDraft('');
    void updateSettings((d) => {
      if (!d.features.homeFilters.blockedUpNames.includes(clean)) {
        d.features.homeFilters.blockedUpNames.push(clean);
      }
    });
  };

  const removeBlockedUp = (name: string) => {
    void updateSettings((d) => {
      d.features.homeFilters.blockedUpNames = d.features.homeFilters.blockedUpNames.filter(
        (u) => u !== name,
      );
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
    >
      <TextureCard
        variant="elevated"
        className="bui-filter-panel"
        aria-label="首页推荐流过滤规则"
      >
        <div className="bui-filter-col">
          <div className="bui-filter-label">基础阈值过滤</div>
          <div className="bui-input-row">
            <input
              type="number"
              min={0}
              step={1000}
              className="bui-input"
              defaultValue={filters.minViews}
              key={`views-${filters.minViews}`}
              placeholder="最低播放量"
              onBlur={(e) => updateMinViews(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  updateMinViews(e.currentTarget.value);
                }
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--bui-text-3)' }}>播放以上</span>
          </div>
          <div className="bui-input-row">
            <input
              type="number"
              min={0}
              step={30}
              className="bui-input"
              defaultValue={filters.minDurationSec}
              key={`dur-${filters.minDurationSec}`}
              placeholder="最短时长(秒)"
              onBlur={(e) => updateMinDuration(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  updateMinDuration(e.currentTarget.value);
                }
              }}
            />
            <span style={{ fontSize: 12, color: 'var(--bui-text-3)' }}>秒以上</span>
          </div>
        </div>

        <div className="bui-filter-col">
          <div className="bui-filter-label">屏蔽标题关键词</div>
          <div className="bui-input-row">
            <input
              value={keywordDraft}
              type="text"
              className="bui-input"
              placeholder="输入关键词按回车"
              onChange={(e) => setKeywordDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addKeyword();
                }
              }}
            />
            <TextureButton variant="accent" size="md" onClick={addKeyword}>
              添加
            </TextureButton>
          </div>
          {filters.blockedKeywords.length > 0 && (
            <div className="bui-tag-list">
              {filters.blockedKeywords.map((kw) => (
                <span key={kw} className="bui-tag">
                  <span>{kw}</span>
                  <button
                    type="button"
                    className="bui-tag-remove"
                    title="移除"
                    onClick={() => removeKeyword(kw)}
                  >
                    <BuiIcon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bui-filter-col">
          <div className="bui-filter-label">屏蔽 UP 主 &amp; 本地隐藏</div>
          <div className="bui-input-row">
            <input
              value={upDraft}
              type="text"
              className="bui-input"
              placeholder="输入 UP 主昵称"
              onChange={(e) => setUpDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addBlockedUp();
                }
              }}
            />
            <TextureButton
              variant="accent"
              size="md"
              onClick={addBlockedUp}
            >
              添加
            </TextureButton>
          </div>
          {filters.blockedUpNames.length > 0 && (
            <div className="bui-tag-list">
              {filters.blockedUpNames.map((up) => (
                <span key={up} className="bui-tag">
                  <span>{up}</span>
                  <button
                    type="button"
                    className="bui-tag-remove"
                    title="移除"
                    onClick={() => removeBlockedUp(up)}
                  >
                    <BuiIcon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          {dismissedCount > 0 && (
            <div style={{ marginTop: 2 }}>
              <button type="button" className="bui-ghost-btn" onClick={onClearDismissed}>
                <BuiIcon name="trash" size={13} />
                <span>清空已隐藏视频 ({dismissedCount})</span>
              </button>
            </div>
          )}
        </div>
      </TextureCard>
    </motion.div>
  );
}
