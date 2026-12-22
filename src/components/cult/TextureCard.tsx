import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface TextureCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'elevated' | 'inner';
  children: ReactNode;
}

export function TextureCard({
  variant = 'glass',
  className,
  children,
  ...rest
}: TextureCardProps) {
  return (
    <div
      className={cn(
        'rounded-[18px] text-[var(--bui-text-1)]',
        variant === 'glass' && 'cult-texture-surface',
        variant === 'elevated' && 'cult-texture-surface-elevated',
        variant === 'inner' && 'cult-texture-inner rounded-[14px]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function TextureCardHeader({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 px-[18px] py-[14px] border-b border-[var(--bui-divider)]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function TextureCardContent({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('px-[18px] py-[14px]', className)} {...rest}>
      {children}
    </div>
  );
}

export function TextureCardFooter({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 px-[18px] py-[12px] border-t border-[var(--bui-divider)]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function TextureSeparator({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('w-full border-t border-[var(--bui-divider)]', className)}
      style={{ boxShadow: '0 1px 0 rgba(255, 255, 255, 0.14)' }}
    />
  );
}
