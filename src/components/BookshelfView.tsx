import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  Flame,
  Pencil,
  Plus,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import type { EnrichedAnime, OpenerConfig } from '../types';
import { PHILOSOPHICAL_QUOTES } from '../data/philosophicalQuotes';
import { entryKindLabel, mediaFormatLabel } from '../utils/metrics';
import { getSeriesSwatch, getSeriesTheme } from '../utils/series';
import { ReadLinks } from './ReadLinks';
import { SeriesHierarchyIcon } from './SeriesHierarchyIcon';

interface BookshelfViewProps {
  items: EnrichedAnime[];
  selectedId: string;
  locatedId?: string;
  onSelect: (id: string) => void;
  onOpenDetail?: (id: string) => void;
  onEdit: (item: EnrichedAnime) => void;
  onPlusMain: (id: string) => void;
  onPlusLit: (id: string, litKey: 'primary' | 'manga') => void;
  localOpenMode: string;
  openerCfg: OpenerConfig;
  onToast: (msg: string) => void;
}

interface ArcKeyframe {
  x: number;
  y: number;
  z: number;
  ry: number;
  s: number;
  o: number;
  zIdx: number;
}

const ARC_KEYFRAMES: ArcKeyframe[] = [
  { x: -464, y: 82, z: -202, ry: 53, s: 0.66, o: 0.35, zIdx: 3 },  // -7
  { x: -418, y: 65, z: -160, ry: 47, s: 0.72, o: 0.55, zIdx: 6 },  // -6
  { x: -364, y: 49, z: -120, ry: 40, s: 0.78, o: 0.70, zIdx: 10 }, // -5
  { x: -302, y: 34, z: -82, ry: 32, s: 0.84, o: 0.85, zIdx: 14 },  // -4
  { x: -234, y: 20, z: -46, ry: 24, s: 0.89, o: 0.90, zIdx: 18 },  // -3
  { x: -162, y: 8, z: -14, ry: 16, s: 0.94, o: 0.95, zIdx: 22 },   // -2
  { x: -84, y: -2, z: 14, ry: 8, s: 0.99, o: 0.98, zIdx: 26 },     // -1
  { x: 0, y: -10, z: 42, ry: 0, s: 1.08, o: 1.00, zIdx: 30 },      // 0
  { x: 84, y: -2, z: 14, ry: -8, s: 0.99, o: 0.98, zIdx: 26 },     // 1
  { x: 162, y: 8, z: -14, ry: -16, s: 0.94, o: 0.95, zIdx: 22 },   // 2
  { x: 234, y: 20, z: -46, ry: -24, s: 0.89, o: 0.90, zIdx: 18 },  // 3
  { x: 302, y: 34, z: -82, ry: -32, s: 0.84, o: 0.85, zIdx: 14 },  // 4
  { x: 364, y: 49, z: -120, ry: -40, s: 0.78, o: 0.70, zIdx: 10 }, // 5
  { x: 418, y: 65, z: -160, ry: -47, s: 0.72, o: 0.55, zIdx: 6 },  // 6
  { x: 464, y: 82, z: -202, ry: -53, s: 0.66, o: 0.35, zIdx: 3 },  // 7
];

const MAX_ARC_RADIUS = 7;
const SPIN_DURATION_MS = 1480;

function sampleArcPose(offset: number): ArcKeyframe {
  const clamped = Math.max(-MAX_ARC_RADIUS, Math.min(MAX_ARC_RADIUS, offset));
  const f = clamped + MAX_ARC_RADIUS;
  const lo = Math.floor(f);
  const hi = Math.min(ARC_KEYFRAMES.length - 1, lo + 1);
  const t = f - lo;
  const a = ARC_KEYFRAMES[lo];
  const b = ARC_KEYFRAMES[hi];
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    ry: a.ry + (b.ry - a.ry) * t,
    s: a.s + (b.s - a.s) * t,
    o: a.o + (b.o - a.o) * t,
    zIdx: Math.round(a.zIdx + (b.zIdx - a.zIdx) * t),
  };
}

const ARC_SLOT_CLASSES: Record<number, string> = {
  [-7]: '[transform:translate3d(-464px,82px,-202px)_rotateY(53deg)_scale(0.66)] opacity-35 z-[3]',
  [-6]: '[transform:translate3d(-418px,65px,-160px)_rotateY(47deg)_scale(0.72)] opacity-55 z-[6]',
  [-5]: '[transform:translate3d(-364px,49px,-120px)_rotateY(40deg)_scale(0.78)] opacity-70 z-10',
  [-4]: '[transform:translate3d(-302px,34px,-82px)_rotateY(32deg)_scale(0.84)] opacity-85 z-[14]',
  [-3]: '[transform:translate3d(-234px,20px,-46px)_rotateY(24deg)_scale(0.89)] opacity-90 z-[18]',
  [-2]: '[transform:translate3d(-162px,8px,-14px)_rotateY(16deg)_scale(0.94)] opacity-95 z-[22]',
  [-1]: '[transform:translate3d(-84px,-2px,14px)_rotateY(8deg)_scale(0.99)] opacity-98 z-[26]',
  [0]: '[transform:translate3d(0px,-10px,42px)_rotateY(0deg)_scale(1.08)] opacity-100 z-30',
  [1]: '[transform:translate3d(84px,-2px,14px)_rotateY(-8deg)_scale(0.99)] opacity-98 z-[26]',
  [2]: '[transform:translate3d(162px,8px,-14px)_rotateY(-16deg)_scale(0.94)] opacity-95 z-[22]',
  [3]: '[transform:translate3d(234px,20px,-46px)_rotateY(-24deg)_scale(0.89)] opacity-90 z-[18]',
  [4]: '[transform:translate3d(302px,34px,-82px)_rotateY(-32deg)_scale(0.84)] opacity-85 z-[14]',
  [5]: '[transform:translate3d(364px,49px,-120px)_rotateY(-40deg)_scale(0.78)] opacity-70 z-10',
  [6]: '[transform:translate3d(418px,65px,-160px)_rotateY(-47deg)_scale(0.72)] opacity-55 z-[6]',
  [7]: '[transform:translate3d(464px,82px,-202px)_rotateY(-53deg)_scale(0.66)] opacity-35 z-[3]',
};

