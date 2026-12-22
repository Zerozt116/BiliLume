import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface MinimalCardProps extends HTMLAttributes<HTMLElement> {
  muted?: boolean;
  children: ReactNode;
}

/**
 * Cult UI MinimalCard adapted for 120Hz high-density video grids:
 * single-layer frosted glass, double-rim specular border, recessed media frame,
 * and content-visibility: auto for smooth scrolling.
 */
export function MinimalCard({ muted = false, className, children, ...rest }: MinimalCardProps) {
  return (
    <article
      className={cn(
        'cult-texture-surface group flex flex-col gap-[9px] rounded-[18px] p-[8px] transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[3px] hover:border-[var(--bui-accent-border)]',
        muted && 'opacity-72',
        className,
      )}
      style={{
        contentVisibility: 'auto',
        containIntrinsicSize: '0 272px',
        ...rest.style,
      }}
      {...rest}
    >
      {children}
    </article>
  );
}

export function MinimalCardMedia({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'relative w-full aspect-video rounded-[12px] overflow-hidden bg-[rgba(128,128,128,0.14)]',
        className,
      )}
      style={{
        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.14)',
        ...rest.style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function MinimalCardBody({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-1 flex-col gap-[7px] px-[4px] pb-[4px]', className)} {...rest}>
      {children}
    </div>
  );
}
