import { motion, type HTMLMotionProps } from 'motion/react';
import { forwardRef, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export type TextureButtonVariant = 'accent' | 'glass' | 'secondary' | 'ghost' | 'icon';
export type TextureButtonSize = 'sm' | 'md' | 'pill' | 'fab';

export interface TextureButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: TextureButtonVariant;
  size?: TextureButtonSize;
  active?: boolean;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<TextureButtonVariant, string> = {
  accent:
    'cult-accent-pill border border-transparent font-semibold hover:bg-[var(--bui-accent-hover)]',
  glass:
    'cult-texture-surface-elevated text-[var(--bui-text-1)] font-semibold hover:bg-[var(--bui-accent)] hover:text-[var(--bui-accent-fg)] hover:border-transparent',
  secondary:
    'border border-[var(--bui-divider)] bg-[var(--bui-btn-secondary-bg)] text-[var(--bui-text-2)] font-medium hover:text-[var(--bui-accent)] hover:border-[var(--bui-accent-border)] hover:bg-[var(--bui-accent-soft)]',
  ghost:
    'border border-transparent bg-transparent text-[var(--bui-text-2)] font-medium hover:bg-[rgba(128,128,128,0.12)] hover:text-[var(--bui-text-1)]',
  icon:
    'cult-texture-surface-elevated text-[var(--bui-text-1)] hover:bg-[var(--bui-accent)] hover:text-[var(--bui-accent-fg)] hover:border-transparent',
};

const SIZE_CLASSES: Record<TextureButtonSize, string> = {
  sm: 'h-[30px] px-[11px] rounded-[10px] text-[12px]',
  md: 'h-[32px] px-[13px] rounded-[10px] text-[12.5px]',
  pill: 'h-[34px] px-[14px] rounded-full text-[12.5px]',
  fab: 'w-[36px] h-[36px] p-0 rounded-[12px]',
};

export const TextureButton = forwardRef<HTMLButtonElement, TextureButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'pill',
      active = false,
      className,
      disabled,
      type = 'button',
      children,
      ...rest
    },
    ref,
  ) => {
    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={disabled}
        whileHover={disabled ? undefined : { y: -1 }}
        whileTap={disabled ? undefined : { scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={cn(
          'inline-flex items-center justify-center gap-[6px] cursor-pointer whitespace-nowrap select-none transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-[var(--bui-accent)] focus-visible:outline-offset-2 disabled:opacity-60 disabled:cursor-not-allowed',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          active &&
            'cult-accent-pill text-[var(--bui-accent-fg)] border-transparent font-semibold [-webkit-backdrop-filter:none] [backdrop-filter:none]',
          className,
        )}
        {...rest}
      >
        {children}
      </motion.button>
    );
  },
);

TextureButton.displayName = 'TextureButton';
