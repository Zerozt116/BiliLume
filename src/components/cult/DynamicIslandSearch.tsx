import { AnimatePresence, motion } from 'motion/react';
import type { FormEvent, RefObject } from 'react';
import { cn } from '../../utils/cn';
import BuiIcon from '../BuiIcon';

export interface DynamicIslandSearchProps {
  inputRef: RefObject<HTMLInputElement | null>;
  wrapRef?: RefObject<HTMLDivElement | null>;
  query: string;
  focused: boolean;
  suggestions: string[];
  history: string[];
  hotwords: string[];
  showHotwords: boolean;
  onQueryChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onSubmit: (termOverride?: string) => void;
  onClearHistory: () => void;
  className?: string;
}

/**
 * Cult UI Dynamic Island Search Capsule:
 * Single-layer frosted shell that smoothly expands downward when focused to reveal
 * suggestions, recent history chips, and optional Bilibili hotwords with zero nested blur.
 */
export function DynamicIslandSearch({
  inputRef,
  wrapRef,
  query,
  focused,
  suggestions,
  history,
  hotwords,
  showHotwords,
  onQueryChange,
  onFocus,
  onBlur,
  onSubmit,
  onClearHistory,
  className,
}: DynamicIslandSearchProps) {
  const hasHotwords = showHotwords && !query && hotwords.length > 0;
  const expanded = focused && (suggestions.length > 0 || history.length > 0 || hasHotwords);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <div ref={wrapRef} className={cn('bui-search-wrap', className)}>
      <motion.div
        className={cn(
          'cult-texture-surface absolute inset-x-0 top-0 overflow-hidden transition-[border-color,box-shadow,border-radius] duration-200',
          expanded ? 'rounded-[22px]' : 'rounded-full',
          focused && 'border-[var(--bui-accent-border)]',
        )}
        style={{
          boxShadow: focused
            ? '0 0 0 3px var(--bui-accent-soft), var(--bui-glass-shadow)'
            : 'var(--bui-glass-shadow)',
        }}
      >
        <form
          className="flex h-[40px] w-full items-center gap-[8px] pl-[15px] pr-[10px]"
          onSubmit={handleSubmit}
          onMouseDown={(e) => {
            if (
              e.target !== inputRef.current &&
              !(e.target instanceof Element && e.target.closest('button'))
            ) {
              e.preventDefault();
              inputRef.current?.focus();
            }
          }}
        >
          <span className="shrink-0 text-[var(--bui-text-3)]" aria-hidden="true">
            <BuiIcon name="search" size={15} />
          </span>
          <input
            ref={inputRef}
            value={query}
            type="text"
            className="bui-search-input flex-1 min-w-0 border-0 outline-none bg-transparent text-[var(--bui-text-1)] text-[13.5px] placeholder:text-[var(--bui-text-3)]"
            placeholder="搜索视频、番剧、UP 主..."
            autoComplete="off"
            onFocus={onFocus}
            onBlur={onBlur}
            onChange={(e) => onQueryChange(e.target.value)}
          />
          {!query ? (
            <span className="bui-kbd shrink-0 rounded-[6px] bg-[rgba(128,128,128,0.14)] px-[7px] py-[2px] text-[11px] text-[var(--bui-text-2)]">
              /
            </span>
          ) : (
            <motion.button
              key="submit"
              type="submit"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.12 }}
              onMouseDown={(e) => e.preventDefault()}
              className="cult-accent-pill bui-search-btn shrink-0 cursor-pointer rounded-full border-0 px-[12px] py-[5px] text-[12px] font-semibold hover:bg-[var(--bui-accent-hover)]"
            >
              搜索
            </motion.button>
          )}
        </form>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="island-body"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              className="overflow-hidden border-t border-[var(--bui-divider)]"
              onMouseDown={(e) => e.preventDefault()}
            >
              <div className="flex max-h-[min(68vh,440px)] flex-col gap-[10px] overflow-y-auto overscroll-contain p-[12px]">
                {suggestions.length > 0 && (
                  <div className="flex flex-col gap-[2px]">
                    <div className="bui-dropdown-title mb-[2px]">
                      <span>搜索建议</span>
                    </div>
                    {suggestions.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className="bui-suggest-item"
                        onClick={() => onSubmit(item)}
                      >
                        <BuiIcon name="search" size={14} />
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                )}

                {history.length > 0 && (
                  <div>
                    <div className="bui-dropdown-title mb-[6px]">
                      <span>最近搜索</span>
                      <button type="button" className="bui-text-btn" onClick={onClearHistory}>
                        清空
                      </button>
                    </div>
                    <div className="bui-chip-row">
                      {history.map((term) => (
                        <button
                          key={term}
                          type="button"
                          className="bui-chip"
                          onClick={() => onSubmit(term)}
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {hasHotwords && (
                  <div>
                    <div className="bui-dropdown-title mb-[6px]">
                      <span>B 站热搜</span>
                    </div>
                    <div className="bui-chip-row">
                      {hotwords.map((term) => (
                        <button
                          key={term}
                          type="button"
                          className="bui-chip"
                          onClick={() => onSubmit(term)}
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