function charVerticalWeight(ch: string): number {
  return /[\u0000-\u00ff]/.test(ch) ? 0.58 : 1;
}

function splitSpineTitle(rawTitle: string): { mainCol: string; restCol: string } {
  const chars = Array.from(rawTitle.trim());
  const weights = chars.map(charVerticalWeight);
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  if (totalWeight <= 10.5) {
    return { mainCol: chars.join(''), restCol: '' };
  }

  let acc = 0;
  let maxSplitIdx = 0;
  let naturalBreakIdx = -1;

  for (let i = 0; i < chars.length; i++) {
    acc += weights[i];
    if (acc <= 9.6) {
      maxSplitIdx = i + 1;
      if (acc >= 6.2 && /[\s·・:：/／\-—（(【]/.test(chars[i])) {
        naturalBreakIdx = /[\s]/.test(chars[i]) ? i + 1 : i;
      }
    } else {
      break;
    }
  }

  const splitAt = naturalBreakIdx >= 5 ? naturalBreakIdx : Math.max(1, maxSplitIdx);
  const mainCol = chars.slice(0, splitAt).join('').trim();
  const restCol = chars.slice(splitAt).join('').trim();
  return { mainCol: mainCol || chars.join(''), restCol };
}

function getBookStatusStyle(item: EnrichedAnime): {
  label: string;
  dot: string;
  pillClass: string;
  obiBg: string;
  barColor: string;
} {
  if (item.isMediaOnly) {
    return item.isLitDone
      ? {
          label: '已读完',
          dot: 'bg-emerald-500',
          pillClass: 'bg-emerald-100/90 text-emerald-800 border-emerald-200',
          obiBg: 'from-emerald-50/90 to-teal-50/80 border-emerald-200/70',
          barColor: 'bg-emerald-500',
        }
      : {
          label: mediaFormatLabel(item.mediaFormat),
          dot: 'bg-amber-500',
          pillClass: 'bg-amber-100/90 text-amber-800 border-amber-200',
          obiBg: 'from-amber-50/90 to-orange-50/80 border-amber-200/70',
          barColor: 'bg-amber-500',
        };
  }
  if (item.status === '已看完') {
    return {
      label: '已看完',
      dot: 'bg-indigo-500',
      pillClass: 'bg-indigo-100/90 text-indigo-800 border-indigo-200',
      obiBg: 'from-indigo-50/90 to-violet-50/80 border-indigo-200/70',
      barColor: 'bg-indigo-500',
    };
  }
  if (item.isNotStartedYet) {
    return {
      label: '待开播',
      dot: 'bg-sky-400',
      pillClass: 'bg-sky-100/90 text-sky-800 border-sky-200',
      obiBg: 'from-sky-50/90 to-slate-50/90 border-sky-200/70',
      barColor: 'bg-sky-500',
    };
  }
  if (item.isReadyToBinge) {
    return {
      label: '可开宰',
      dot: 'bg-emerald-500',
      pillClass: 'bg-emerald-100/90 text-emerald-800 border-emerald-200',
      obiBg: 'from-emerald-50/95 to-lime-50/85 border-emerald-200/80',
      barColor: 'bg-emerald-500',
    };
  }
  if (item.status === '追更中') {
    return {
      label: '追更中',
      dot: 'bg-rose-500',
      pillClass: 'bg-rose-100/90 text-rose-700 border-rose-200',
      obiBg: 'from-rose-50/90 to-pink-50/80 border-rose-200/80',
      barColor: 'bg-rose-500',
    };
  }
  if (item.status === '养肥中') {
    return {
      label: '养肥中',
      dot: 'bg-amber-500',
      pillClass: 'bg-amber-100/90 text-amber-800 border-amber-200',
      obiBg: 'from-amber-50/95 to-yellow-50/80 border-amber-200/80',
      barColor: 'bg-amber-500',
    };
  }
  return {
    label: '搁置',
    dot: 'bg-zinc-400',
    pillClass: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    obiBg: 'from-zinc-50 to-stone-50 border-zinc-200/80',
    barColor: 'bg-zinc-500',
  };
}

interface BookArcCardProps {
  item: EnrichedAnime;
  index: number;
  offset: number;
  isPicked: boolean;
  isLocated: boolean;
  isSettling: boolean;
  onPickCard: (index: number, id: string) => void;
}

const BookArcCard = React.memo<BookArcCardProps>(
  ({ item, index, offset, isPicked, isLocated, isSettling, onPickCard }) => {
    const slotClass = ARC_SLOT_CLASSES[offset] || ARC_SLOT_CLASSES[0];
    const isCenter = offset === 0;
    const isRightHalf = offset > 0;
    const theme = getSeriesTheme(item.seriesName || item.title);
    const st = getBookStatusStyle(item);
    const tr = item.progressTracks[0];
    const pct = tr && tr.total > 0 ? Math.min(100, Math.round((tr.watched / tr.total) * 100)) : 0;
    const { mainCol, restCol } = useMemo(() => splitSpineTitle(item.title), [item.title]);

    return (
      <button
        type="button"
        onClick={() => onPickCard(index, item.id)}
        title={`${item.title}${item.seriesName ? ` · ${item.seriesName}` : ''}`}
        className={`group absolute inset-0 w-full h-full [transform-style:preserve-3d] text-left transition-[transform,opacity] duration-300 ease-out will-change-transform cursor-pointer ${slotClass}`}
      >
        {/* Shelf Ground Contact Shadow (fades in smoothly after spin lands) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-3.5 -inset-x-2 h-3.5 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.24)_0%,transparent_72%)] transition-opacity duration-[950ms] ease-[cubic-bezier(0.37,0,0.63,1)] ${
            isSettling ? 'opacity-0' : isCenter ? 'opacity-100' : 'opacity-65'
          }`}
        />

        {/* Faux-3D Top Page-Edge Block (fades in smoothly after spin lands) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-[6px] left-[6px] right-[6px] h-[6px] rounded-t-[4px] bg-gradient-to-b from-[#e4ded3] to-[#f7f4ec] border-t border-zinc-300/80 transition-opacity duration-[950ms] ease-[cubic-bezier(0.37,0,0.63,1)] ${
            isSettling ? 'opacity-0' : 'opacity-100'
          } ${
            isRightHalf
              ? 'origin-bottom-right skew-x-[38deg] border-r'
              : 'origin-bottom-left -skew-x-[38deg] border-l'
          }`}
        />

        {/* Faux-3D Side Cover Board Peek (harmonized series hue, no GPU brightness filter) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-[6px] bottom-[6px] w-[7px] rounded-[4px] border-t border-b border-black/10 overflow-hidden transition-opacity duration-[950ms] ease-[cubic-bezier(0.37,0,0.63,1)] ${
            isSettling ? 'opacity-0' : 'opacity-100'
          } ${
            isRightHalf
              ? '-left-[6px] origin-top-right skew-y-[38deg] border-l'
              : '-right-[6px] origin-top-left -skew-y-[38deg] border-r'
          }`}
          style={{ backgroundColor: theme.accent }}
        >
          <div className="w-full h-full bg-black/15" />
        </div>

        {/* Dedicated GPU-composited shadow & outer ring layer (behind spine, pure opacity fade) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[11px] transition-opacity duration-[950ms] ease-[cubic-bezier(0.37,0,0.63,1)] ${
            isSettling ? 'opacity-0' : 'opacity-100'
          } ${
            isCenter
              ? isPicked
                ? 'ring-2 ring-rose-400/35 shadow-[0_20px_40px_-12px_rgba(244,63,94,0.34)]'
                : isLocated
                ? 'ring-2 ring-indigo-500/30 shadow-[0_20px_40px_-12px_rgba(79,70,229,0.28)]'
                : 'shadow-[0_20px_38px_-12px_rgba(15,23,42,0.28)]'
              : 'shadow-sm'
          }`}
        />

        {/* Upright Rounded Cylindrical Book Spine (matches SpinReelCard base so handoff is seamless) */}
        <div
          className="relative w-full h-full rounded-[11px] border flex flex-col overflow-hidden shadow-xs"
          style={{
            background: theme.sectionBg,
            borderColor: theme.cardBorder,
          }}
        >
          {/* Center highlight border overlay (transparent interior, pure opacity fade) */}
          {isCenter && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 z-30 rounded-[11px] border transition-opacity duration-[950ms] ease-[cubic-bezier(0.37,0,0.63,1)] ${
                isSettling ? 'opacity-0' : 'opacity-100'
              } ${
                isPicked
                  ? 'border-rose-500'
                  : isLocated
                  ? 'border-indigo-600'
                  : 'border-zinc-800/75'
              }`}
            />
          )}
          {/* Soft Cylindrical Spine Highlight & Edge Shading */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,rgba(15,23,42,0.06)_0%,rgba(255,255,255,0.58)_28%,rgba(255,255,255,0.12)_68%,rgba(15,23,42,0.08)_100%)]"
          />

          {/* Top Series-Colored Crown Band */}
          <div
            className="relative h-8 shrink-0 px-1 flex items-center justify-center border-b border-white/40 text-white"
            style={{ backgroundColor: theme.accent }}
          >
            <span className="relative z-20 font-mono-num tabular-nums text-[9px] font-semibold tracking-wider leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
              {item.groupYear !== '未指定年份' ? item.groupYear : entryKindLabel(item.entryKind).slice(0, 2)}
            </span>
          </div>

          {/* Central Vertical Spine Title Area (Main Right Col + Left Small Overflow Col) */}
          <div className="relative flex-1 min-h-0 px-1.5 py-3 flex flex-col items-center justify-between">
            <div
              className="w-5 h-px shrink-0 opacity-45"
              style={{ backgroundColor: theme.accent }}
            />

            {(item.isUpdatingToday || isPicked) && (
              <div className="relative z-20 flex items-center justify-center gap-0.5 shrink-0 my-0.5">
                {isPicked && <Sparkles className="w-2.5 h-2.5 text-rose-500" />}
                {item.isUpdatingToday && <Flame className="w-2.5 h-2.5 text-amber-500" />}
              </div>
            )}

            <div className="relative z-20 flex-1 min-h-0 w-full flex items-center justify-center gap-[3px] py-1 overflow-hidden">
              {restCol && (
                <span className="[writing-mode:vertical-rl] text-[9.5px] sm:text-[10px] font-medium text-zinc-600/90 tracking-[0.04em] leading-tight max-h-full overflow-hidden select-none">
                  {restCol}
                </span>
              )}
              <h3
                className={`[writing-mode:vertical-rl] font-editorial font-bold tracking-[0.09em] leading-none max-h-full min-h-0 overflow-hidden whitespace-nowrap select-none ${
                  restCol
                    ? 'text-[12.5px] sm:text-[13px] text-zinc-900'
                    : 'text-[13.5px] sm:text-[14px] text-zinc-900'
                }`}
              >
                {mainCol}
              </h3>
            </div>

            <div
              className="w-5 h-px shrink-0 opacity-45"
              style={{ backgroundColor: theme.accent }}
            />
          </div>

          {/* Bottom Frosted Harmonized Obi & Progress */}
          <div
            className="relative shrink-0 px-1.5 pt-2 pb-2 border-t bg-white/75 flex flex-col items-center gap-0.5"
            style={{ borderColor: theme.cardBorder }}
          >
            <span
              className="relative z-20 text-[9px] font-semibold leading-none truncate max-w-full"
              style={{ color: theme.badgeText }}
            >
              {st.label}
            </span>
            <span className="relative z-20 text-[9px] font-mono-num tabular-nums text-zinc-500 leading-none">
              {tr ? `${tr.watched}/${tr.total}` : '0/0'}
            </span>
            <div className="w-full h-[3px] mt-1 bg-zinc-200/80 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: theme.barBg }}
              />
            </div>
          </div>
        </div>
      </button>
    );
  }
);

interface SpinReelCardProps {
  item: EnrichedAnime;
  initialOffset: number;
  registerRef: (el: HTMLDivElement | null) => void;
}

/**
 * Lightweight GPU-composited book spine used solely during the 60fps random spin.
 * Drops heavy box-shadows and CSS filters while sliding so the animation stays silky.
 */
const SpinReelCard = React.memo<SpinReelCardProps>(({ item, initialOffset, registerRef }) => {
  const theme = getSeriesTheme(item.seriesName || item.title);
  const st = getBookStatusStyle(item);
  const tr = item.progressTracks[0];
  const pct = tr && tr.total > 0 ? Math.min(100, Math.round((tr.watched / tr.total) * 100)) : 0;
  const { mainCol, restCol } = useMemo(() => splitSpineTitle(item.title), [item.title]);
  const pose = sampleArcPose(initialOffset);
  const hidden = Math.abs(initialOffset) > MAX_ARC_RADIUS + 0.6;

  return (
    <div
      ref={registerRef}
      style={{
        transform: `translate3d(${pose.x}px,${pose.y}px,${pose.z}px) rotateY(${pose.ry}deg) scale(${pose.s})`,
        opacity: hidden ? 0 : pose.o,
        zIndex: pose.zIdx,
        visibility: hidden ? 'hidden' : 'visible',
      }}
      className="pointer-events-none absolute inset-0 w-full h-full will-change-transform"
    >
      <div
        className="relative w-full h-full rounded-[11px] border flex flex-col overflow-hidden shadow-xs"
        style={{ background: theme.sectionBg, borderColor: theme.cardBorder }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,rgba(15,23,42,0.05)_0%,rgba(255,255,255,0.52)_28%,rgba(255,255,255,0.1)_68%,rgba(15,23,42,0.06)_100%)]"
        />
        <div
          className="relative h-8 shrink-0 px-1 flex items-center justify-center border-b border-white/40 text-white"
          style={{ backgroundColor: theme.accent }}
        >
          <span className="relative z-20 font-mono-num tabular-nums text-[9px] font-semibold tracking-wider leading-none">
            {item.groupYear !== '未指定年份' ? item.groupYear : entryKindLabel(item.entryKind).slice(0, 2)}
          </span>
        </div>
        <div className="relative flex-1 min-h-0 px-1.5 py-3 flex flex-col items-center justify-between">
          <div className="w-5 h-px shrink-0 opacity-45" style={{ backgroundColor: theme.accent }} />
          <div className="relative z-20 flex-1 min-h-0 w-full flex items-center justify-center gap-[3px] py-1 overflow-hidden">
            {restCol && (
              <span className="[writing-mode:vertical-rl] text-[9.5px] sm:text-[10px] font-medium text-zinc-600/90 tracking-[0.04em] leading-tight max-h-full overflow-hidden select-none">
                {restCol}
              </span>
            )}
            <h3
              className={`[writing-mode:vertical-rl] font-editorial font-bold tracking-[0.09em] leading-none max-h-full min-h-0 overflow-hidden whitespace-nowrap select-none ${
                restCol ? 'text-[12.5px] sm:text-[13px] text-zinc-900' : 'text-[13.5px] sm:text-[14px] text-zinc-900'
              }`}
            >
              {mainCol}
            </h3>
          </div>
          <div className="w-5 h-px shrink-0 opacity-45" style={{ backgroundColor: theme.accent }} />
        </div>
        <div
          className="relative shrink-0 px-1.5 pt-2 pb-2 border-t bg-white/75 flex flex-col items-center gap-0.5"
          style={{ borderColor: theme.cardBorder }}
        >
          <span
            className="relative z-20 text-[9px] font-semibold leading-none truncate max-w-full"
            style={{ color: theme.badgeText }}
          >
            {st.label}
          </span>
          <span className="relative z-20 text-[9px] font-mono-num tabular-nums text-zinc-500 leading-none">
            {tr ? `${tr.watched}/${tr.total}` : '0/0'}
          </span>
          <div className="w-full h-[3px] mt-1 bg-zinc-200/80 rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: theme.barBg }} />
          </div>
        </div>
      </div>
    </div>
  );
});

export const BookshelfView: React.FC<BookshelfViewProps> = React.memo(({
  items,
  selectedId,
  locatedId,
  onSelect,
  onOpenDetail,
  onEdit,
  onPlusMain,
  onPlusLit,
  localOpenMode,
  openerCfg,
  onToast,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [pickedId, setPickedId] = useState<string>('');
  const [unwatchedOnlyPick, setUnwatchedOnlyPick] = useState(false);
  const [quoteIndex, setQuoteIndex] = useState<number>(() =>
    Math.floor(Math.random() * PHILOSOPHICAL_QUOTES.length)
  );

  const [spinState, setSpinState] = useState<{
    reel: EnrichedAnime[];
    startPos: number;
    endPos: number;
    chosenIdx: number;
  } | null>(null);
  const spinRafRef = useRef<number | null>(null);
  const spinCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const wheelLockRef = useRef(0);
  const scrubSyncTimerRef = useRef<number | null>(null);

  const idToIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < items.length; i++) {
      map.set(items[i].id, i);
    }
    return map;
  }, [items]);

  const unwatchedPoolIndices = useMemo(() => {
    const res: number[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.status !== '已看完' && !it.isLitDone) {
        res.push(i);
      }
    }
    return res;
  }, [items]);

  const clearSpinTimers = useCallback(() => {
    if (spinRafRef.current !== null) {
      window.cancelAnimationFrame(spinRafRef.current);
      spinRafRef.current = null;
    }
    setSpinState(null);
    setIsSettling(false);
    spinCardRefs.current = [];
  }, []);

  // Commit initial opacity:0 frame reliably in WebView2 before starting the 950ms depth/shadow fade-in
  useEffect(() => {
    if (!isSettling) return;
    let timerId = 0;
    const rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        setIsSettling(false);
      }, 32);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, [isSettling]);

  useEffect(() => {
    return () => {
      if (spinRafRef.current !== null) {
        window.cancelAnimationFrame(spinRafRef.current);
        spinRafRef.current = null;
      }
      if (scrubSyncTimerRef.current !== null) {
        window.clearTimeout(scrubSyncTimerRef.current);
      }
    };
  }, []);

  // Clamp activeIndex if filtered list shrinks
  useEffect(() => {
    if (items.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((cur) => Math.max(0, Math.min(items.length - 1, cur)));
  }, [items.length]);

  // Sync to locatedId when user clicks "锁定" in inspector (O(1) lookup)
  useEffect(() => {
    if (!locatedId) return;
    const idx = idToIndexMap.get(locatedId);
    if (idx !== undefined) {
      clearSpinTimers();
      setIsSpinning(false);
      setActiveIndex(idx);
    }
  }, [locatedId, idToIndexMap, clearSpinTimers]);

  // Sync when external selection changes cleanly (O(1) lookup)
  useEffect(() => {
    if (isSpinning || !selectedId) return;
    const idx = idToIndexMap.get(selectedId);
    if (idx !== undefined) {
      setActiveIndex(idx);
    }
  }, [selectedId, idToIndexMap, isSpinning]);

  const stepRotate = useCallback(
    (delta: number) => {
      if (items.length === 0) return;
      clearSpinTimers();
      setIsSpinning(false);
      setActiveIndex((cur) => {
        const next = (cur + delta + items.length) % items.length;
        const target = items[next];
        if (target) onSelect(target.id);
        return next;
      });
    },
    [items, onSelect, clearSpinTimers]
  );

  // Keyboard arrow navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepRotate(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepRotate(1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [stepRotate]);

  const handlePickCard = useCallback(
    (idx: number, id: string) => {
      clearSpinTimers();
      setIsSpinning(false);
      setActiveIndex(idx);
      onSelect(id);
    },
    [clearSpinTimers, onSelect]
  );

  const pickNextQuote = useCallback(() => {
    const total = PHILOSOPHICAL_QUOTES.length;
    if (total <= 1) return;
    setQuoteIndex((prev) => {
      let next = Math.floor(Math.random() * total);
      if (next === prev) {
        next = (prev + 1 + Math.floor(Math.random() * (total - 1))) % total;
      }
      return next;
    });
  }, []);

  const handleSpinRandom = () => {
    if (items.length === 0) return;
    clearSpinTimers();

    const useUnwatched = unwatchedOnlyPick && unwatchedPoolIndices.length > 0;
    if (unwatchedOnlyPick && unwatchedPoolIndices.length === 0) {
      onToast('当前筛选内暂无未看完作品，已自动从全部作品中抽取');
    }

    const poolLen = useUnwatched ? unwatchedPoolIndices.length : items.length;
    let chosenIdx = useUnwatched
      ? unwatchedPoolIndices[Math.floor(Math.random() * poolLen)]
      : Math.floor(Math.random() * poolLen);

    if (poolLen > 1 && chosenIdx === activeIndex) {
      for (let retry = 0; retry < 5 && chosenIdx === activeIndex; retry++) {
        chosenIdx = useUnwatched
          ? unwatchedPoolIndices[Math.floor(Math.random() * poolLen)]
          : Math.floor(Math.random() * poolLen);
      }
    }

    if (items.length === 1) {
      setPickedId(items[0].id);
      onSelect(items[0].id);
      pickNextQuote();
      onToast(`随机选中：《${items[0].title}》`);
      return;
    }

    // Build a smooth, fixed-length visual reel that begins with the exact current resting arc
    // and lands pixel-for-pixel on the chosen book's resting arc.
    const n = items.length;
    const radius = Math.min(MAX_ARC_RADIUS, Math.floor((n - 1) / 2));
    const middleSteps = n <= 16 ? Math.max(10, n) : 14;
    const reel: EnrichedAnime[] = [];

    // Leading context around current activeIndex (-radius .. +radius)
    for (let d = -radius; d <= radius; d++) {
      reel.push(items[(activeIndex + d + n) % n]);
    }
    const startPos = radius;

    // Intermediate flying books between current arc tail and chosen arc head
    if (n <= 24) {
      let cursor = (activeIndex + radius + 1) % n;
      for (let k = 0; k < middleSteps; k++) {
        reel.push(items[cursor]);
        cursor = (cursor + 1) % n;
      }
    } else {
      for (let k = 0; k < middleSteps; k++) {
        const randIdx = Math.floor(Math.random() * n);
        reel.push(items[randIdx]);
      }
    }

    // Trailing context centered on chosenIdx (-radius .. +radius)
    const endPos = reel.length + radius;
    for (let d = -radius; d <= radius; d++) {
      reel.push(items[(chosenIdx + d + n) % n]);
    }

    spinCardRefs.current = new Array(reel.length).fill(null);
    setPickedId('');
    setIsSpinning(true);
    setSpinState({ reel, startPos, endPos, chosenIdx });
  };

  // Drive the spin reel continuously at display refresh rate with zero React re-renders per frame
  useEffect(() => {
    if (!spinState) return;
    const { reel, startPos, endPos, chosenIdx } = spinState;
    const startTime = performance.now();
    const totalDist = endPos - startPos;

    const frame = (now: number) => {
      const t = Math.min(1, (now - startTime) / SPIN_DURATION_MS);
      // Fast launch, long silky deceleration
      const eased = 1 - Math.pow(1 - t, 3.2);
      const currentPos = startPos + totalDist * eased;

      for (let i = 0; i < reel.length; i++) {
        const el = spinCardRefs.current[i];
        if (!el) continue;
        const rel = i - currentPos;
        if (Math.abs(rel) > MAX_ARC_RADIUS + 0.65) {
          if (el.style.visibility !== 'hidden') {
            el.style.visibility = 'hidden';
            el.style.opacity = '0';
          }
          continue;
        }
        const pose = sampleArcPose(rel);
        el.style.visibility = 'visible';
        el.style.transform = `translate3d(${pose.x.toFixed(1)}px,${pose.y.toFixed(1)}px,${pose.z.toFixed(1)}px) rotateY(${pose.ry.toFixed(2)}deg) scale(${pose.s.toFixed(3)})`;
        el.style.opacity = pose.o.toFixed(3);
        el.style.zIndex = String(pose.zIdx);
      }

      if (t < 1) {
        spinRafRef.current = window.requestAnimationFrame(frame);
        return;
      }

      spinRafRef.current = null;
      setIsSettling(true);
      setSpinState(null);
      setIsSpinning(false);
      setActiveIndex(chosenIdx);
      pickNextQuote();
      const picked = items[chosenIdx];
      if (picked) {
        setPickedId(picked.id);
        onSelect(picked.id);
        onToast(`转动书架选中：《${picked.title}》`);
      }
    };

    spinRafRef.current = window.requestAnimationFrame(frame);
    return () => {
      if (spinRafRef.current !== null) {
        window.cancelAnimationFrame(spinRafRef.current);
        spinRafRef.current = null;
      }
    };
  }, [spinState, items, pickNextQuote, onSelect, onToast]);

  // Strict O(1) 11-slot viewport virtualization regardless of whether items has 20 or 5,000 entries
  const arcSlots = useMemo(() => {
    const n = items.length;
    if (n === 0) return [];
    const maxOffset = Math.min(MAX_ARC_RADIUS, Math.floor((n - 1) / 2));
    const slots: Array<{ item: EnrichedAnime; index: number; offset: number }> = [];
    const seen = new Set<number>();

    for (let d = -maxOffset; d <= maxOffset; d++) {
      const idx = (activeIndex + d + n) % n;
      if (seen.has(idx)) continue;
      seen.add(idx);
      slots.push({ item: items[idx], index: idx, offset: d });
    }

    if (n <= MAX_ARC_RADIUS * 2 && n % 2 === 0) {
      const extraOffset = maxOffset + 1;
      if (extraOffset <= MAX_ARC_RADIUS) {
        const idx = (activeIndex + extraOffset + n) % n;
        if (!seen.has(idx)) {
          slots.push({ item: items[idx], index: idx, offset: extraOffset });
        }
      }
    }

    return slots;
  }, [items, activeIndex]);

  const focusedItem = items[activeIndex] || items[0] || null;
  if (!focusedItem) return null;

  const focusedTrack = focusedItem.progressTracks[0];
  const focusedCanPlus = focusedTrack && focusedTrack.watched < focusedTrack.total;
  const focusedSwatch = getSeriesSwatch(focusedItem.seriesName);
  const focusedStatus = getBookStatusStyle(focusedItem);

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Top Action Strip: Curved Bookshelf Spin & Filter */}
      <div className="bg-white border border-zinc-200/90 rounded-2xl px-4 sm:px-6 py-3.5 flex items-center justify-between flex-wrap gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 via-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-zinc-900">弧形书架巡礼</div>
            <div className="text-[11px] text-zinc-500 truncate">
              共陈列 <span className="font-mono-num text-zinc-800 font-medium">{items.length}</span> 部作品 ·
              支持点击书脊、滚轮、底部滑条或 ← / → 转动浏览
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 cursor-pointer select-none hover:bg-zinc-100 transition-colors">
            <input
              type="checkbox"
              checked={unwatchedOnlyPick}
              onChange={(e) => setUnwatchedOnlyPick(e.target.checked)}
              className="rounded border-zinc-300"
            />
            <span>仅抽未看完</span>
          </label>

          <button
            type="button"
            onClick={handleSpinRandom}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white text-xs font-semibold shadow-sm hover:shadow transition-all cursor-pointer active:scale-[0.98]"
          >
            <Dices className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
            <span>{isSpinning ? '书架转动挑选…' : '一键转动书架 · 随机挑一部'}</span>
          </button>
        </div>
      </div>

      {/* 3D Curved Bookshelf Stage */}
      <div
        onWheel={(e) => {
          const now = Date.now();
          if (now - wheelLockRef.current < 80) return;
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (Math.abs(delta) < 12) return;
          wheelLockRef.current = now;
          stepRotate(delta > 0 ? 1 : -1);
        }}
        className="relative bg-gradient-to-b from-[#fffdf9] via-[#f7f4ec] to-[#ece6d8] border border-amber-200/60 rounded-2xl overflow-hidden select-none min-h-[385px] sm:min-h-[430px] flex flex-col justify-between shadow-inner"
      >
        {/* Curved Wooden & Brass Shelf Arc Backdrop */}
        <svg
          viewBox="0 0 1200 220"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-10 w-full h-44 opacity-90"
        >
          <path
            d="M 24 28 Q 600 190 1176 28"
            fill="none"
            stroke="#cfc5b2"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 24 24 Q 600 186 1176 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M 80 12 Q 600 156 1120 12"
            fill="none"
            stroke="#dfd8c8"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
        </svg>

        {/* Left & Right Arc Navigation Buttons */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => stepRotate(-1)}
              aria-label="向左转动书架"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-white/95 border border-zinc-200 shadow-md text-zinc-700 hover:text-zinc-950 hover:scale-105 transition-transform flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepRotate(1)}
              aria-label="向右转动书架"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-white/95 border border-zinc-200 shadow-md text-zinc-700 hover:text-zinc-950 hover:scale-105 transition-transform flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* 3D Perspective Stage (Spine-Facing Arc) */}
        <div className="relative flex-1 flex items-center justify-center [perspective:1350px] pt-8 pb-10">
          <div className="relative w-[62px] sm:w-[68px] h-[284px] sm:h-[302px] [transform-style:preserve-3d]">
            {spinState
              ? spinState.reel.map((reelItem, i) => (
                  <SpinReelCard
                    key={`${i}-${reelItem.id}`}
                    item={reelItem}
                    initialOffset={i - spinState.startPos}
                    registerRef={(el) => {
                      spinCardRefs.current[i] = el;
                    }}
                  />
                ))
              : arcSlots.map(({ item, index, offset }) => (
                  <BookArcCard
                    key={item.id}
                    item={item}
                    index={index}
                    offset={offset}
                    isPicked={item.id === pickedId}
                    isLocated={item.id === locatedId}
                    isSettling={isSettling}
                    onPickCard={handlePickCard}
                  />
                ))}
          </div>
        </div>

        {/* Bottom Scrubber Bar */}
        <div className="relative z-30 px-5 py-2.5 bg-white/90 border-t border-amber-200/50 flex items-center justify-between gap-4 text-xs text-zinc-500">
          <span className="font-mono-num shrink-0">
            第 <strong className="text-zinc-900">{isSpinning ? '?' : activeIndex + 1}</strong> / {items.length} 部
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, items.length - 1)}
            value={activeIndex}
            onChange={(e) => {
              const nextIdx = Number(e.target.value);
              clearSpinTimers();
              setIsSpinning(false);
              setActiveIndex(nextIdx);
              if (scrubSyncTimerRef.current !== null) {
                window.clearTimeout(scrubSyncTimerRef.current);
              }
              scrubSyncTimerRef.current = window.setTimeout(() => {
                if (items[nextIdx]) onSelect(items[nextIdx].id);
              }, 75);
            }}
            className="flex-1 max-w-md accent-indigo-600 cursor-pointer"
            aria-label="滑动定位书架作品"
          />
          <button
            type="button"
            onClick={handleSpinRandom}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900 shrink-0"
          >
            <RotateCw className={`w-3 h-3 ${isSpinning ? 'animate-spin' : ''}`} />
            <span>换一部</span>
          </button>
        </div>
      </div>

      {/* Focused Spotlight Detail & Quick Actions (keeps mystery while spinning) */}
      {isSpinning ? (
        <div className="bg-white border border-indigo-200/80 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs min-h-[104px]">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div className="w-2 self-stretch rounded-full shrink-0 bg-gradient-to-b from-indigo-500 via-violet-500 to-rose-500 animate-pulse" />
            <div className="min-w-0 space-y-2 flex-1">
              <div className="flex items-center flex-wrap gap-2">
                <span className="font-editorial text-lg font-bold text-zinc-800 tracking-wide">
                  下一部会是什么呢…
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-violet-200 bg-violet-50 text-violet-700 text-[11px] font-medium">
                  <Dices className="w-3 h-3 animate-spin" />
                  书架转动揭晓中
                </span>
              </div>

              <div className="flex items-center flex-wrap gap-2 text-xs text-zinc-400">
                <span className="inline-block w-16 h-3 rounded bg-zinc-100 animate-pulse" />
                <span>·</span>
                <span className="inline-block w-10 h-3 rounded bg-zinc-100 animate-pulse" />
                <span>·</span>
                <span className="font-mono-num text-zinc-400">?? / ??</span>
              </div>

              <p className="text-xs text-zinc-400 italic">保持神秘，马上停下来揭晓结果…</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-400 select-none">
              <Sparkles className="w-3.5 h-3.5 text-violet-400 animate-pulse" />
              等待落定…
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-zinc-200/90 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs min-h-[104px]">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-2 self-stretch rounded-full shrink-0"
              style={{ backgroundColor: focusedSwatch }}
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center flex-wrap gap-2">
                <h3 className="font-editorial text-lg font-bold text-zinc-950 truncate">
                  {focusedItem.title}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${focusedStatus.pillClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${focusedStatus.dot}`} />
                  {focusedStatus.label}
                </span>
                {focusedItem.id === pickedId && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500 text-white text-[11px] font-medium">
                    <Sparkles className="w-3 h-3" /> 刚才随机抽中
                  </span>
                )}
              </div>

              <div className="flex items-center flex-wrap gap-2 text-xs text-zinc-500">
                <span>{focusedItem.seriesName || '独立作品'}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                  <SeriesHierarchyIcon kind={focusedItem.entryKind} size="xs" />
                  <span>{entryKindLabel(focusedItem.entryKind)}</span>
                </span>
                <span>·</span>
                <span className="font-mono-num text-zinc-700">
                  {focusedTrack ? `${focusedTrack.watched}/${focusedTrack.total}${focusedTrack.unit || '集'}` : '0/0集'}
                </span>
                {!focusedItem.isMediaOnly && focusedItem.stockEp > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-700 font-medium font-mono-num">囤 {focusedItem.stockEp} 集</span>
                  </>
                )}
              </div>

              {focusedItem.storyTimelineDesc && (
                <p className="text-xs text-zinc-600 line-clamp-2">{focusedItem.storyTimelineDesc}</p>
              )}
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {focusedItem.resolvedLinks.length > 0 && (
              <ReadLinks
                links={focusedItem.resolvedLinks}
                fallbackLabel={focusedItem.isMediaOnly ? '阅读' : '观看'}
                localOpenMode={localOpenMode}
                openerCfg={openerCfg}
                onToast={onToast}
                maxVisible={2}
                onLinkSelect={() => onSelect(focusedItem.id)}
              />
            )}

            {focusedCanPlus && (
              <button
                type="button"
                onClick={() => {
                  if (focusedItem.isMediaOnly) {
                    onPlusLit(focusedItem.id, focusedTrack.litKey || 'primary');
                  } else {
                    onPlusMain(focusedItem.id);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-600 hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />1{focusedTrack.unit || '集'}
              </button>
            )}

            <button
              type="button"
              onClick={() => (onOpenDetail ? onOpenDetail(focusedItem.id) : onSelect(focusedItem.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-50 text-zinc-700 border border-zinc-200 rounded-lg hover:bg-zinc-100 transition-colors"
            >
              <Eye className="w-3.5 h-3.5 text-rose-600" /> 详情
            </button>

            <button
              type="button"
              onClick={() => onEdit(focusedItem)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-sky-400" /> 编辑
            </button>
          </div>
        </div>
      )}

      {/* Centered Bilingual Philosophical Quote Below Curved Bookshelf & Selected Anime */}
      {(() => {
        const quote = PHILOSOPHICAL_QUOTES[quoteIndex] || PHILOSOPHICAL_QUOTES[0];
        return (
          <div className="pt-4 pb-6 px-4 text-center max-w-4xl mx-auto select-text">
            <p className="font-editorial italic text-sm sm:text-[15px] text-zinc-700 leading-relaxed tracking-[0.01em]">
              {quote.en}
            </p>
            <p className="mt-1 text-xs sm:text-[13px] text-zinc-500 leading-relaxed">
              {quote.zh}
            </p>
          </div>
        );
      })()}
    </div>
  );
});
