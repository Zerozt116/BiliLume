import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import BuiIcon, { type BuiIconName } from '../BuiIcon';

export interface DirectionAwareTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: BuiIconName;
  href?: string;
  count?: number;
}

export interface DirectionAwareTabsProps<T extends string = string> {
  tabs: ReadonlyArray<DirectionAwareTabItem<T>>;
  activeId: T | null;
  layoutId: string;
  onSelect?: (id: T, direction: 1 | -1) => void;
  ariaLabel?: string;
  className?: string;
  itemClassName?: string;
  activeItemClassName?: string;
  variant?: 'glass' | 'track' | 'bare';
  size?: 'sm' | 'md';
  leading?: ReactNode;
}

/**
 * Cult UI DirectionAwareTabs:
 * Tracks tab selection direction and glides the active OKLCH accent capsule
 * via motion layoutId spring physics. Supports both button tabs and navigation links.
 */
export function DirectionAwareTabs<T extends string = string>({
  tabs,
  activeId,
  layoutId,
  onSelect,
  ariaLabel,
  className,
  itemClassName,
  activeItemClassName,
  variant = 'glass',
  size = 'md',
  leading,
}: DirectionAwareTabsProps<T>) {
  const handleSelect = (id: T, nextIdx: number) => {
    const prevIdx = tabs.findIndex((t) => t.id === activeId);
    const dir: 1 | -1 = prevIdx === -1 || nextIdx >= prevIdx ? 1 : -1;
    onSelect?.(id, dir);
  };

  const isLinkMode = tabs.every((t) => Boolean(t.href));

  return (
    <LayoutGroup id={layoutId}>
      <div
        role={isLinkMode ? undefined : 'tablist'}
        aria-label={ariaLabel}
        className={cn(
          'relative inline-flex items-center gap-[4px] rounded-full',
          variant === 'glass' && 'cult-texture-surface p-[4px]',
          variant === 'track' && 'cult-pill-track rounded-[12px] p-[3px]',
          className,
        )}
      >
        {leading}
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeId;
          const pillRadius = variant === 'track' ? 'rounded-[9px]' : 'rounded-full';
          const baseItemClass = cn(
            'relative z-[1] inline-flex items-center justify-center gap-[5px] border-0 bg-transparent cursor-pointer whitespace-nowrap select-none no-underline transition-colors duration-150',
            pillRadius,
            size === 'sm' ? 'px-[8px] py-[5px] text-[12px]' : 'px-[13px] py-[6px] text-[13px]',
            isActive
              ? cn('text-[var(--bui-accent-fg)] font-semibold is-active', activeItemClassName)
              : 'text-[var(--bui-text-2)] font-medium hover:text-[var(--bui-text-1)]',
            itemClassName,
          );

          const inner = (
            <>
              {isActive && (
                <motion.span
                  layoutId={`${layoutId}-active-pill`}
                  transition={{ type: 'spring', stiffness: 440, damping: 34, mass: 0.8 }}
                  className={cn('cult-accent-pill absolute inset-0 -z-[1]', pillRadius)}
                  aria-hidden="true"
                />
              )}
              {tab.icon && <BuiIcon name={tab.icon} size={size === 'sm' ? 13 : 14} />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="text-[11px] opacity-80">{tab.count}</span>
              )}
            </>
          );

          if (tab.href) {
            return (
              <a
                key={tab.id}
                href={tab.href}
                className={baseItemClass}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelect(tab.id, idx)}
              >
                {inner}
              </a>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={baseItemClass}
              onClick={() => handleSelect(tab.id, idx)}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

export interface DirectionAwarePanelProps {
  activeKey: string;
  direction: 1 | -1;
  className?: string;
  children: ReactNode;
}

export function DirectionAwarePanel({
  activeKey,
  direction,
  className,
  children,
}: DirectionAwarePanelProps) {
  return (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.div
        key={activeKey}
        custom={direction}
        initial={{ opacity: 0, x: direction * 14 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: direction * -14 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
