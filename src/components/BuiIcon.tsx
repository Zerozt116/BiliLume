import type { SVGProps } from 'react';

export type BuiIconName =
  | 'bili'
  | 'home'
  | 'moments'
  | 'library'
  | 'clock'
  | 'search'
  | 'bell'
  | 'palette'
  | 'user'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'close'
  | 'chevron-right'
  | 'upload'
  | 'trash'
  | 'refresh'
  | 'filter'
  | 'eye-off'
  | 'play'
  | 'danmaku'
  | 'check'
  | 'flame'
  | 'sparkles'
  | 'users'
  | 'film'
  | 'layout'
  | 'volume-2'
  | 'volume-x'
  | 'arrow-up';

export interface BuiIconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: BuiIconName;
  size?: number;
}

function renderIconGeometry(name: BuiIconName) {
  switch (name) {
    case 'bili':
      return (
        <>
          <path d="M8 3.5 10.5 6.5" />
          <path d="M16 3.5 13.5 6.5" />
          <rect x="3" y="6.5" width="18" height="13.5" rx="3.5" />
          <path d="M8.5 11.5v2" />
          <path d="M15.5 11.5v2" />
        </>
      );
    case 'home':
      return (
        <>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
        </>
      );
    case 'moments':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" />
        </>
      );
    case 'library':
      return <path d="M5 4h14a1 1 0 0 1 1 1v15l-8-4.5L4 20V5a1 1 0 0 1 1-1Z" />;
    case 'clock':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7.5 12 12 15 14" />
        </>
      );
    case 'search':
      return (
        <>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.8-3.8" />
        </>
      );
    case 'bell':
      return (
        <>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5" />
          <path d="M10.3 20.5a2 2 0 0 0 3.4 0" />
        </>
      );
    case 'palette':
      return (
        <>
          <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 7.5 9 9 0 0 0 12 3Z" />
          <circle cx="7.5" cy="10.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="10.5" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="15" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
        </>
      );
    case 'user':
      return (
        <>
          <circle cx="12" cy="8.5" r="4" />
          <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
        </>
      );
    case 'sun':
      return (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2" />
          <path d="M12 19.5v2" />
          <path d="m4.9 4.9 1.4 1.4" />
          <path d="m17.7 17.7 1.4 1.4" />
          <path d="M2.5 12h2" />
          <path d="M19.5 12h2" />
          <path d="m4.9 19.1 1.4-1.4" />
          <path d="m17.7 6.3 1.4-1.4" />
        </>
      );
    case 'moon':
      return <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.5 6.5 0 0 0 11 11Z" />;
    case 'monitor':
      return (
        <>
          <rect x="3" y="4" width="18" height="12.5" rx="2" />
          <path d="M8.5 20h7" />
          <path d="M12 16.5V20" />
        </>
      );
    case 'close':
      return (
        <>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </>
      );
    case 'chevron-right':
      return <polyline points="9 6 15 12 9 18" />;
    case 'upload':
      return (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </>
      );
    case 'trash':
      return (
        <>
          <polyline points="3 6 5 6 21 6" />
          <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
          <path d="M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
        </>
      );
    case 'refresh':
      return (
        <>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <polyline points="21 3 21 9 15 9" />
        </>
      );
    case 'filter':
      return <path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />;
    case 'eye-off':
      return (
        <>
          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c5 0 9.2 3.1 10.5 8a10.9 10.9 0 0 1-3 4.8" />
          <path d="M6.6 6.6A10.9 10.9 0 0 0 1.5 12c1.3 4.9 5.5 8 10.5 8a10.5 10.5 0 0 0 4.8-1.2" />
          <line x1="3" y1="3" x2="21" y2="21" />
        </>
      );
    case 'play':
      return <path d="M7 5.5 19 12 7 18.5V5.5Z" />;
    case 'danmaku':
      return (
        <>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <line x1="7" y1="10" x2="13" y2="10" />
          <line x1="11" y1="14" x2="17" y2="14" />
        </>
      );
    case 'check':
      return <polyline points="20 6 9 17 4 12" />;
    case 'flame':
      return (
        <path d="M12 2.5c2 3.2 5.5 5.4 5.5 10a5.5 5.5 0 1 1-11 0c0-2.1.8-4 2.1-5.6.3 1.4 1.1 2.2 2 2.5-.3-2.5.4-4.8 1.4-6.9Z" />
      );
    case 'sparkles':
      return (
        <>
          <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
          <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />
        </>
      );
    case 'users':
      return (
        <>
          <circle cx="9" cy="8.5" r="3.5" />
          <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0" />
          <circle cx="17" cy="9.5" r="2.5" />
          <path d="M16.5 19.5h5a4.5 4.5 0 0 0-4.5-4.5" />
        </>
      );
    case 'film':
      return (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <line x1="7.5" y1="4" x2="7.5" y2="20" />
          <line x1="16.5" y1="4" x2="16.5" y2="20" />
          <line x1="3" y1="9" x2="7.5" y2="9" />
          <line x1="3" y1="15" x2="7.5" y2="15" />
          <line x1="16.5" y1="9" x2="21" y2="9" />
          <line x1="16.5" y1="15" x2="21" y2="15" />
        </>
      );
    case 'layout':
      return (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <line x1="3" y1="9.5" x2="21" y2="9.5" />
          <line x1="9.5" y1="9.5" x2="9.5" y2="20" />
        </>
      );
    case 'volume-2':
      return (
        <>
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      );
    case 'volume-x':
      return (
        <>
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
          <line x1="21" y1="9" x2="15" y2="15" />
          <line x1="15" y1="9" x2="21" y2="15" />
        </>
      );
    case 'arrow-up':
      return (
        <>
          <path d="M12 19V5" />
          <path d="m5 12 7-7 7 7" />
        </>
      );
  }
}

export function BuiIcon({ name, size = 16, style, ...rest }: BuiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0, ...style }}
      {...rest}
    >
      {renderIconGeometry(name)}
    </svg>
  );
}

export default BuiIcon;
