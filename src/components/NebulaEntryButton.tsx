import React from 'react';

interface NebulaEntryButtonProps {
  animeCount: number;
  seriesCount: number;
  onClick: () => void;
  variant?: 'portal' | 'compact';
}

export const NebulaEntryButton: React.FC<NebulaEntryButtonProps> = ({
  animeCount,
  seriesCount,
  onClick,
  variant = 'portal',
}) => {
  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group relative inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium text-sky-100 bg-[#070d1c] hover:bg-[#0b152d] border border-sky-400/30 hover:border-sky-300/60 overflow-hidden transition-all duration-200 whitespace-nowrap shrink-0 shadow-xs"
        title="全屏打开番剧星云图"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_18%_50%,rgba(56,189,248,0.28),transparent_58%),radial-gradient(circle_at_84%_40%,rgba(251,191,36,0.22),transparent_55%)]"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="relative w-3.5 h-3.5 text-sky-300 group-hover:rotate-45 transition-transform duration-500 shrink-0"
          fill="none"
        >
          <ellipse cx="10" cy="10" rx="8" ry="3.2" transform="rotate(-24 10 10)" stroke="currentColor" strokeWidth="1.2" opacity="0.85" />
          <ellipse cx="10" cy="10" rx="8" ry="3.2" transform="rotate(36 10 10)" stroke="#fde68a" strokeWidth="0.9" opacity="0.55" />
          <circle cx="10" cy="10" r="1.8" fill="#fef3c7" />
          <circle cx="15.8" cy="7.6" r="0.95" fill="#7dd3fc" />
        </svg>
        <span className="relative tracking-wide">星云图</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative w-full h-[64px] rounded-xl overflow-hidden text-left bg-[#060b16] border border-slate-800/90 hover:border-sky-400/50 transition-all duration-300 shadow-sm hover:shadow-[0_6px_22px_-8px_rgba(56,189,248,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      title="进入全屏番剧星云图"
    >
      {/* Subtle deep-space spiral glow field */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_82%_48%,rgba(56,189,248,0.22),transparent_56%),radial-gradient(ellipse_at_68%_56%,rgba(129,140,248,0.16),transparent_52%),radial-gradient(ellipse_at_84%_46%,rgba(253,230,138,0.22),transparent_22%)] opacity-85 group-hover:opacity-100 transition-opacity duration-300"
      />

      {/* Animated SVG astrolabe galaxy porthole on the right */}
      <svg
        aria-hidden="true"
        viewBox="0 0 110 64"
        className="pointer-events-none absolute right-0 top-0 h-full w-[112px] overflow-visible"
        fill="none"
      >
        <g className="origin-[68px_32px] transition-transform duration-700 ease-out group-hover:scale-110 group-hover:rotate-[28deg]">
          <ellipse cx="68" cy="32" rx="34" ry="11" transform="rotate(-20 68 32)" stroke="rgba(125,211,252,0.48)" strokeWidth="0.9" />
          <ellipse cx="68" cy="32" rx="26" ry="8" transform="rotate(14 68 32)" stroke="rgba(253,230,138,0.34)" strokeWidth="0.8" strokeDasharray="3 4" />
          <ellipse cx="68" cy="32" rx="44" ry="14" transform="rotate(-20 68 32)" stroke="rgba(148,163,184,0.18)" strokeWidth="0.7" />
          {/* Constellation stars riding the spiral */}
          <circle cx="43" cy="39" r="1.2" fill="#e0f2fe" opacity="0.85" />
          <circle cx="52" cy="24" r="1.1" fill="#fde68a" opacity="0.9" />
          <circle cx="88" cy="24" r="1.4" fill="#7dd3fc" opacity="0.95" />
          <circle cx="96" cy="22" r="0.9" fill="#f8fafc" opacity="0.8" />
          <circle cx="77" cy="41" r="1.2" fill="#c4b5fd" opacity="0.9" />
          <circle cx="34" cy="43" r="0.8" fill="#cbd5e1" opacity="0.65" />
          <line x1="52" y1="24" x2="68" y2="32" stroke="rgba(253,230,138,0.28)" strokeWidth="0.65" />
          <line x1="68" y1="32" x2="88" y2="24" stroke="rgba(125,211,252,0.32)" strokeWidth="0.65" />
          {/* Core star with crisp 4-point flare */}
          <circle cx="68" cy="32" r="5.5" fill="rgba(253,230,138,0.18)" />
          <circle cx="68" cy="32" r="2.1" fill="#fffbeb" />
          <path d="M68 23V41M59 32H77" stroke="rgba(254,243,199,0.55)" strokeWidth="0.75" />
        </g>
        {/* Distant ambient star dust */}
        <circle cx="14" cy="14" r="0.75" fill="#e2e8f0" opacity="0.45" />
        <circle cx="26" cy="52" r="0.65" fill="#bae6fd" opacity="0.4" />
        <circle cx="99" cy="50" r="0.7" fill="#fef3c7" opacity="0.5" />
      </svg>

      {/* Left crisp label */}
      <div className="relative z-10 h-full px-3.5 flex flex-col justify-center">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold tracking-wide text-slate-50 whitespace-nowrap">
            番剧星云图
          </span>
          <span
            aria-hidden="true"
            className="text-[11px] text-sky-300/80 transition-transform duration-200 group-hover:translate-x-0.5"
          >
            ↗
          </span>
        </div>
        <span className="mt-0.5 text-[11px] font-mono-num text-slate-400 whitespace-nowrap">
          {animeCount} 星 · {seriesCount} 系列 · 全屏漫游
        </span>
      </div>
    </button>
  );
};
