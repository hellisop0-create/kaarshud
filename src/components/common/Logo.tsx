import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="10" fill="#2684FF" />
      <path
        d="M12.5 12H21.2C24.1 12 26.2 13.7 26.2 15.9C26.2 17.5 25.1 18.8 23.4 19.5C25.6 20.1 27.1 21.7 27.1 23.7C27.1 26.2 24.7 28 21.7 28H12.5V12Z"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M16.5 19.6H22.2" stroke="#DCEBFF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function BrandWordmark({
  showMark = true,
  size = 'sm',
}: {
  showMark?: boolean;
  size?: 'sm' | 'md';
}) {
  const { theme } = useTheme();

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      {showMark ? (
        <img
          src={theme === 'light' ? '/kaarshud-logo-light.png' : '/kaarshud-logo.png'}
          alt="Kaarshud"
          width="160"
          height="40"
          fetchPriority="high"
          loading="eager"
          decoding="async"
          className={size === 'sm' ? 'h-10 w-auto' : 'h-12 w-auto'}
        />
      ) : (
        <span className={`font-display font-bold tracking-tight text-[var(--bc-text-primary)] ${size === 'sm' ? 'text-[15px]' : 'text-lg'}`}>
          Kaarshud
        </span>
      )}
    </span>
  );
}
