import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  BarChart3,
  BookMarked,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  Flag,
  GitBranch,
  Globe,
  Heart,
  Info,
  Link2,
  LocateFixed,
  Mic,
  PanelRightClose,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EnrichedAnime,
  EpisodeInfo,
  EpisodeMarkKind,
  EpisodeMarkPoint,
  ExtraEpisodeDetail,
  LinkItem,
  OpenerConfig,
  SeriesSource,
} from '../types';
import { hasPlaybackUrl } from '../utils/animeSites';
import { formatDate, formatHM, isFullDateStr } from '../utils/date';
import { isLocalPath, openExternalOrLocalLink } from '../utils/links';
import {
  entryKindLabel,
  getEpisodeInfo,
  getExtraEpisodeDetail,
  getExtraEpisodeSubLabel,
  getExtraTrackPalette,
  hasAnyEpisodeInfo,
  mediaFormatLabel,
  SPINOFF_RELATION_LABELS,
} from '../utils/metrics';
import {
  filterPickedVolEntries,
  getVolEntries,
  normalizeVolumes,
  volumeLabel,
  volumeSummaryText,
} from '../utils/series';
import { AnimeLinkFinderModal } from './AnimeLinkFinderModal';
import { LinkListEditor, ReadLinks } from './ReadLinks';

export type InspectorTab = 'overview' | 'episodes' | 'info';

interface InspectorPanelProps {
  item: EnrichedAnime | null;
  seriesSources: SeriesSource[];
  activeTab: InspectorTab;
  onTabChange: (t: InspectorTab) => void;
  localOpenMode: string;
  openerCfg: OpenerConfig;
  onEdit: (item: EnrichedAnime, options?: { focusSection?: 'extras' }) => void;
  onDelete: (item: EnrichedAnime) => void;
  onAddSubSpinoff: (item: EnrichedAnime) => void;
  onAddPart: (seriesName: string) => void;
  onSelectAnime: (id: string) => void;
  onPlusMain: (id: string) => void;
  onCatchUpMain: (id: string) => void;
  onPlusPart: (id: string, partIdx: number) => void;
  onCatchUpPart: (id: string, partIdx: number) => void;
  onPlusTrackType: (id: string, trackType: string) => void;
  onFinishTrackType: (id: string, trackType: string) => void;
  onToggleExtra: (id: string, exIdx: number) => void;
  onPlusLit: (id: string, litKey: 'primary' | 'manga') => void;
  onFinishLit: (id: string, litKey: 'primary' | 'manga') => void;
  onSetWatchedEp: (id: string, nextWatched: number) => void;
  onUpdateEpisodeInfo: (animeId: string, epNo: number, updater: (prev: EpisodeInfo) => EpisodeInfo) => void;
  onSetExtraWatched: (animeId: string, extraIdx: number, nextWatched: number) => void;
  onUpdateExtraEpisodeDetail: (
    animeId: string,
    extraIdx: number,
    subIdx: number,
    updater: (prev: ExtraEpisodeDetail) => ExtraEpisodeDetail
  ) => void;
  onJumpSource: (
    sourceId: string,
    sourceTitle: string,
    animeId?: string,
    extraIdx?: number | null,
    previewScope?: 'all' | 'main'
  ) => void;
  onLocateInBoard?: (id: string) => void;
  selectedVoiceActors?: string[];
  onFilterByVoiceActor?: (va: string) => void;
  onAddAnimeLink?: (animeId: string, link: LinkItem) => void;
  onCollapse?: () => void;
  onToast: (msg: string) => void;
}

type EditingEpisodeTarget =
  | { kind: 'main'; epNo: number }
  | { kind: 'extra'; extraIdx: number; subIdx: number }
  | null;

interface MiniCalEvent {
  label: string;
  time: string;
  isExtra?: boolean;
  isWatched: boolean;
  isAired: boolean;
  epNo?: number;
}

interface EpHoverPreview {
  epLabel: string;
  trackLabel?: string;
  isExtra?: boolean;
  extraType?: string;
  isWatched: boolean;
  isAired: boolean;
  title: string;
  intro: string;
  marks?: EpisodeMarkKind[];
  markNote?: string;
  markPoints?: EpisodeMarkPoint[];
  linksCount: number;
  notesCount: number;
  left: number;
  top: number;
  placeAbove: boolean;
}

function parseYMFromStr(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr || !/^\d{4}-\d{2}/.test(dateStr)) return null;
  const [y, m] = dateStr.split('-').map(Number);
  if (!y || !m) return null;
  return { year: y, month: m - 1 };
}

