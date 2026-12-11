import { motion } from 'framer-motion';

export function KintaiLogo({
  size = 40,
  showText = true,
  variant = 'auto',
  className = '',
}: {
  size?: number;
  showText?: boolean;
  variant?: 'auto' | 'light' | 'dark';
  className?: string;
}) {
  const textColor =
    variant === 'light'
      ? 'text-white'
      : variant === 'dark'
        ? 'text-[#1F2328]'
        : 'text-[var(--sumi)]';

  return (
    <motion.span
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className={`inline-flex items-center gap-2.5 select-none ${textColor} ${className}`}
    >
      {/* Iconic 3D Japanese Torii-Clock Crest ("K" + Precision Time) */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_6px_14px_rgba(22,94,131,0.3)]"
      >
        <defs>
          <linearGradient id="kfBadgeTop" x1="8" y1="4" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E78A6" />
            <stop offset="55%" stopColor="#165E83" />
            <stop offset="100%" stopColor="#0C364D" />
          </linearGradient>
          <linearGradient id="kfFlowShu" x1="24" y1="18" x2="48" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF7A5C" />
            <stop offset="100%" stopColor="#D9482B" />
          </linearGradient>
        </defs>
        {/* 3D Extruded Shadow */}
        <rect x="6" y="10" width="52" height="50" rx="16" fill="#072231" />
        {/* Main Squircle Body */}
        <rect x="6" y="5" width="52" height="50" rx="16" fill="url(#kfBadgeTop)" />
        {/* Crisp Top Rim */}
        <rect x="7.5" y="6.5" width="49" height="47" rx="14.5" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1.5" />
        {/* Japanese Torii Top Lintels (subtle brand signature) */}
        <path d="M17 16.5C25 18.2 39 18.2 47 16.5" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="2.8" strokeLinecap="round" />
        {/* Bold White K Stem */}
        <rect x="20" y="21" width="5.5" height="23.5" rx="2.75" fill="#FFFFFF" />
        {/* Vermilion 10:10 Flow / Clock-Check Arms */}
        <path
          d="M42.5 22L27 32.8L43 43.5"
          stroke="url(#kfFlowShu)"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Glowing JST Pivot */}
        <circle cx="22.75" cy="32.8" r="3.6" fill="#FFFFFF" />
        <circle cx="22.75" cy="32.8" r="1.6" fill="#D9482B" />
      </svg>

      {showText && (
        <span className="flex flex-col leading-none text-left">
          <span className="font-extrabold tracking-tight text-base sm:text-lg">Kintai Flow</span>
          <span className="text-[10px] font-bold tracking-[0.18em] opacity-75">勤怠フロー</span>
        </span>
      )}
    </motion.span>
  );
}
