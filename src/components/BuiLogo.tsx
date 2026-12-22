import { useId } from 'react';

export interface BuiLogoProps {
  size?: number;
  variant?: 'badge' | 'mark';
}

export function BuiLogo({ size = 24, variant = 'badge' }: BuiLogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgGradId = `bui-logo-bg-${uid}`;
  const glassGradId = `bui-logo-glass-${uid}`;

  if (variant === 'badge') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        style={{ display: 'block', flexShrink: 0 }}
      >
        <defs>
          <linearGradient
            id={bgGradId}
            x1="3"
            y1="2.5"
            x2="29"
            y2="29.5"
            gradientUnits="userSpaceOnUse"
          >
            <stop
              offset="0%"
              style={{
                stopColor: 'color-mix(in oklch, var(--bui-accent, #fb7299) 92%, #1e1b4b)',
              }}
            />
            <stop
              offset="100%"
              style={{
                stopColor: 'color-mix(in oklch, var(--bui-accent, #fb7299) 62%, #7c6cf6)',
              }}
            />
          </linearGradient>

          <linearGradient
            id={glassGradId}
            x1="6.4"
            y1="10.8"
            x2="22.6"
            y2="22.8"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.82" />
          </linearGradient>
        </defs>

        <rect
          x="2"
          y="2"
          width="28"
          height="28"
          rx="7.5"
          fill={`url(#${bgGradId})`}
          stroke="#ffffff"
          strokeOpacity="0.42"
          strokeWidth="0.9"
        />

        <rect
          x="9.2"
          y="8.4"
          width="16.2"
          height="12"
          rx="3.6"
          fill="#ffffff"
          fillOpacity="0.26"
          stroke="#ffffff"
          strokeOpacity="0.48"
          strokeWidth="0.9"
        />

        <path
          d="M 10.8 6.2 L 12.8 9.8"
          stroke="#ffffff"
          strokeOpacity="0.94"
          strokeWidth="1.55"
          strokeLinecap="round"
        />
        <path
          d="M 18.4 6.2 L 16.4 9.8"
          stroke="#ffffff"
          strokeOpacity="0.94"
          strokeWidth="1.55"
          strokeLinecap="round"
        />

        <rect x="6.4" y="11.7" width="16.2" height="12" rx="3.6" fill="#1c103a" fillOpacity="0.14" />

        <rect
          x="6.4"
          y="10.8"
          width="16.2"
          height="12"
          rx="3.6"
          fill={`url(#${glassGradId})`}
          stroke="#ffffff"
          strokeOpacity="0.95"
          strokeWidth="0.6"
        />

        <path
          d="M 13.1 14.3 L 17.5 16.8 L 13.1 19.3 Z"
          style={{
            fill: 'color-mix(in oklch, var(--bui-accent, #fb7299) 82%, #6d5dfc)',
            stroke: 'color-mix(in oklch, var(--bui-accent, #fb7299) 82%, #6d5dfc)',
          }}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />

        <path
          d="M 22.6 5.4 L 23.0 6.4 L 24.0 6.8 L 23.0 7.2 L 22.6 8.2 L 22.2 7.2 L 21.2 6.8 L 22.2 6.4 Z"
          fill="#ffffff"
          fillOpacity="0.88"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <rect
        x="6.8"
        y="5.8"
        width="13.8"
        height="10.2"
        rx="3.1"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.35"
      />
      <path
        d="M 7.5 3.6 L 9.4 7.0"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M 14.3 3.6 L 12.4 7.0"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <rect
        x="3.6"
        y="8.2"
        width="13.8"
        height="10.2"
        rx="3.1"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M 9.2 11.2 L 13.0 13.3 L 9.2 15.4 Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default BuiLogo;