export const InspectorPanel: React.FC<InspectorPanelProps> = React.memo(({
  item,
  seriesSources,
  activeTab,
  onTabChange,
  localOpenMode,
  openerCfg,
  onEdit,
  onDelete,
  onAddSubSpinoff,
  onAddPart,
  onSelectAnime,
  onPlusMain,
  onCatchUpMain,
  onPlusPart,
  onCatchUpPart,
  onPlusTrackType,
  onFinishTrackType,
  onToggleExtra: _onToggleExtra,
  onPlusLit,
  onFinishLit,
  onSetWatchedEp,
  onUpdateEpisodeInfo,
  onSetExtraWatched,
  onUpdateExtraEpisodeDetail,
  onJumpSource,
  onLocateInBoard,
  selectedVoiceActors = [],
  onFilterByVoiceActor,
  onAddAnimeLink,
  onCollapse,
  onToast,
}) => {
  const [editingTarget, setEditingTarget] = useState<EditingEpisodeTarget>(null);
  const [linkFinderOpen, setLinkFinderOpen] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftIntro, setDraftIntro] = useState('');
  const [draftMarkNote, setDraftMarkNote] = useState('');
  const [epMarkFilters, setEpMarkFilters] = useState<EpisodeMarkKind[]>([]);
  const [newPointKind, setNewPointKind] = useState<EpisodeMarkKind>('key');
  const [newPointTime, setNewPointTime] = useState('');
  const [newPointDesc, setNewPointDesc] = useState('');
  const [editingPointId, setEditingPointId] = useState<string | null>(null);
  const [editPointTime, setEditPointTime] = useState('');
  const [editPointDesc, setEditPointDesc] = useState('');
  const isComposingTitleRef = useRef(false);
  const isComposingIntroRef = useRef(false);
  const isComposingMarkNoteRef = useRef(false);
  const [miniCalMonth, setMiniCalMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalDate, setSelectedCalDate] = useState<string>('');
  const [hoverPreview, setHoverPreview] = useState<EpHoverPreview | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const sourceMap = new Map(seriesSources.map((s) => [s.id, s]));

  const clearHoverPreview = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverPreview(null);
  };

  const scheduleHoverPreview = (
    el: HTMLElement,
    payload: Omit<EpHoverPreview, 'left' | 'top' | 'placeAbove'>
  ) => {
    if (
      !payload.title &&
      !payload.intro &&
      !payload.markNote &&
      (!payload.marks || payload.marks.length === 0) &&
      (!payload.markPoints || payload.markPoints.length === 0) &&
      payload.linksCount === 0 &&
      payload.notesCount === 0
    ) {
      clearHoverPreview();
      return;
    }
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
    }
    const rect = el.getBoundingClientRect();
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      const popWidth = 276;
      const left = Math.max(
        12,
        Math.min(window.innerWidth - popWidth - 12, rect.left + rect.width / 2 - popWidth / 2)
      );
      const placeAbove = rect.top > 180;
      const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
      setHoverPreview({ ...payload, left, top, placeAbove });
    }, 160);
  };

  useEffect(() => {
    const dismiss = () => clearHoverPreview();
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    clearHoverPreview();
    setLinkFinderOpen(false);
  }, [item?.id, activeTab]);

  const airDateMap = useMemo(() => {
    const map = new Map<string, MiniCalEvent[]>();
    if (!item || item.isMediaOnly) return map;
    const now = new Date();

    item.epSchedule.forEach((entry) => {
      const dateKey = formatDate(entry.dateTime);
      const isWatched = entry.epNo - item.startEp < item.watchedEp;
      const isAired = now >= entry.dateTime;
      const arr = map.get(dateKey) || [];
      arr.push({
        label: `第${entry.epNo}集`,
        time: formatHM(entry.dateTime),
        isWatched,
        isAired,
        epNo: entry.epNo,
      });
      map.set(dateKey, arr);
    });

    item.extraEpisodes.forEach((ex) => {
      if (!isFullDateStr(ex.airDate)) return;
      const arr = map.get(ex.airDate) || [];
      arr.push({
        label: ex.count > 1 ? `${ex.epNo} (${ex.count}集)` : ex.epNo,
        time: '特典',
        isExtra: true,
        isWatched: ex.watched >= ex.count,
        isAired: ex.airedCount >= ex.count,
      });
      map.set(ex.airDate, arr);
    });

    if (map.size === 0 && item.actualStartStr && /^\d{4}-\d{2}-\d{2}$/.test(item.actualStartStr)) {
      map.set(item.actualStartStr, [
        {
          label: '首播日',
          time: item.effectivePremiereTime || '',
          isWatched: item.watchedEp > 0 || item.status === '已看完',
          isAired: true,
        },
      ]);
    }
    return map;
  }, [item]);

  const extraWatchLinkGroups = useMemo(() => {
    if (!item) return [] as Array<{ key: string; type: string; label: string; links: LinkItem[] }>;
    const groups: Array<{ key: string; type: string; label: string; links: LinkItem[] }> = [];
    item.extraEpisodes.forEach((ex) => {
      const seenUrls = new Set<string>();
      const topLinks = (ex.links || []).filter((l) => {
        const u = (l.url || '').trim();
        if (!u || seenUrls.has(u)) return false;
        seenUrls.add(u);
        return true;
      });
      if (topLinks.length > 0) {
        groups.push({
          key: `ex-${ex.idx}`,
          type: ex.type,
          label: ex.title ? `${ex.epNo} · ${ex.title}` : ex.epNo,
          links: topLinks,
        });
      }
      if (ex.episodeDetails) {
        Object.entries(ex.episodeDetails).forEach(([k, detail]) => {
          const subIdx = Number(k);
          if (!Number.isInteger(subIdx) || subIdx < 0 || !detail?.links?.length) return;
          const subLinks = detail.links.filter((l) => {
            const u = (l.url || '').trim();
            if (!u || seenUrls.has(u)) return false;
            seenUrls.add(u);
            return true;
          });
          if (subLinks.length > 0) {
            const subLabel = getExtraEpisodeSubLabel(ex, subIdx);
            groups.push({
              key: `ex-${ex.idx}-sub-${subIdx}`,
              type: ex.type,
              label: detail.title ? `${subLabel} · ${detail.title}` : subLabel,
              links: subLinks,
            });
          }
        });
      }
    });
    return groups;
  }, [item]);

  const extraAdaptEntries = useMemo(() => {
    if (!item) return [];
    return item.extraEpisodes.filter((ex) => {
      const hasRange = Boolean((ex.adaptRange || '').trim());
      const hasVols =
        (Array.isArray(ex.adaptedVolumeIds) && ex.adaptedVolumeIds.length > 0) ||
        (Array.isArray(ex.adaptedVolumes) && ex.adaptedVolumes.length > 0);
      const hasNotes = (Array.isArray(ex.notes) && ex.notes.length > 0) || Boolean(ex.note?.trim());
      return hasRange || hasVols || hasNotes;
    });
  }, [item]);

  useEffect(() => {
    setEditingTarget(null);
    setNewNoteText('');
    setEpMarkFilters([]);
  }, [item?.id]);

  useEffect(() => {
    isComposingTitleRef.current = false;
    isComposingIntroRef.current = false;
    isComposingMarkNoteRef.current = false;
    setDraftTitle('');
    setDraftIntro('');
    setDraftMarkNote('');
    setNewPointTime('');
    setNewPointDesc('');
    setEditingPointId(null);
    setEditPointTime('');
    setEditPointDesc('');
    if (!item || !editingTarget) {
      return;
    }
    if (editingTarget.kind === 'main') {
      const info = getEpisodeInfo(item, editingTarget.epNo);
      setDraftTitle(info?.title || '');
      setDraftIntro(info?.intro || '');
      setDraftMarkNote(info?.markNote || '');
      setNewPointKind(info?.marks?.includes('favorite') && !info?.marks?.includes('key') ? 'favorite' : 'key');
    } else {
      const ex = item.extraEpisodes.find((e) => e.idx === editingTarget.extraIdx);
      const detail = ex ? getExtraEpisodeDetail(ex, editingTarget.subIdx) : null;
      setDraftTitle(detail?.title || '');
      setDraftIntro(detail?.intro || '');
      setDraftMarkNote(detail?.markNote || '');
      setNewPointKind(
        detail?.marks?.includes('favorite') && !detail?.marks?.includes('key') ? 'favorite' : 'key'
      );
    }
  }, [
    item?.id,
    editingTarget?.kind,
    editingTarget?.kind === 'main' ? editingTarget.epNo : -1,
    editingTarget?.kind === 'extra' ? editingTarget.extraIdx : -1,
    editingTarget?.kind === 'extra' ? editingTarget.subIdx : -1,
  ]);

  useEffect(() => {
    if (!item || item.isMediaOnly) {
      setSelectedCalDate('');
      return;
    }
    const now = new Date();
    const curYmPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayKey = formatDate(now);
    const allKeys = Array.from(airDateMap.keys()).sort();

    let nextMonth = { year: now.getFullYear(), month: now.getMonth() };
    let nextSelected = '';

    if (allKeys.some((k) => k.startsWith(curYmPrefix))) {
      nextSelected = airDateMap.has(todayKey)
        ? todayKey
        : allKeys.find((k) => k.startsWith(curYmPrefix) && k >= todayKey) ||
          allKeys.find((k) => k.startsWith(curYmPrefix)) ||
          '';
    } else {
      const nextUpcoming = allKeys.find((k) => k >= todayKey);
      const fallbackKey = nextUpcoming || allKeys[allKeys.length - 1] || item.actualStartStr;
      const parsed = parseYMFromStr(fallbackKey);
      if (parsed) nextMonth = parsed;
      nextSelected = nextUpcoming || allKeys[0] || '';
    }

    setMiniCalMonth(nextMonth);
    setSelectedCalDate(nextSelected);
  }, [item?.id, airDateMap]);

  if (!item) {
    return (
      <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 bg-white border-l border-zinc-200/90 flex flex-col h-full">
        {onCollapse && (
          <div className="px-5 pt-4 pb-2 flex justify-end">
            <button
              type="button"
              onClick={onCollapse}
              title="收起右侧详细信息"
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition-colors"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>
        )}
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-400">
          <p className="text-sm">点击左侧任意作品卡片或表格行，在此查看详细排期、逐集信息与改编来源。</p>
        </div>
      </aside>
    );
  }

  const primaryTrack = item.progressTracks[0];
  const editingMainInfo =
    editingTarget?.kind === 'main'
      ? getEpisodeInfo(item, editingTarget.epNo) || {
          epNo: editingTarget.epNo,
          title: '',
          intro: '',
          links: [],
          notes: [],
        }
      : null;

  const editingExtraObj =
    editingTarget?.kind === 'extra'
      ? item.extraEpisodes.find((ex) => ex.idx === editingTarget.extraIdx) || null
      : null;
  const editingExtraSubIdx = editingTarget?.kind === 'extra' ? editingTarget.subIdx : 0;
  const editingExtraDetail = editingExtraObj
    ? getExtraEpisodeDetail(editingExtraObj, editingExtraSubIdx)
    : null;
  const editingExtraLabel = editingExtraObj
    ? getExtraEpisodeSubLabel(editingExtraObj, editingExtraSubIdx)
    : '';

  const trackBarColors = (
    isMain: boolean,
    isLitOnly?: boolean,
    extraType?: string
  ): { watched: string; aired: string } => {
    if (isLitOnly) return { watched: 'bg-amber-600', aired: 'bg-amber-200' };
    if (!isMain) {
      const p = getExtraTrackPalette(extraType);
      return { watched: p.bar, aired: p.aired };
    }
    if (item.status === '已看完') return { watched: 'bg-indigo-600', aired: 'bg-indigo-200' };
    if (item.isReadyToBinge) return { watched: 'bg-emerald-600', aired: 'bg-emerald-200' };
    if (item.status === '追更中') return { watched: 'bg-rose-600', aired: 'bg-rose-200' };
    if (item.status === '养肥中') return { watched: 'bg-amber-600', aired: 'bg-amber-200' };
    return { watched: 'bg-zinc-600', aired: 'bg-zinc-300' };
  };

  return (
    <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 bg-white border-l border-zinc-200/90 flex flex-col h-full">
      {/* Header */}
      <div className="px-6 pt-5 pb-3 border-b border-zinc-200/70">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-editorial text-xl font-bold text-zinc-900 leading-snug truncate">
              {item.title}
            </h2>
            <div className="text-xs text-zinc-500 mt-0.5 truncate">
              {item.seriesName || '独立作品'} · {entryKindLabel(item.entryKind)} · {mediaFormatLabel(item.mediaFormat)}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onLocateInBoard && (
              <button
                type="button"
                onClick={() => onLocateInBoard(item.id)}
                title="锁定并定位到主界面中的当前番剧"
                className="px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50/80 hover:bg-indigo-600 hover:text-white border border-indigo-200 rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <LocateFixed className="w-3 h-3" /> 锁定
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-50 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 border border-zinc-200 rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3 h-3 text-sky-600" /> 编辑
            </button>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title="收起右侧详细信息"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition-colors"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Underline Tabs with semantic icon colors */}
        <div className="flex items-center gap-5 mt-4 -mb-3">
          {(
            [
              { id: 'overview', label: '进度与排期', icon: BarChart3, color: 'text-indigo-600' },
              ...(!item.isMediaOnly
                ? [
                    {
                      id: 'episodes',
                      label:
                        item.extraTotalCount > 0
                          ? `各集详情 (${item.totalEp}+${item.extraTotalCount})`
                          : `各集详情 (${item.totalEp})`,
                      icon: Film,
                      color: 'text-teal-600',
                    },
                  ]
                : []),
              {
                id: 'info',
                label:
                  !item.isMediaOnly && item.adaptations.length > 0
                    ? `改编与信息 (${item.adaptations.length})`
                    : '改编与信息',
                icon: Info,
                color: 'text-amber-600',
              },
            ] as const
          ).map((t) => {
            const IconComp = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id as InspectorTab)}
                className={`pb-2.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-zinc-900 text-zinc-900'
                    : 'border-transparent text-zinc-400 hover:text-zinc-700'
                }`}
              >
                <IconComp className={`w-3.5 h-3.5 ${active ? t.color : 'text-zinc-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspector Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {activeTab === 'overview' && (
          <>
            {/* 2-Card Contrast Summary */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-zinc-950 text-white rounded-xl p-4 flex flex-col justify-between min-h-[132px]">
                <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono-num">
                  <span>{item.isMediaOnly ? 'READ' : 'WATCHED'}</span>
                  <span>{item.groupYear}</span>
                </div>
                <div className="font-mono-num text-3xl font-semibold tracking-tight my-1">
                  {primaryTrack ? `${primaryTrack.watched}/${primaryTrack.total}` : '0/0'}
                  <span className="text-xs font-normal text-zinc-400 ml-1">{primaryTrack?.unit || '集'}</span>
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {item.isMediaOnly ? item.litSerialStatus : `已播 ${item.airedEp}/${item.totalEp} 集`}
                </div>
              </div>

              <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-4 flex flex-col justify-between min-h-[132px]">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>囤积与状态</span>
                  <span
                    className={`font-medium ${
                      item.isReadyToBinge
                        ? 'text-emerald-700'
                        : item.status === '追更中'
                        ? 'text-rose-600'
                        : item.status === '养肥中'
                        ? 'text-amber-700'
                        : 'text-zinc-700'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <div className="font-editorial text-xl font-bold text-zinc-900 my-1">
                  {item.isMediaOnly
                    ? item.stockEp > 0
                      ? `待读 ${item.stockEp}`
                      : '已读平'
                    : item.stockEp > 0
                    ? `共囤 ${item.stockEp} 集`
                    : '已追平'}
                </div>
                <div className="text-[11px] text-zinc-500 line-clamp-2">
                  {item.bingeForecastText || item.countdownText}
                </div>
              </div>
            </div>

            {/* Progress Tracks Control List */}
            <div className="border border-zinc-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                <span className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                  分轨进度控制
                </span>
                <span className="text-[11px] text-zinc-400 font-mono-num">{item.progressTracks.length} 条轨道</span>
              </div>

              {item.progressTracks.map((tr) => {
                const pct = tr.total > 0 ? Math.min(100, Math.round((tr.watched / tr.total) * 100)) : 0;
                const airedPct = tr.total > 0 ? Math.min(100, Math.round((tr.aired / tr.total) * 100)) : 0;
                const extraPalette =
                  !tr.isMain && !tr.isLitOnly ? getExtraTrackPalette(tr.extraType || tr.key) : null;
                const barColors = trackBarColors(tr.isMain, tr.isLitOnly, tr.extraType || tr.key);
                return (
                  <div key={tr.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-semibold ${
                            extraPalette ? extraPalette.text : 'text-zinc-900'
                          }`}
                        >
                          {tr.label}
                        </span>
                        <span className="font-mono-num text-zinc-500">
                          {tr.watched}/{tr.total}
                          {tr.unit || '集'}
                          {!tr.isLitOnly && ` · 播${tr.aired}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {tr.watched < tr.total ? (
                          tr.isLitOnly ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onPlusLit(item.id, tr.litKey || 'primary')}
                                className="px-2 py-0.5 text-[11px] font-mono-num bg-amber-600 text-white rounded hover:bg-amber-700"
                              >
                                +1{tr.unit || '卷'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onFinishLit(item.id, tr.litKey || 'primary')}
                                className="px-2 py-0.5 text-[11px] bg-zinc-100 text-zinc-700 rounded hover:bg-zinc-200"
                              >
                                全读
                              </button>
                            </>
                          ) : tr.isMain && !tr.isPartSegment ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onPlusMain(item.id)}
                                className="px-2 py-0.5 text-[11px] font-mono-num bg-zinc-900 text-white rounded hover:bg-zinc-700"
                              >
                                +1集
                              </button>
                              {tr.aired > tr.watched && (
                                <button
                                  type="button"
                                  onClick={() => onCatchUpMain(item.id)}
                                  className="px-2 py-0.5 text-[11px] bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-600 hover:text-white transition-colors"
                                >
                                  追平
                                </button>
                              )}
                            </>
                          ) : tr.isMain && tr.isPartSegment ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onPlusPart(item.id, tr.partIdx || 1)}
                                className="px-2 py-0.5 text-[11px] font-mono-num bg-zinc-900 text-white rounded hover:bg-zinc-700"
                              >
                                +1集
                              </button>
                              {tr.aired > tr.watched && (
                                <button
                                  type="button"
                                  onClick={() => onCatchUpPart(item.id, tr.partIdx || 1)}
                                  className="px-2 py-0.5 text-[11px] bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-600 hover:text-white transition-colors"
                                >
                                  追平
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onPlusTrackType(item.id, tr.key)}
                                className={`px-2 py-0.5 text-[11px] font-mono-num rounded transition-colors ${
                                  extraPalette
                                    ? extraPalette.btnSolid
                                    : 'bg-teal-600 text-white hover:bg-teal-700'
                                }`}
                              >
                                +1
                              </button>
                              {tr.aired > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onFinishTrackType(item.id, tr.key)}
                                  className="px-2 py-0.5 text-[11px] bg-zinc-100 text-zinc-700 rounded hover:bg-zinc-200"
                                >
                                  全看
                                </button>
                              )}
                            </>
                          )
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-medium">已完成</span>
                        )}
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden relative">
                      {!tr.isLitOnly && (
                        <div
                          className={`absolute inset-y-0 left-0 ${barColors.aired} transition-all`}
                          style={{ width: `${airedPct}%` }}
                        />
                      )}
                      <div
                        className={`absolute inset-y-0 left-0 ${barColors.watched} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {tr.isLitOnly && tr.volumes && tr.volumes.length > 0 && (
                      <details className="pt-1 text-[11px] text-zinc-600">
                        <summary className="cursor-pointer font-medium text-zinc-700">
                          分卷目录（{volumeSummaryText(tr.volumes)}）
                        </summary>
                        <div className="mt-1.5 space-y-1 max-h-40 overflow-y-auto pr-1">
                          {normalizeVolumes(tr.volumes).map((v, vi) => {
                            const isRead = v.kind === '正卷' && vi < tr.watched;
                            return (
                              <div key={vi} className="flex items-start gap-1.5 py-0.5 border-b border-zinc-100 last:border-b-0">
                                <span className={isRead ? 'text-emerald-700 font-medium' : 'text-zinc-500'}>
                                  {isRead ? '✓' : '·'} {volumeLabel(v.kind, vi + 1, tr.unit)}
                                </span>
                                <span className="text-zinc-800">{v.name}</span>
                              </div>
                            );
                          })}
                        </div>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Compact Broadcast Mini Calendar & Schedule Summary */}
            {!item.isMediaOnly && (() => {
              const { year, month } = miniCalMonth;
              const firstDay = new Date(year, month, 1);
              const startOffset = (firstDay.getDay() + 6) % 7;
              const daysInMonth = new Date(year, month + 1, 0).getDate();
              const todayStr = formatDate(new Date());
              const ymPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
              const monthEventKeys = Array.from(airDateMap.keys())
                .filter((k) => k.startsWith(ymPrefix))
                .sort();
              const startYm = parseYMFromStr(item.actualStartStr);
              const endYm = parseYMFromStr(item.endDateStr);
              const nowDate = new Date();
              const selectedDayEvents = selectedCalDate ? airDateMap.get(selectedCalDate) || [] : [];

              const shiftMonth = (delta: number) => {
                const d = new Date(year, month + delta, 1);
                setMiniCalMonth({ year: d.getFullYear(), month: d.getMonth() });
              };

              return (
                <div className="border border-zinc-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-teal-600" />
                      播出日历与排期
                    </span>
                    <div className="flex items-center gap-1">
                      {startYm && (startYm.year !== year || startYm.month !== month) && (
                        <button
                          type="button"
                          onClick={() => setMiniCalMonth(startYm)}
                          className="px-1.5 py-0.5 text-[10px] rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-600"
                        >
                          首播月
                        </button>
                      )}
                      {(nowDate.getFullYear() !== year || nowDate.getMonth() !== month) && (
                        <button
                          type="button"
                          onClick={() =>
                            setMiniCalMonth({ year: nowDate.getFullYear(), month: nowDate.getMonth() })
                          }
                          className="px-1.5 py-0.5 text-[10px] rounded bg-rose-50 hover:bg-rose-100 text-rose-700"
                        >
                          本月
                        </button>
                      )}
                      {endYm &&
                        !item.isManualCompleted &&
                        (endYm.year !== year || endYm.month !== month) &&
                        (!startYm || endYm.year !== startYm.year || endYm.month !== startYm.month) && (
                          <button
                            type="button"
                            onClick={() => setMiniCalMonth(endYm)}
                            className="px-1.5 py-0.5 text-[10px] rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-600"
                          >
                            完结月
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Month Navigation */}
                  <div className="flex items-center justify-between bg-zinc-50 border border-zinc-200/80 rounded-lg px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      className="p-1 rounded hover:bg-white text-zinc-500 hover:text-zinc-900 transition-colors"
                      aria-label="上一月"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="font-mono-num text-xs font-semibold text-zinc-900">
                      {year}年 {month + 1}月
                      {monthEventKeys.length > 0 && (
                        <span
                          className="ml-1.5 text-[10px] font-normal text-teal-700 cursor-help"
                          title={`当前选中的这部作品在 ${year} 年 ${month + 1} 月共有 ${monthEventKeys.length} 个播出日（含正片或特典）`}
                        >
                          ({monthEventKeys.length}天有播)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      className="p-1 rounded hover:bg-white text-zinc-500 hover:text-zinc-900 transition-colors"
                      aria-label="下一月"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Mini 7-Column Calendar Grid (Monday First) */}
                  <div>
                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-zinc-400 mb-1">
                      {(['一', '二', '三', '四', '五', '六', '日'] as const).map((wd) => (
                        <div key={wd} className="py-0.5">
                          {wd}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: startOffset }, (_, i) => (
                        <div key={`pad-${i}`} className="h-8" />
                      ))}
                      {Array.from({ length: daysInMonth }, (_, i) => {
                        const day = i + 1;
                        const dateKey = `${ymPrefix}-${String(day).padStart(2, '0')}`;
                        const evs = airDateMap.get(dateKey) || [];
                        const hasEvents = evs.length > 0;
                        const isToday = dateKey === todayStr;
                        const isSelected = dateKey === selectedCalDate;
                        const hasExtra = evs.some((e) => e.isExtra);
                        const allWatched = hasEvents && evs.every((e) => e.isWatched);
                        const hasAiredUnwatched = hasEvents && evs.some((e) => e.isAired && !e.isWatched);

                        const firstMain = evs.find((e) => !e.isExtra && typeof e.epNo === 'number');
                        const badgeText = firstMain
                          ? evs.filter((e) => !e.isExtra).length > 1
                            ? `${firstMain.epNo}~`
                            : `E${firstMain.epNo}`
                          : hasExtra
                          ? 'SP'
                          : '';

                        let cellTone = 'text-zinc-500 hover:bg-zinc-50';
                        if (hasEvents) {
                          if (allWatched) {
                            cellTone = 'bg-indigo-50 text-indigo-800 border-indigo-200 font-semibold';
                          } else if (hasAiredUnwatched) {
                            cellTone = 'bg-emerald-500 text-white border-emerald-600 font-semibold shadow-2xs';
                          } else if (hasExtra && !firstMain) {
                            cellTone = 'bg-violet-50 text-violet-800 border-violet-200 font-semibold';
                          } else {
                            cellTone = 'bg-sky-50 text-sky-800 border-sky-200 font-semibold';
                          }
                        }

                        return (
                          <button
                            key={dateKey}
                            type="button"
                            onClick={() => setSelectedCalDate(dateKey)}
                            title={
                              hasEvents
                                ? `${dateKey}: ${evs.map((e) => `${e.label}${e.time ? ` ${e.time}` : ''}`).join(' / ')}`
                                : dateKey
                            }
                            className={`h-8 rounded-lg border text-[11px] font-mono-num flex flex-col items-center justify-center leading-none transition-all ${
                              hasEvents ? '' : 'border-transparent'
                            } ${cellTone} ${isToday ? 'ring-1 ring-rose-400' : ''} ${
                              isSelected ? 'ring-2 ring-zinc-900 ring-offset-1' : ''
                            }`}
                          >
                            <span>{day}</span>
                            {badgeText && (
                              <span
                                className={`text-[8px] mt-0.5 leading-none ${
                                  hasAiredUnwatched && !allWatched ? 'text-emerald-50' : 'opacity-80'
                                }`}
                              >
                                {badgeText}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Color Legend + Selected Day Inline Detail */}
                  <div className="flex items-center justify-between flex-wrap gap-2 text-[10px] text-zinc-500 pt-0.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-xs bg-indigo-200 border border-indigo-300" />
                        已看
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                        可看
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-xs bg-sky-200 border border-sky-300" />
                        待播
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-xs bg-violet-200 border border-violet-300" />
                        特典
                      </span>
                    </div>
                    {selectedCalDate && (
                      <span className="font-mono-num text-zinc-600">{selectedCalDate}</span>
                    )}
                  </div>

                  {selectedDayEvents.length > 0 && (
                    <div className="bg-zinc-50 border border-zinc-200/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0 truncate text-zinc-800">
                        <span className="font-mono-num text-zinc-500 mr-1.5">{selectedCalDate.slice(5)}</span>
                        {selectedDayEvents.map((ev, idx) => (
                          <span key={idx} className="mr-1.5">
                            <strong className={ev.isExtra ? 'text-violet-700' : 'text-zinc-900'}>{ev.label}</strong>
                            {ev.time && <span className="font-mono-num text-zinc-500 ml-0.5">{ev.time}</span>}
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => onTabChange('episodes')}
                        className="text-indigo-700 hover:text-indigo-900 font-medium shrink-0"
                      >
                        详情 →
                      </button>
                    </div>
                  )}

                  {/* Concise Schedule Summary */}
                  {!item.isManualCompleted && (
                    <div className="pt-2 border-t border-zinc-100 space-y-1.5">
                      <div className="flex justify-between text-zinc-600">
                        <span>首播日期</span>
                        <span className="font-mono-num text-zinc-900">
                          {item.actualStartStr} {item.actualStartWeekday} {item.effectivePremiereTime}
                        </span>
                      </div>
                      <div className="flex justify-between text-zinc-600">
                        <span>更新周期</span>
                        <span className="font-mono-num text-zinc-900">每 {item.cycle} 天</span>
                      </div>
                      <div className="flex justify-between text-zinc-600">
                        <span>预计完结</span>
                        <span className="font-mono-num text-zinc-900">
                          {item.endDateStr} {item.endWeekday} {item.finalRegularTime}
                        </span>
                      </div>
                      {item.hiatuses.length > 0 && (
                        <div className="pt-1 border-t border-zinc-100 text-amber-700">
                          断更记录：{item.hiatuses.length} 次（共顺延 {item.totalHiatusDays} 天）
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Subtle shortcut to view Adaptation Info */}
            {!item.isMediaOnly && item.adaptations.length > 0 && (
              <button
                type="button"
                onClick={() => onTabChange('info')}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-amber-200/80 bg-amber-50/50 hover:bg-amber-50 text-xs transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-medium text-amber-900">
                  <BookMarked className="w-3.5 h-3.5 text-amber-600" />
                  改编自 {item.adaptations.length} 部系列原作
                </span>
                <span className="text-amber-700">查看详情 →</span>
              </button>
            )}
          </>
        )}

        {activeTab === 'episodes' && !item.isMediaOnly && (() => {
          const activeMarks: EpisodeMarkKind[] = editingMainInfo
            ? editingMainInfo.marks || []
            : editingExtraDetail?.marks || [];
          const activeMarkPoints: EpisodeMarkPoint[] = editingMainInfo
            ? editingMainInfo.markPoints || []
            : editingExtraDetail?.markPoints || [];

          const toggleEpisodeMark = (mark: EpisodeMarkKind) => {
            const apply = (prevMarks?: EpisodeMarkKind[]): EpisodeMarkKind[] | undefined => {
              const cur = Array.isArray(prevMarks) ? [...prevMarks] : [];
              const next = cur.includes(mark) ? cur.filter((m) => m !== mark) : [...cur, mark];
              return next.length > 0 ? next : undefined;
            };
            const willAdd = !activeMarks.includes(mark);
            if (willAdd) setNewPointKind(mark);
            if (editingMainInfo) {
              onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({
                ...prev,
                marks: apply(prev.marks),
              }));
            } else if (editingExtraObj) {
              onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                ...prev,
                marks: apply(prev.marks),
              }));
            }
          };

          const commitMarkNote = (val: string) => {
            if (editingMainInfo) {
              onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({
                ...prev,
                markNote: val || undefined,
              }));
            } else if (editingExtraObj) {
              onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                ...prev,
                markNote: val || undefined,
              }));
            }
          };

          const updateActiveMarkPoints = (
            updater: (prevPoints: EpisodeMarkPoint[], prevMarks: EpisodeMarkKind[]) => {
              markPoints: EpisodeMarkPoint[];
              marks: EpisodeMarkKind[];
            }
          ) => {
            if (editingMainInfo) {
              onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => {
                const res = updater(prev.markPoints || [], prev.marks || []);
                return {
                  ...prev,
                  markPoints: res.markPoints.length > 0 ? res.markPoints : undefined,
                  marks: res.marks.length > 0 ? res.marks : undefined,
                };
              });
            } else if (editingExtraObj) {
              onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => {
                const res = updater(prev.markPoints || [], prev.marks || []);
                return {
                  ...prev,
                  markPoints: res.markPoints.length > 0 ? res.markPoints : undefined,
                  marks: res.marks.length > 0 ? res.marks : undefined,
                };
              });
            }
          };

          const handleAddMarkPoint = () => {
            const time = newPointTime.trim();
            const desc = newPointDesc.trim();
            if (!time && !desc) return;
            const point: EpisodeMarkPoint = {
              id: `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              kind: newPointKind,
              time,
              desc,
            };
            updateActiveMarkPoints((prevPoints, prevMarks) => ({
              markPoints: [...prevPoints, point],
              marks: prevMarks.includes(point.kind) ? prevMarks : [...prevMarks, point.kind],
            }));
            setNewPointTime('');
            setNewPointDesc('');
          };

          const getMarkCardStyle = (marks: EpisodeMarkKind[]) => {
            const hasKey = marks.includes('key');
            const hasFav = marks.includes('favorite');
            if (hasKey && hasFav) {
              return {
                topBar: 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400',
                card: 'border-amber-300/90 bg-gradient-to-br from-amber-50/60 via-white to-rose-50/55 hover:border-amber-400',
              };
            }
            if (hasKey) {
              return {
                topBar: 'bg-amber-400',
                card: 'border-amber-300/90 bg-amber-50/45 hover:border-amber-400',
              };
            }
            if (hasFav) {
              return {
                topBar: 'bg-rose-400',
                card: 'border-rose-300/85 bg-rose-50/45 hover:border-rose-400',
              };
            }
            return null;
          };

          const mainRows = Array.from({ length: item.totalEp }, (_, i) => {
            const epNo = item.startEp + i;
            const info = getEpisodeInfo(item, epNo);
            const marks: EpisodeMarkKind[] = info?.marks || [];
            return { i, epNo, info, marks };
          });

          const totalKeyCount =
            mainRows.filter((r) => r.marks.includes('key')).length +
            item.extraEpisodes.reduce((sum, ex) => {
              let c = 0;
              for (let s = 0; s < ex.count; s++) {
                if (getExtraEpisodeDetail(ex, s).marks?.includes('key')) c += 1;
              }
              return sum + c;
            }, 0);

          const totalFavCount =
            mainRows.filter((r) => r.marks.includes('favorite')).length +
            item.extraEpisodes.reduce((sum, ex) => {
              let c = 0;
              for (let s = 0; s < ex.count; s++) {
                if (getExtraEpisodeDetail(ex, s).marks?.includes('favorite')) c += 1;
              }
              return sum + c;
            }, 0);

          const effectiveFilters: EpisodeMarkKind[] = epMarkFilters.filter((k) =>
            k === 'key' ? totalKeyCount > 0 : totalFavCount > 0
          );
          const isFilterActive = effectiveFilters.length > 0;
          const toggleMarkFilter = (k: EpisodeMarkKind) => {
            setEpMarkFilters((prev) =>
              prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
            );
          };
          const matchesMarkFilters = (marks: EpisodeMarkKind[]) =>
            !isFilterActive || effectiveFilters.some((f) => marks.includes(f));

          const episodeDetailEditorEl =
            editingMainInfo || (editingExtraObj && editingExtraDetail) ? (
              <div className="border border-zinc-300 rounded-xl p-3.5 bg-zinc-50/80 space-y-2.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <strong className="text-xs font-semibold text-zinc-900">
                      {editingMainInfo
                        ? `第 ${editingMainInfo.epNo} 集 详情编辑`
                        : `${editingExtraLabel} (${editingExtraObj?.type}) 详情编辑`}
                    </strong>
                    {editingExtraObj?.airDate && (
                      <span className="text-[10px] font-mono-num text-zinc-500 bg-white border border-zinc-200 px-1.5 py-0.5 rounded shrink-0">
                        {editingExtraObj.airDate}
                      </span>
                    )}
                    {editingExtraObj &&
                      (editingExtraObj.adaptRange ||
                        (editingExtraObj.adaptedVolumeIds?.length || 0) > 0 ||
                        (editingExtraObj.adaptedVolumes?.length || 0) > 0) && (
                        <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded shrink-0">
                          改编：
                          {editingExtraObj.adaptRange ||
                            filterPickedVolEntries(
                              getVolEntries(
                                editingExtraObj.adaptSourceId
                                  ? sourceMap.get(editingExtraObj.adaptSourceId)
                                  : undefined
                              ),
                              editingExtraObj.adaptedVolumeIds,
                              editingExtraObj.adaptedVolumes
                            )
                              .map((en) => en.label)
                              .join('、')}
                        </span>
                      )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingTarget(null)}
                    className="text-xs text-zinc-500 hover:text-zinc-900 shrink-0"
                  >
                    收起
                  </button>
                </div>

                {/* Plot Highlight Marking Bar */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => toggleEpisodeMark('key')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeMarks.includes('key')
                          ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                          : 'bg-white border-zinc-200 text-zinc-600 hover:border-amber-300 hover:text-amber-700 hover:bg-amber-50/50'
                      }`}
                    >
                      <Flag className={`w-3 h-3 ${activeMarks.includes('key') ? 'fill-white' : ''}`} />
                      <span>关键剧情</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleEpisodeMark('favorite')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeMarks.includes('favorite')
                          ? 'bg-rose-500 border-rose-500 text-white shadow-xs'
                          : 'bg-white border-zinc-200 text-zinc-600 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50/50'
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${activeMarks.includes('favorite') ? 'fill-white' : ''}`} />
                      <span>感兴趣</span>
                    </button>
                  </div>
                  {/* Legacy single-line note (shown only if already filled) */}
                  {draftMarkNote && (
                    <input
                      type="text"
                      value={draftMarkNote}
                      onCompositionStart={() => {
                        isComposingMarkNoteRef.current = true;
                      }}
                      onCompositionEnd={(e) => {
                        isComposingMarkNoteRef.current = false;
                        const val = e.currentTarget.value;
                        setDraftMarkNote(val);
                        commitMarkNote(val);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftMarkNote(val);
                        if (isComposingMarkNoteRef.current) return;
                        commitMarkNote(val);
                      }}
                      placeholder="一句话标注看点（可选）"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-200/90 rounded-md focus:outline-none focus:border-amber-400"
                    />
                  )}

                  {/* Timestamped plot highlights (time + description) */}
                  {(activeMarks.length > 0 || activeMarkPoints.length > 0) && (
                    <div className="space-y-1.5 rounded-lg bg-white/90 border border-zinc-200/90 p-2">
                      {activeMarkPoints.length > 0 && (
                        <div className="space-y-1">
                          {activeMarkPoints.map((pt) => {
                            const isPtFav = pt.kind === 'favorite';
                            const isEditingPt = editingPointId === pt.id;
                            if (isEditingPt) {
                              return (
                                <div key={pt.id} className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={editPointTime}
                                    onChange={(e) => setEditPointTime(e.target.value)}
                                    placeholder="08:42"
                                    className="w-[74px] shrink-0 px-2 py-1 text-[11px] font-mono-num bg-white border border-zinc-300 rounded focus:outline-none focus:border-amber-400"
                                  />
                                  <input
                                    type="text"
                                    value={editPointDesc}
                                    onChange={(e) => setEditPointDesc(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.nativeEvent.isComposing) return;
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const nt = editPointTime.trim();
                                        const nd = editPointDesc.trim();
                                        if (!nt && !nd) return;
                                        updateActiveMarkPoints((prevPoints, prevMarks) => ({
                                          markPoints: prevPoints.map((x) =>
                                            x.id === pt.id ? { ...x, time: nt, desc: nd } : x
                                          ),
                                          marks: prevMarks,
                                        }));
                                        setEditingPointId(null);
                                      } else if (e.key === 'Escape') {
                                        setEditingPointId(null);
                                      }
                                    }}
                                    placeholder="剧情简介"
                                    className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-zinc-300 rounded focus:outline-none focus:border-amber-400"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nt = editPointTime.trim();
                                      const nd = editPointDesc.trim();
                                      if (!nt && !nd) return;
                                      updateActiveMarkPoints((prevPoints, prevMarks) => ({
                                        markPoints: prevPoints.map((x) =>
                                          x.id === pt.id ? { ...x, time: nt, desc: nd } : x
                                        ),
                                        marks: prevMarks,
                                      }));
                                      setEditingPointId(null);
                                    }}
                                    className="px-2 py-1 text-[10px] font-medium rounded bg-zinc-900 text-white shrink-0"
                                  >
                                    保存
                                  </button>
                                </div>
                              );
                            }
                            return (
                              <div
                                key={pt.id}
                                className={`flex items-start gap-1.5 px-2 py-1 rounded-md border text-[11px] ${
                                  isPtFav
                                    ? 'bg-rose-50/60 border-rose-200/80'
                                    : 'bg-amber-50/60 border-amber-200/80'
                                }`}
                              >
                                <button
                                  type="button"
                                  title="点击切换 关键剧情 / 感兴趣"
                                  onClick={() => {
                                    const nextKind: EpisodeMarkKind = isPtFav ? 'key' : 'favorite';
                                    updateActiveMarkPoints((prevPoints, prevMarks) => ({
                                      markPoints: prevPoints.map((x) =>
                                        x.id === pt.id ? { ...x, kind: nextKind } : x
                                      ),
                                      marks: prevMarks.includes(nextKind)
                                        ? prevMarks
                                        : [...prevMarks, nextKind],
                                    }));
                                  }}
                                  className="mt-0.5 shrink-0"
                                >
                                  {isPtFav ? (
                                    <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                                  ) : (
                                    <Flag className="w-3 h-3 text-amber-500 fill-amber-500" />
                                  )}
                                </button>
                                {pt.time && (
                                  <span
                                    className={`font-mono-num text-[10px] font-semibold shrink-0 mt-[1px] ${
                                      isPtFav ? 'text-rose-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {pt.time}
                                  </span>
                                )}
                                <span
                                  onClick={() => {
                                    setEditingPointId(pt.id);
                                    setEditPointTime(pt.time);
                                    setEditPointDesc(pt.desc);
                                  }}
                                  title="点击修改时间或简介"
                                  className="flex-1 min-w-0 text-zinc-700 leading-snug break-words cursor-pointer hover:text-zinc-950"
                                >
                                  {pt.desc || '（未填简介）'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateActiveMarkPoints((prevPoints, prevMarks) => ({
                                      markPoints: prevPoints.filter((x) => x.id !== pt.id),
                                      marks: prevMarks,
                                    }));
                                  }}
                                  className="p-0.5 text-zinc-300 hover:text-rose-600 shrink-0"
                                  title="删除该看点"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setNewPointKind((k) => (k === 'key' ? 'favorite' : 'key'))}
                          title={
                            newPointKind === 'key'
                              ? '当前类型：关键剧情（点击切为感兴趣）'
                              : '当前类型：感兴趣（点击切为关键剧情）'
                          }
                          className={`p-1.5 rounded-md border shrink-0 transition-colors ${
                            newPointKind === 'favorite'
                              ? 'bg-rose-50 border-rose-300 text-rose-500'
                              : 'bg-amber-50 border-amber-300 text-amber-600'
                          }`}
                        >
                          {newPointKind === 'favorite' ? (
                            <Heart className="w-3 h-3 fill-rose-500" />
                          ) : (
                            <Flag className="w-3 h-3 fill-amber-500" />
                          )}
                        </button>
                        <input
                          type="text"
                          value={newPointTime}
                          onChange={(e) => setNewPointTime(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddMarkPoint();
                            }
                          }}
                          placeholder="时间 08:42"
                          className="w-[78px] shrink-0 px-2 py-1 text-[11px] font-mono-num bg-white border border-zinc-200 rounded-md focus:outline-none focus:border-amber-400"
                        />
                        <input
                          type="text"
                          value={newPointDesc}
                          onChange={(e) => setNewPointDesc(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddMarkPoint();
                            }
                          }}
                          placeholder="看点简介（回车添加）"
                          className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-zinc-200 rounded-md focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          onClick={handleAddMarkPoint}
                          disabled={!newPointTime.trim() && !newPointDesc.trim()}
                          className="p-1.5 rounded-md bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-35 shrink-0 transition-colors"
                          title="添加时间看点"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={draftTitle}
                  onCompositionStart={() => {
                    isComposingTitleRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingTitleRef.current = false;
                    const val = e.currentTarget.value;
                    setDraftTitle(val);
                    if (editingMainInfo) {
                      onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({ ...prev, title: val }));
                    } else if (editingExtraObj) {
                      onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                        ...prev,
                        title: val,
                      }));
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftTitle(val);
                    if (isComposingTitleRef.current) return;
                    if (editingMainInfo) {
                      onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({ ...prev, title: val }));
                    } else if (editingExtraObj) {
                      onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                        ...prev,
                        title: val,
                      }));
                    }
                  }}
                  placeholder="本集标题（可选）"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-md focus:outline-none focus:border-zinc-400"
                />

                <textarea
                  rows={2}
                  value={draftIntro}
                  onCompositionStart={() => {
                    isComposingIntroRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingIntroRef.current = false;
                    const val = e.currentTarget.value;
                    setDraftIntro(val);
                    if (editingMainInfo) {
                      onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({ ...prev, intro: val }));
                    } else if (editingExtraObj) {
                      onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                        ...prev,
                        intro: val,
                      }));
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftIntro(val);
                    if (isComposingIntroRef.current) return;
                    if (editingMainInfo) {
                      onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({ ...prev, intro: val }));
                    } else if (editingExtraObj) {
                      onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                        ...prev,
                        intro: val,
                      }));
                    }
                  }}
                  placeholder="本集简介（可选）"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-md focus:outline-none focus:border-zinc-400 resize-y"
                />

                <LinkListEditor
                  compact
                  scopeKey={
                    editingMainInfo
                      ? `${item.id}-main-${editingMainInfo.epNo}`
                      : editingExtraObj
                      ? `${item.id}-extra-${editingExtraObj.idx}-${editingExtraSubIdx}`
                      : item.id
                  }
                  links={editingMainInfo ? editingMainInfo.links : editingExtraDetail?.links || []}
                  title="本集观看地址"
                  onOpenLink={(url) => openExternalOrLocalLink(url, localOpenMode, openerCfg, onToast)}
                  onChange={(nextLinks) => {
                    if (editingMainInfo) {
                      onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({ ...prev, links: nextLinks }));
                    } else if (editingExtraObj) {
                      onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                        ...prev,
                        links: nextLinks,
                      }));
                    }
                  }}
                />

                <div className="space-y-1.5 pt-1">
                  {(editingMainInfo ? editingMainInfo.notes : editingExtraDetail?.notes || []).map((n, ni) => {
                    const trimmedNote = n.trim();
                    const urlMatch = trimmedNote.match(/https?:\/\/[^\s]+/i);
                    const isLocalNote = !urlMatch && isLocalPath(trimmedNote);
                    const noteTarget = urlMatch ? urlMatch[0] : isLocalNote ? trimmedNote : '';
                    const isPureLinkNote = Boolean(noteTarget && trimmedNote === noteTarget);
                    const compactLinkLabel = (() => {
                      if (!noteTarget) return n;
                      if (isLocalNote) {
                        const parts = noteTarget.split(/[\\/]+/).filter(Boolean);
                        return parts.length >= 2
                          ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}`
                          : parts[0] || noteTarget;
                      }
                      try {
                        const u = new URL(noteTarget);
                        const host = u.hostname.replace(/^www\./i, '');
                        const path = u.pathname === '/' ? '' : u.pathname;
                        return `${host}${path}`;
                      } catch {
                        return noteTarget.replace(/^https?:\/\/(www\.)?/i, '');
                      }
                    })();

                    if (isPureLinkNote) {
                      return (
                        <div
                          key={ni}
                          className="group/note flex items-center gap-2 text-xs bg-white border border-zinc-200/90 hover:border-sky-300 rounded-lg px-2 py-1.5 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openExternalOrLocalLink(noteTarget, localOpenMode, openerCfg, onToast)
                            }
                            title={`打开：${noteTarget}`}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span className="w-5 h-5 rounded-md bg-zinc-100 group-hover/note:bg-sky-50 text-zinc-500 group-hover/note:text-sky-600 inline-flex items-center justify-center shrink-0 transition-colors">
                              <Link2 className="w-3 h-3" />
                            </span>
                            <span className="text-zinc-700 group-hover/note:text-sky-700 truncate font-medium transition-colors">
                              {compactLinkLabel}
                            </span>
                            <ExternalLink className="w-3 h-3 text-zinc-400 group-hover/note:text-sky-600 shrink-0 ml-auto transition-colors" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingMainInfo) {
                                onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({
                                  ...prev,
                                  notes: prev.notes.filter((_, idx) => idx !== ni),
                                }));
                              } else if (editingExtraObj) {
                                onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                                  ...prev,
                                  notes: prev.notes.filter((_, idx) => idx !== ni),
                                }));
                              }
                            }}
                            className="p-0.5 text-zinc-300 hover:text-rose-600 shrink-0 transition-colors"
                            title="删除"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={ni}
                        className="flex items-center justify-between gap-2 text-xs bg-white border border-zinc-200/90 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-zinc-700 truncate min-w-0 flex-1" title={n}>
                          {n}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {noteTarget && (
                            <button
                              type="button"
                              onClick={() =>
                                openExternalOrLocalLink(noteTarget, localOpenMode, openerCfg, onToast)
                              }
                              className="p-1 text-zinc-400 hover:text-sky-600 hover:bg-sky-50 rounded-md transition-colors"
                              title={`打开：${noteTarget}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (editingMainInfo) {
                                onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({
                                  ...prev,
                                  notes: prev.notes.filter((_, idx) => idx !== ni),
                                }));
                              } else if (editingExtraObj) {
                                onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                                  ...prev,
                                  notes: prev.notes.filter((_, idx) => idx !== ni),
                                }));
                              }
                            }}
                            className="p-0.5 text-zinc-300 hover:text-rose-600 shrink-0 transition-colors"
                            title="删除"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <input
                    type="text"
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === 'Enter' && newNoteText.trim()) {
                        e.preventDefault();
                        const text = newNoteText.trim();
                        setNewNoteText('');
                        if (editingMainInfo) {
                          onUpdateEpisodeInfo(item.id, editingMainInfo.epNo, (prev) => ({
                            ...prev,
                            notes: [...prev.notes, text],
                          }));
                        } else if (editingExtraObj) {
                          onUpdateExtraEpisodeDetail(item.id, editingExtraObj.idx, editingExtraSubIdx, (prev) => ({
                            ...prev,
                            notes: [...prev.notes, text],
                          }));
                        }
                      }
                    }}
                    placeholder="+ 添加本集备注，按回车提交"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-dashed border-zinc-300 rounded-md focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>
            ) : null;

          const visibleMainRows = mainRows.filter((r) => matchesMarkFilters(r.marks));

          const mainEditingIdx =
            editingTarget?.kind === 'main'
              ? visibleMainRows.findIndex((r) => r.epNo === editingTarget.epNo)
              : -1;
          const mainInsertAfterIdx =
            mainEditingIdx >= 0 && mainEditingIdx < visibleMainRows.length
              ? Math.min(visibleMainRows.length - 1, Math.floor(mainEditingIdx / 3) * 3 + 2)
              : -1;

          return (
          <div className="space-y-4">
            {/* Mark quick filter strip (supports multi-select across 关键剧情 & 感兴趣) */}
            {(totalKeyCount > 0 || totalFavCount > 0) && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100/90 border border-zinc-200/70">
                <button
                  type="button"
                  onClick={() => setEpMarkFilters([])}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap font-mono-num ${
                    !isFilterActive
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  全部 {item.totalEp + item.extraTotalCount}
                </button>
                {totalKeyCount > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleMarkFilter('key')}
                    aria-pressed={effectiveFilters.includes('key')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap font-mono-num ${
                      effectiveFilters.includes('key')
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-amber-700 hover:bg-amber-50'
                    }`}
                  >
                    <Flag
                      className={`w-3 h-3 ${
                        effectiveFilters.includes('key') ? 'fill-white' : 'fill-amber-500/20'
                      }`}
                    />
                    <span>关键剧情 {totalKeyCount}</span>
                  </button>
                )}
                {totalFavCount > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleMarkFilter('favorite')}
                    aria-pressed={effectiveFilters.includes('favorite')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap font-mono-num ${
                      effectiveFilters.includes('favorite')
                        ? 'bg-rose-500 text-white shadow-xs'
                        : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    <Heart
                      className={`w-3 h-3 ${
                        effectiveFilters.includes('favorite') ? 'fill-white' : 'fill-rose-500/20'
                      }`}
                    />
                    <span>感兴趣 {totalFavCount}</span>
                  </button>
                )}
              </div>
            )}

            {/* Section 1: Main Episodes */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
                  <span className="w-1.5 h-3.5 rounded-full bg-indigo-500" />
                  {!isFilterActive
                    ? `正篇 · 共 ${item.totalEp} 集（第${item.startEp}~${item.endEpNo}集），已播 ${item.airedEp} 集`
                    : `正篇 · 已标记 ${visibleMainRows.length} 集`}
                </span>
                {hasAnyEpisodeInfo(item) && <span className="text-emerald-700 font-medium">已录详情</span>}
              </div>

              {visibleMainRows.length === 0 ? (
                <p className="text-[11px] text-zinc-400 py-2">正篇暂无符合该标记的集数</p>
              ) : (
              <div className="grid grid-cols-3 gap-2">
                {visibleMainRows.map(({ i, epNo, info, marks }, visIdx) => {
                  const isWatched = i < item.watchedEp;
                  const isAired = epNo <= item.startEp + item.airedEp - 1;
                  const isEditing = editingTarget?.kind === 'main' && editingTarget.epNo === epNo;
                  const markStyle = getMarkCardStyle(marks);
                  const hasKey = marks.includes('key');
                  const hasFav = marks.includes('favorite');
                  const markPoints = info?.markPoints || [];
                  const hasContent = Boolean(
                    info &&
                      (info.title ||
                        info.intro ||
                        info.markNote ||
                        marks.length > 0 ||
                        markPoints.length > 0 ||
                        info.notes.length > 0 ||
                        info.links.length > 0)
                  );

                  return (
                    <React.Fragment key={epNo}>
                      <div
                        onClick={() => {
                          clearHoverPreview();
                          setEditingTarget(isEditing ? null : { kind: 'main', epNo });
                        }}
                        onMouseEnter={(e) => {
                          if (isEditing || !hasContent) return;
                          scheduleHoverPreview(e.currentTarget, {
                            epLabel: `第 ${epNo} 集`,
                            isExtra: false,
                            isWatched,
                            isAired,
                            title: info?.title?.trim() || '',
                            intro: info?.intro?.trim() || '',
                            marks,
                            markNote: info?.markNote?.trim() || '',
                            markPoints,
                            linksCount: info?.links?.length || 0,
                            notesCount: info?.notes?.length || 0,
                          });
                        }}
                        onMouseLeave={clearHoverPreview}
                        className={`relative overflow-hidden rounded-lg border p-2 cursor-pointer transition-all ${
                          isEditing
                            ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900/10'
                            : markStyle
                            ? markStyle.card
                            : isWatched
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : 'border-zinc-200 bg-white hover:border-zinc-400'
                        } ${!isAired ? 'opacity-50' : ''}`}
                      >
                        {markStyle && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-0 left-0 right-0 h-[2.5px] ${markStyle.topBar}`}
                          />
                        )}
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <span className="text-xs font-mono-num font-semibold text-zinc-900 whitespace-nowrap">
                              第{epNo}集
                            </span>
                            {hasKey && (
                              <Flag
                                className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0"
                                aria-label="关键剧情"
                              />
                            )}
                            {hasFav && (
                              <Heart
                                className="w-2.5 h-2.5 text-rose-500 fill-rose-500 shrink-0"
                                aria-label="感兴趣"
                              />
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={!isAired}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isAired) return;
                              const nextWatched = isWatched ? Math.max(0, epNo - item.startEp) : epNo - item.startEp + 1;
                              onSetWatchedEp(item.id, nextWatched);
                            }}
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                              isWatched
                                ? 'bg-emerald-600 text-white'
                                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 disabled:opacity-40'
                            }`}
                          >
                            {isWatched ? <Check className="w-3 h-3 inline" /> : '未看'}
                          </button>
                        </div>
                        {(info?.title || info?.intro || hasContent) && (
                          <div className="mt-1.5 space-y-0.5">
                            {info?.title && (
                              <div className="text-[11px] font-medium text-zinc-800 truncate leading-snug">
                                {info.title}
                              </div>
                            )}
                            {info?.intro ? (
                              <div className="text-[10px] text-zinc-500 line-clamp-2 leading-[1.35]">
                                {info.intro}
                              </div>
                            ) : !info?.title && ((info?.links?.length || 0) > 0 || (info?.notes?.length || 0) > 0) ? (
                              <div className="text-[10px] text-zinc-400 truncate">
                                已录详情
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                      {visIdx === mainInsertAfterIdx && episodeDetailEditorEl && (
                        <div className="col-span-3">{episodeDetailEditorEl}</div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
              )}
            </div>

            {/* Section 2: SP / OVA / OAD / Special Episodes */}
            <div className="pt-3 border-t border-zinc-200/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  {item.extraEpisodes.length > 0
                    ? `SP / OVA / 特典 · 共 ${item.extraTotalCount} 集，已播 ${item.extraAiredCount} 集`
                    : 'SP / OVA / 特典（暂无）'}
                </span>
                <button
                  type="button"
                  onClick={() => onEdit(item, { focusSection: 'extras' })}
                  className="text-[11px] text-teal-700 hover:text-teal-900 hover:underline font-medium"
                >
                  {item.extraEpisodes.length > 0 ? '管理特典' : '+ 添加 SP / OVA'}
                </button>
              </div>

              {item.extraEpisodes.length > 0 && (
                <div className="space-y-3">
                  {item.extraEpisodes.map((ex) => {
                    const typeTone = getExtraTrackPalette(ex.type);

                    const extraSubRows = Array.from({ length: ex.count }, (_, subIdx) => {
                      const detail = getExtraEpisodeDetail(ex, subIdx);
                      const marks: EpisodeMarkKind[] = detail.marks || [];
                      return { subIdx, detail, marks };
                    });
                    const visibleExtraRows = extraSubRows.filter((r) => matchesMarkFilters(r.marks));

                    if (visibleExtraRows.length === 0) return null;

                    const extraEditingIdx =
                      editingTarget?.kind === 'extra' && editingTarget.extraIdx === ex.idx
                        ? visibleExtraRows.findIndex((r) => r.subIdx === editingTarget.subIdx)
                        : -1;
                    const extraInsertAfterIdx =
                      extraEditingIdx >= 0 && extraEditingIdx < visibleExtraRows.length
                        ? Math.min(visibleExtraRows.length - 1, Math.floor(extraEditingIdx / 3) * 3 + 2)
                        : -1;

                    return (
                      <div key={`extra-group-${ex.idx}`} className="space-y-1.5">
                        <div className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md border text-[11px] ${typeTone.headBg}`}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`font-mono-num font-semibold shrink-0 ${typeTone.text}`}>
                              {ex.epNo}
                            </span>
                            {ex.title && (
                              <span className="text-zinc-600 truncate" title={ex.title}>
                                {ex.title}
                              </span>
                            )}
                            {ex.airDate && (
                              <span className="font-mono-num text-[10px] text-zinc-400 shrink-0">
                                {ex.airDate}
                              </span>
                            )}
                          </div>
                          <span className="font-mono-num text-zinc-600 shrink-0">
                            {ex.watched}/{ex.count}集
                            {ex.airedCount < ex.count && (
                              <span className="text-zinc-400 ml-1">播{ex.airedCount}</span>
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {visibleExtraRows.map(({ subIdx, detail, marks }, visIdx) => {
                            const subLabel = getExtraEpisodeSubLabel(ex, subIdx);
                            const cardEpLabel = ex.count > 1 ? `第${subIdx + 1}集` : subLabel;
                            const isWatched = subIdx < ex.watched;
                            const isAired = subIdx < ex.airedCount;
                            const isEditing =
                              editingTarget?.kind === 'extra' &&
                              editingTarget.extraIdx === ex.idx &&
                              editingTarget.subIdx === subIdx;
                            const markStyle = getMarkCardStyle(marks);
                            const hasKey = marks.includes('key');
                            const hasFav = marks.includes('favorite');
                            const markPoints = detail.markPoints || [];
                            const hasContent = Boolean(
                              detail.title ||
                                detail.intro ||
                                detail.markNote ||
                                marks.length > 0 ||
                                markPoints.length > 0 ||
                                detail.notes.length > 0 ||
                                detail.links.length > 0
                            );

                            return (
                              <React.Fragment key={`extra-${ex.idx}-${subIdx}`}>
                                <div
                                  onClick={() => {
                                    clearHoverPreview();
                                    setEditingTarget(
                                      isEditing ? null : { kind: 'extra', extraIdx: ex.idx, subIdx }
                                    );
                                  }}
                                  onMouseEnter={(e) => {
                                    if (isEditing || !hasContent) return;
                                    scheduleHoverPreview(e.currentTarget, {
                                      epLabel: cardEpLabel,
                                      trackLabel: ex.title ? `${ex.epNo} · ${ex.title}` : ex.epNo,
                                      isExtra: true,
                                      extraType: ex.type,
                                      isWatched,
                                      isAired,
                                      title: detail.title.trim(),
                                      intro: detail.intro.trim(),
                                      marks,
                                      markNote: detail.markNote?.trim() || '',
                                      markPoints,
                                      linksCount: detail.links.length,
                                      notesCount: detail.notes.length,
                                    });
                                  }}
                                  onMouseLeave={clearHoverPreview}
                                  className={`relative overflow-hidden rounded-lg border p-2 cursor-pointer transition-all ${
                                    isEditing
                                      ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900/10'
                                      : markStyle
                                      ? markStyle.card
                                      : isWatched
                                      ? typeTone.watchedCard
                                      : `border-zinc-200 bg-white ${typeTone.hoverCard}`
                                  } ${!isAired ? 'opacity-50' : ''}`}
                                >
                                  {markStyle && (
                                    <span
                                      aria-hidden="true"
                                      className={`absolute top-0 left-0 right-0 h-[2.5px] ${markStyle.topBar}`}
                                    />
                                  )}
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 min-w-0">
                                      <span
                                        className={`text-xs font-mono-num font-semibold truncate ${typeTone.text}`}
                                      >
                                        {cardEpLabel}
                                      </span>
                                      {hasKey && (
                                        <Flag
                                          className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0"
                                          aria-label="关键剧情"
                                        />
                                      )}
                                      {hasFav && (
                                        <Heart
                                          className="w-2.5 h-2.5 text-rose-500 fill-rose-500 shrink-0"
                                          aria-label="感兴趣"
                                        />
                                      )}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={!isAired}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (!isAired) return;
                                        const nextWatched = isWatched ? subIdx : subIdx + 1;
                                        onSetExtraWatched(item.id, ex.idx, nextWatched);
                                      }}
                                      className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                                        isWatched
                                          ? typeTone.checkBtn
                                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 disabled:opacity-40'
                                      }`}
                                    >
                                      {isWatched ? <Check className="w-3 h-3 inline" /> : '未看'}
                                    </button>
                                  </div>
                                  {(detail.title || detail.intro || hasContent) && (
                                    <div className="mt-1.5 space-y-0.5">
                                      {detail.title && (
                                        <div className="text-[11px] font-medium text-zinc-800 truncate leading-snug">
                                          {detail.title}
                                        </div>
                                      )}
                                      {detail.intro ? (
                                        <div className="text-[10px] text-zinc-500 line-clamp-2 leading-[1.35]">
                                          {detail.intro}
                                        </div>
                                      ) : !detail.title && (detail.links.length > 0 || detail.notes.length > 0) ? (
                                        <div className="text-[10px] text-zinc-400 truncate">
                                          已录详情
                                        </div>
                                      ) : null}
                                    </div>
                                  )}
                                </div>
                                {visIdx === extraInsertAfterIdx && episodeDetailEditorEl && (
                                  <div className="col-span-3">{episodeDetailEditorEl}</div>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {isFilterActive &&
                    item.extraEpisodes.every((ex) => {
                      for (let s = 0; s < ex.count; s++) {
                        if (matchesMarkFilters(getExtraEpisodeDetail(ex, s).marks || [])) return false;
                      }
                      return true;
                    }) && (
                      <p className="text-[11px] text-zinc-400">SP / OVA 暂无符合该标记的集数</p>
                    )}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {activeTab === 'info' && (
          <div className="space-y-4">
            {/* Lineage & Timeline */}
            {(item.lineageChain?.length || item.storyTimelineDesc || item.spinoffAnchorNote || item.entryKind !== 'main') && (
              <div className="border border-zinc-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-violet-600" />
                  系列时间线与衍生关系
                </div>
                {item.lineageChain && item.lineageChain.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-zinc-600">
                    <span>衍生路径：</span>
                    {item.lineageChain.map((p, idx) => (
                      <React.Fragment key={p.id}>
                        {idx > 0 && <span>→</span>}
                        <button
                          type="button"
                          onClick={() => onSelectAnime(p.id)}
                          className="text-zinc-900 underline decoration-zinc-300 underline-offset-2 font-medium"
                        >
                          {p.title}
                        </button>
                      </React.Fragment>
                    ))}
                    <span>→ 本作</span>
                  </div>
                )}
                {item.entryKind !== 'main' && (
                  <div className="text-zinc-500">
                    关系：{SPINOFF_RELATION_LABELS[item.spinoffRelationType] || '外传支线'}
                  </div>
                )}
                {item.storyTimelineDesc && <div className="text-zinc-600">{item.storyTimelineDesc}</div>}
                {item.spinoffAnchorNote && <div className="text-zinc-500">{item.spinoffAnchorNote}</div>}
              </div>
            )}

            {/* Adaptations (Primary home for source/adaptation data!) */}
            {!item.isMediaOnly && (
              <div className="border border-zinc-200 rounded-xl p-4 space-y-2.5">
                <div className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                  <BookMarked className="w-3.5 h-3.5 text-amber-600" />
                  改编自系列原作
                </div>
                {item.adaptations.length === 0 && extraAdaptEntries.length === 0 ? (
                  <p className="text-xs text-zinc-400">暂无关联原作（可在编辑条目中绑定）</p>
                ) : (
                  <div className="space-y-2">
                    {item.adaptations.map((ad, idx) => {
                      const srcObj = sourceMap.get(ad.sourceId);
                      const volEntries = filterPickedVolEntries(
                        getVolEntries(srcObj),
                        ad.adaptedVolumeIds,
                        ad.adaptedVolumes
                      );
                      return (
                        <div key={idx} className="bg-amber-50/35 border border-amber-200/70 rounded-lg p-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-zinc-900">
                                {ad.sourceType} · {ad.sourceTitle}
                              </div>
                              {ad.rangeText && (
                                <div className="text-xs font-mono-num text-zinc-600 mt-0.5">
                                  改编区间：{ad.rangeText} {ad.isDiscontinuous ? '（跳卷/非连续）' : ''}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onJumpSource(ad.sourceId, ad.sourceTitle, item.id, null, 'main')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-900 bg-white border border-amber-200 rounded hover:bg-amber-600 hover:text-white shrink-0 transition-colors"
                            >
                              定位原作 <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </div>
                          {ad.note && <div className="text-[11px] text-zinc-500">{ad.note}</div>}
                          {volEntries.length > 0 && (
                            <div className="pt-1 border-t border-amber-200/50 flex flex-wrap items-center gap-1">
                              <span className="text-[11px] font-medium text-amber-800/90 shrink-0">涉及卷目：</span>
                              {volEntries.map((en, vIdx) => (
                                <span
                                  key={`${en.label}-${vIdx}`}
                                  className="inline-flex items-baseline gap-1 px-1.5 py-0.5 rounded bg-amber-100/40 border border-amber-200/45 text-[11px] leading-[1.3] text-zinc-700"
                                >
                                  <span className="font-mono-num font-semibold text-amber-800">
                                    {en.label.replace(/^第(\d+(?:[.\-]\d+)?)([卷话册集回篇])$/, '$2$1')}
                                  </span>
                                  {en.name && <span className="text-zinc-700">{en.name}</span>}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {extraAdaptEntries.length > 0 && (
                      <div className="bg-zinc-50/60 border border-zinc-200/80 rounded-lg p-2.5 space-y-2">
                        <div className="text-[11px] font-semibold text-zinc-700">SP / OVA / 特别篇</div>
                        <div className="space-y-2">
                          {extraAdaptEntries.map((ex, exListIdx) => {
                            const exTone = getExtraTrackPalette(ex.type);
                            const exSrcObj = ex.adaptSourceId ? sourceMap.get(ex.adaptSourceId) : undefined;
                            const exVolEntries = filterPickedVolEntries(
                              getVolEntries(exSrcObj),
                              ex.adaptedVolumeIds,
                              ex.adaptedVolumes
                            );
                            const exNotes =
                              Array.isArray(ex.notes) && ex.notes.length > 0
                                ? ex.notes
                                : ex.note?.trim()
                                ? [ex.note.trim()]
                                : [];
                            return (
                              <div
                                key={`adapt-ex-${ex.idx}`}
                                className={`space-y-1 ${exListIdx > 0 ? 'pt-2 border-t border-zinc-200/70' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="text-xs text-zinc-700 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className={`font-mono-num font-semibold ${exTone.text}`}>
                                      {ex.epNo}
                                      {ex.title ? ` · ${ex.title}` : ''}
                                    </span>
                                    {ex.adaptRange && <span className="text-zinc-600">{ex.adaptRange}</span>}
                                  </div>
                                  {exSrcObj && (
                                    <button
                                      type="button"
                                      onClick={() => onJumpSource(exSrcObj.id, exSrcObj.title, item.id, ex.idx)}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium bg-white border rounded shrink-0 transition-colors ${exTone.jumpBtn}`}
                                    >
                                      定位原作 <ArrowUpRight className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                                {exVolEntries.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className={`text-[11px] font-medium shrink-0 ${exTone.text}`}>涉及卷目：</span>
                                    {exVolEntries.map((en, vIdx) => (
                                      <span
                                        key={`${en.label}-${vIdx}`}
                                        className={`inline-flex items-baseline gap-1 px-1.5 py-0.5 rounded border text-[11px] leading-[1.3] text-zinc-700 ${exTone.chipBg}`}
                                      >
                                        <span className={`font-mono-num font-semibold ${exTone.text}`}>
                                          {en.label.replace(/^第(\d+(?:[.\-]\d+)?)([卷话册集回篇])$/, '$2$1')}
                                        </span>
                                        {en.name && <span className="text-zinc-700">{en.name}</span>}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {exNotes.length > 0 && (
                                  <div
                                    className={`flex items-start gap-1.5 pl-2 pr-1.5 py-1 border-l-2 bg-white/70 rounded-r-md ${exTone.noteBorder}`}
                                    title="备注"
                                  >
                                    <StickyNote
                                      className={`w-3 h-3 shrink-0 mt-[3px] opacity-85 ${exTone.text}`}
                                      aria-label="备注"
                                    />
                                    <ul className="space-y-0.5 text-[11px] leading-[1.45] text-zinc-600 min-w-0 flex-1">
                                      {exNotes.map((n, ni) => (
                                        <li
                                          key={ni}
                                          className="whitespace-pre-wrap break-words flex items-start gap-1"
                                        >
                                          {exNotes.length > 1 && (
                                            <span className={`shrink-0 opacity-75 ${exTone.text}`}>·</span>
                                          )}
                                          <span className="min-w-0">{n}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Links */}
            <div className="border border-zinc-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 min-w-0">
                  <Link2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="truncate">观看 / 阅读链接</span>
                </div>
                {!item.isMediaOnly && onAddAnimeLink && (
                  <button
                    type="button"
                    onClick={() => setLinkFinderOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sky-200 bg-sky-50/70 text-[11px] font-medium text-sky-700 hover:bg-sky-100/80 transition-colors shrink-0"
                    title="在指定播放网站中查找并一键填入主播放页链接"
                  >
                    <Globe className="w-3 h-3" />
                    一键查找补全
                  </button>
                )}
              </div>
              {item.resolvedLinks.length > 0 || extraWatchLinkGroups.length > 0 ? (
                <div className="space-y-2.5">
                  {item.resolvedLinks.length > 0 && (
                    <ReadLinks
                      links={item.resolvedLinks}
                      fallbackLabel={item.isMediaOnly ? '阅读' : '观看'}
                      localOpenMode={localOpenMode}
                      openerCfg={openerCfg}
                      onToast={onToast}
                    />
                  )}
                  {extraWatchLinkGroups.length > 0 && (
                    <div
                      className={`space-y-1.5 ${
                        item.resolvedLinks.length > 0 ? 'pt-2 border-t border-zinc-100' : ''
                      }`}
                    >
                      {extraWatchLinkGroups.map((group) => {
                        const tone = getExtraTrackPalette(group.type);
                        return (
                          <div key={group.key} className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0 max-w-[160px] truncate ${tone.headBg} ${tone.text}`}
                              title={group.label}
                            >
                              {group.label}
                            </span>
                            <ReadLinks
                              links={group.links}
                              fallbackLabel="观看"
                              localOpenMode={localOpenMode}
                              openerCfg={openerCfg}
                              onToast={onToast}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-zinc-400">未添加链接</p>
              )}
            </div>

            {/* Voice Actors */}
            <div className="border border-zinc-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-sky-600" />
                声优阵容
              </div>
              {item.voiceActors.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {item.voiceActors.map((va) => {
                    const active = selectedVoiceActors.includes(va);
                    return (
                      <button
                        key={va}
                        type="button"
                        onClick={() => onFilterByVoiceActor?.(va)}
                        className={`px-2.5 py-1 text-xs font-medium border rounded-md transition-colors ${
                          active
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-sky-50/70 border-sky-200/80 text-sky-900 hover:bg-sky-600 hover:text-white'
                        }`}
                        title={active ? `取消筛选声优「${va}」` : `加入多选筛选声优「${va}」`}
                      >
                        {va}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-zinc-400">未添加声优标签（可在编辑中补充）</p>
              )}
            </div>

            {/* Notes */}
            <div className="border border-zinc-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 text-emerald-600" />
                备注
              </div>
              {item.displayNotes.length > 0 ? (
                <ul className="space-y-1 text-xs text-zinc-600">
                  {item.displayNotes.map((n, idx) => (
                    <li key={idx} className="whitespace-pre-wrap break-words">· {n}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-400">暂无备注</p>
              )}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAddSubSpinoff(item)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-zinc-50 hover:bg-violet-50 hover:text-violet-800 hover:border-violet-200 border border-zinc-200 rounded-lg transition-colors"
              >
                <GitBranch className="w-3.5 h-3.5 text-violet-600" /> 添加衍生外传
              </button>
              <button
                type="button"
                onClick={() => onAddPart(item.seriesName || item.title)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-zinc-50 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 border border-zinc-200 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600" /> 同系列正传/外传
              </button>
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-sky-300" /> 编辑条目
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" /> 删除条目
              </button>
            </div>
          </div>
        )}
      </div>

      {hoverPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const hpTone = hoverPreview.isExtra
              ? getExtraTrackPalette(hoverPreview.extraType)
              : null;
            return (
              <div
                style={{
                  left: hoverPreview.left,
                  top: hoverPreview.top,
                }}
                className={`fixed z-[90] w-[276px] max-w-[calc(100vw-24px)] pointer-events-none rounded-xl border bg-white/95 backdrop-blur-md shadow-[0_12px_32px_rgba(15,23,42,0.16)] overflow-hidden transition-opacity ${
                  hoverPreview.placeAbove ? '-translate-y-full' : ''
                } ${hpTone ? hpTone.cardBorder : 'border-zinc-200/90'}`}
              >
                <div
                  className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 ${
                    hpTone ? hpTone.headBg : 'bg-zinc-50/90 border-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-[11px] font-mono-num font-semibold shrink-0 ${
                        hpTone ? hpTone.text : 'text-zinc-900'
                      }`}
                    >
                      {hoverPreview.epLabel}
                    </span>
                    {hoverPreview.trackLabel && (
                      <span className={`text-[10px] truncate opacity-80 ${hpTone ? hpTone.text : 'text-zinc-500'}`}>
                        {hoverPreview.trackLabel}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 leading-none ${
                      hoverPreview.isWatched
                        ? hpTone
                          ? hpTone.checkBtn
                          : 'bg-emerald-600 text-white'
                        : !hoverPreview.isAired
                          ? 'bg-zinc-100 text-zinc-400'
                          : 'bg-zinc-200/80 text-zinc-700'
                    }`}
                  >
                    {hoverPreview.isWatched ? '已看' : hoverPreview.isAired ? '未看' : '未播'}
                  </span>
                </div>

            <div className="p-3 space-y-1.5">
              {((hoverPreview.marks && hoverPreview.marks.length > 0) ||
                hoverPreview.markNote ||
                (hoverPreview.markPoints && hoverPreview.markPoints.length > 0)) && (
                <div className="space-y-1.5 pb-1.5 border-b border-zinc-100">
                  {hoverPreview.marks && hoverPreview.marks.length > 0 && (
                    <div className="flex items-center gap-2 text-[10px] font-medium">
                      {hoverPreview.marks.includes('key') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Flag className="w-3 h-3 text-amber-500 fill-amber-500" />
                          关键剧情
                        </span>
                      )}
                      {hoverPreview.marks.includes('favorite') && (
                        <span className="inline-flex items-center gap-1 text-rose-600">
                          <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                          感兴趣
                        </span>
                      )}
                    </div>
                  )}
                  {hoverPreview.markNote && (
                    <div className="text-[11px] font-medium text-amber-800 leading-snug break-words">
                      {hoverPreview.markNote}
                    </div>
                  )}
                  {hoverPreview.markPoints && hoverPreview.markPoints.length > 0 && (
                    <div className="space-y-1">
                      {hoverPreview.markPoints.map((pt) => {
                        const isPtFav = pt.kind === 'favorite';
                        return (
                          <div
                            key={pt.id}
                            className="flex items-start gap-1.5 text-[11px] leading-snug"
                          >
                            {isPtFav ? (
                              <Heart className="w-2.5 h-2.5 mt-[3px] text-rose-500 fill-rose-500 shrink-0" />
                            ) : (
                              <Flag className="w-2.5 h-2.5 mt-[3px] text-amber-500 fill-amber-500 shrink-0" />
                            )}
                            {pt.time && (
                              <span
                                className={`inline-flex items-center gap-0.5 font-mono-num text-[10px] font-semibold shrink-0 mt-[1px] ${
                                  isPtFav ? 'text-rose-700' : 'text-amber-700'
                                }`}
                              >
                                <Clock className="w-2.5 h-2.5 opacity-75" />
                                {pt.time}
                              </span>
                            )}
                            <span className="text-zinc-700 break-words min-w-0">
                              {pt.desc || (isPtFav ? '感兴趣剧情' : '关键剧情')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {hoverPreview.title && (
                <div className="text-xs font-semibold text-zinc-900 leading-snug break-words">
                  {hoverPreview.title}
                </div>
              )}
              {hoverPreview.intro && (
                <div className="text-[11px] text-zinc-600 leading-relaxed whitespace-pre-wrap break-words max-h-[180px] overflow-hidden">
                  {hoverPreview.intro}
                </div>
              )}
              {(hoverPreview.linksCount > 0 || hoverPreview.notesCount > 0) && (
                <div
                  className={`flex items-center gap-3 text-[10px] text-zinc-500 ${
                    hoverPreview.title || hoverPreview.intro
                      ? 'pt-1.5 border-t border-zinc-100'
                      : ''
                  }`}
                >
                  {hoverPreview.linksCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-zinc-400" />
                      {hoverPreview.linksCount} 条链接
                    </span>
                  )}
                  {hoverPreview.notesCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <StickyNote className="w-3 h-3 text-zinc-400" />
                      {hoverPreview.notesCount} 条笔记
                    </span>
                  )}
                </div>
              )}
            </div>
              </div>
            );
          })(),
          document.body
        )}
      {linkFinderOpen &&
        onAddAnimeLink &&
        createPortal(
          <AnimeLinkFinderModal
            open={linkFinderOpen}
            onClose={() => setLinkFinderOpen(false)}
            defaultKeyword={item.title}
            existingLinks={item.resolvedLinks}
            onAddLink={(link) => {
              if (!hasPlaybackUrl(item.resolvedLinks, link.url)) {
                onAddAnimeLink(item.id, link);
              }
            }}
            onToast={onToast}
            footerHint="填入后会立即保存到当前作品的观看链接列表（自动去重）。"
          />,
          document.body
        )}
    </aside>
  );
});
