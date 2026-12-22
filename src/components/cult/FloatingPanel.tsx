import { AnimatePresence, motion } from 'motion/react';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface FloatingPanelProps {
  open: boolean;
  onClose?: () => void;
  ariaLabel?: string;
  backdrop?: boolean;
  transformOrigin?: string;
  className?: string;
  style?: CSSProperties;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children: ReactNode;
}

/**
 * Cult UI FloatingPanel:
 * Spatial-morphing floating panel rendered strictly inside the active ShadowRoot
 * (zero document.body portals), with spring scale/y entrance and optional backdrop + Escape close.
 */
export function FloatingPanel({
  open,
  onClose,
  ariaLabel,
  backdrop = false,
  transformOrigin = 'top right',
  className,
  style,
  onMouseEnter,
  onMouseLeave,
  children,
}: FloatingPanelProps) {
  useEffect(() => {
    if (!open || !onClose) return;
    const handleKeydown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeydown, true);
    return () => {
      window.removeEventListener('keydown', handleKeydown, true);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {backdrop && (
            <motion.div
              key="cult-fp-backdrop"
              initial={{ opacity: 0, pointerEvents: 'none' }}
              animate={{ opacity: 1, pointerEvents: 'auto' }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              transition={{ duration: 0.16 }}
              className="bui-drawer-backdrop"
              onClick={onClose}
            />
          )}
          <motion.aside
            key="cult-fp-surface"
            role={backdrop ? 'dialog' : undefined}
            aria-modal={backdrop ? true : undefined}
            aria-label={ariaLabel}
            initial={{ opacity: 0, scale: 0.94, y: -8, pointerEvents: 'none' }}
            animate={{ opacity: 1, scale: 1, y: 0, pointerEvents: 'auto' }}
            exit={{ opacity: 0, scale: 0.95, y: -6, pointerEvents: 'none' }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            style={{ transformOrigin, ...style }}
            className={cn(
              'cult-texture-surface-elevated rounded-[18px] text-[var(--bui-text-1)]',
              className,
            )}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
          >
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export interface CultSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Tactile spring toggle switch preserving ARIA role="switch" semantics.
 */
export function CultSwitch({
  checked,
  onToggle,
  ariaLabel,
  title,
  compact = false,
  className,
}: CultSwitchProps) {
  const width = compact ? 36 : 40;
  const height = compact ? 20 : 22;
  const thumb = compact ? 16 : 18;
  const travel = width - thumb - 4;

  return (
    <button
      type="button"
      role="switch"
      aria-label={ariaLabel}
      aria-checked={checked}
      title={title}
      onClick={onToggle}
      className={cn(
        'relative shrink-0 cursor-pointer rounded-full border-0 p-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--bui-accent)] focus-visible:outline-offset-2',
        checked ? 'bg-[var(--bui-accent)] is-on' : 'bg-[rgba(128,128,128,0.3)]',
        className,
      )}
      style={{
        width,
        height,
        boxShadow: checked
          ? 'inset 0 1px 0 rgba(255,255,255,0.28)'
          : 'inset 0 1px 2px rgba(15,23,42,0.14)',
      }}
    >
      <motion.span
        aria-hidden="true"
        animate={{ x: checked ? travel : 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className="block rounded-full bg-white"
        style={{
          position: 'absolute',
          top: 2,
          left: 2,
          width: thumb,
          height: thumb,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.24)',
        }}
      />
    </button>
  );
}
