import React from 'react';

interface BrandLogoProps {
  variant?: 'horizontal' | 'icon' | 'mono' | 'light';
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'horizontal',
  showTagline = false,
  size = 'md',
  className = '',
}) => {
  const iconDims = size === 'sm' ? 32 : size === 'lg' ? 48 : 38;
  const isMono = variant === 'mono';
  const isLight = variant === 'light';

  const pinStroke = isMono ? '#F8FAFC' : isLight ? '#0284C7' : '#38BDF8';
  const pinFill = isMono ? 'none' : isLight ? '#0B1020' : '#0B1020';
  const fFill = '#F8FAFC';
  const amberDot = isMono ? '#F8FAFC' : isLight ? '#D97706' : '#F59E0B';
  const wordPrimary = isLight ? 'text-[#0B1020]' : 'text-[#F8FAFC]';
  const wordAccent = isMono ? 'text-[#F8FAFC]' : isLight ? 'text-[#0284C7]' : 'text-[#38BDF8]';
  const tagColor = isLight ? 'text-slate-600' : 'text-[#94A3B8]';

  const emblem = (
    <svg
      width={iconDims}
      height={iconDims}
      viewBox="0 0 76 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Telemetry tracking path */}
      <path
        d="M6 68C16 61 25 61 38 71C49 79 60 75 70 64"
        stroke={pinStroke}
        strokeOpacity="0.52"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="4 4.5"
      />
      <circle cx="7" cy="67" r="2.4" fill={pinStroke} fillOpacity="0.7" />
      {/* Geometric precision location pin */}
      <path
        d="M38 7L62 20.5V44L38 70L14 44V20.5L38 7Z"
        fill={pinFill}
        stroke={pinStroke}
        strokeWidth="3.3"
        strokeLinejoin="round"
      />
      {/* Integrated architectural letter F */}
      <path
        d="M27.5 23.5H50.5V29.8H34.5V36.5H46.8V42.4H34.5V54H27.5V23.5Z"
        fill={fFill}
      />
      {/* Amber live tracking point */}
      {!isMono && <circle cx="54.2" cy="39.5" r="7.2" fill={amberDot} fillOpacity="0.22" />}
      <circle cx="54.2" cy="39.5" r="4" fill={amberDot} />
    </svg>
  );

  if (variant === 'icon') {
    return <span className={`inline-flex items-center ${className}`}>{emblem}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {emblem}
      <span className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-[0.14em] ${
            size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg'
          } ${wordPrimary}`}
        >
          FIX<span className={wordAccent}>TRACE</span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 font-semibold uppercase tracking-[0.2em] ${
              size === 'lg' ? 'text-[10px]' : 'text-[9px]'
            } ${tagColor}`}
          >
            The City That Never Forgets
          </span>
        )}
      </span>
    </span>
  );
};
