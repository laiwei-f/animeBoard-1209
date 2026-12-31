import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type { AnimeItem, OpenerConfig, SeriesSource, VolKind } from '../types';
import {
  buildSourceAiPatch,
  createRelatedSourcesFromPatch,
  mergeSourceAiPatch,
  sanitizeFileName,
} from '../utils/aiPatch';
import { formatVolumeDateGap } from '../utils/date';
import { normalizeLinkList } from '../utils/links';
import {
  assignSeriesThemes,
  getSeriesTheme,
  getVolEntries,
  isNonMainOnlySource,
  parseSeriesLevels,
  primaryKindOfSource,
  readKindCount,
  readKindTotal,
  resolveAdaptedVolIndices,
  sourceProgressVerb,
  srcTotalCount,
  srcTotalWatched,
  VOL_KINDS,
  volumeLabel,
  volumeSummaryText,
} from '../utils/series';
import { AiPatchModal } from './AiPatchModal';
import { ReadLinks } from './ReadLinks';

const DETAIL_KIND_STYLES: Record<
  VolKind,
  { card: string; badge: string; bar: string; headerBg: string; border: string }
> = {
  正卷: {
    card: 'bg-gradient-to-br from-indigo-50/75 to-white/95 border-indigo-200/80',
    badge: 'bg-indigo-100/90 text-indigo-800 border-indigo-200',
    bar: '#4f46e5',
    headerBg: 'bg-indigo-50/70 border-indigo-200/80',
    border: 'border-indigo-200/80',
  },
  前传: {
    card: 'bg-gradient-to-br from-sky-50/75 to-white/95 border-sky-200/80',
    badge: 'bg-sky-100/90 text-sky-800 border-sky-200',
    bar: '#0284c7',
    headerBg: 'bg-sky-50/70 border-sky-200/80',
    border: 'border-sky-200/80',
  },
  后传: {
    card: 'bg-gradient-to-br from-violet-50/75 to-white/95 border-violet-200/80',
    badge: 'bg-violet-100/90 text-violet-800 border-violet-200',
    bar: '#7c3aed',
    headerBg: 'bg-violet-50/70 border-violet-200/80',
    border: 'border-violet-200/80',
  },
  外传: {
    card: 'bg-gradient-to-br from-amber-50/75 to-white/95 border-amber-200/80',
    badge: 'bg-amber-100/90 text-amber-800 border-amber-200',
    bar: '#d97706',
    headerBg: 'bg-amber-50/70 border-amber-200/80',
    border: 'border-amber-200/80',
  },
  SP: {
    card: 'bg-gradient-to-br from-rose-50/75 to-white/95 border-rose-200/80',
    badge: 'bg-rose-100/90 text-rose-800 border-rose-200',
    bar: '#e11d48',
    headerBg: 'bg-rose-50/70 border-rose-200/80',
    border: 'border-rose-200/80',
  },
};

interface SeriesShelfModalProps {
  open: boolean;
  onClose: () => void;
  seriesSources: SeriesSource[];
  animeList: AnimeItem[];
  initialDetailSourceId: string | null;
  initialPreviewAnimeId?: string | null;
  initialPreviewExtraIdx?: number | null;
  initialPreviewScope?: 'all' | 'main';
  localOpenMode: string;
  openerCfg: OpenerConfig;
  onPlusSourceKind: (srcId: string, kind: VolKind) => void;
  onToggleVolumeRead: (srcId: string, kind: VolKind, volNo: number) => void;
  onAddVolumeNote: (srcId: string, kind: VolKind, volNo: number, noteText: string) => void;
  onDeleteVolumeNote: (srcId: string, kind: VolKind, volNo: number, noteIdx: number) => void;
  onMoveSource: (srcId: string, dir: -1 | 1, sameSubSeriesOnly?: boolean) => void;
  onReorderSource?: (srcId: string, targetId: string) => void;
  onOpenEditor: (seriesScope: string | null, editSourceId: string | null) => void;
  onUpdateSource: (updated: SeriesSource) => void;
  onApplySourceAiBatch?: (updated: SeriesSource | null, added: SeriesSource[], anchorSourceId?: string) => void;
  onFilterBoardBySeries: (seriesName: string) => void;
  onJumpAnimeOnBoard: (animeId: string) => void;
  onToast: (msg: string) => void;
}

const SERIES_SHELF_COLLAPSED_KEY = 'anime_tracker_series_shelf_collapsed_v1';

function loadCollapsedParents(): Set<string> {
  try {
    const raw = localStorage.getItem(SERIES_SHELF_COLLAPSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export const SeriesShelfModal: React.FC<SeriesShelfModalProps> = ({
  open,
  onClose,
  seriesSources,
  animeList,
  initialDetailSourceId,
  initialPreviewAnimeId = null,
  initialPreviewExtraIdx = null,
  initialPreviewScope = 'all',
  localOpenMode,
  openerCfg,
  onPlusSourceKind,
  onToggleVolumeRead,
  onAddVolumeNote,
  onDeleteVolumeNote,
  onMoveSource,
  onReorderSource,
  onOpenEditor,
  onUpdateSource,
  onApplySourceAiBatch,
  onFilterBoardBySeries,
  onJumpAnimeOnBoard,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(() => loadCollapsedParents());
  const [compareKeys, setCompareKeys] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [detailSourceId, setDetailSourceId] = useState<string | null>(null);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [previewAnimeId, setPreviewAnimeId] = useState<string | null>(null);
  const [previewExtraIdx, setPreviewExtraIdx] = useState<number | null>(null);
  const [previewScope, setPreviewScope] = useState<'all' | 'main'>('all');
  const [aiPatchOpen, setAiPatchOpen] = useState(false);
  const [draggingSiblingId, setDraggingSiblingId] = useState<string | null>(null);
  const [dragOverSiblingId, setDragOverSiblingId] = useState<string | null>(null);
  const [draggingCard, setDraggingCard] = useState<{ id: string; groupKey: string } | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SERIES_SHELF_COLLAPSED_KEY, JSON.stringify(Array.from(collapsedParents)));
    } catch {
      // ignore storage errors
    }
  }, [collapsedParents]);

  useEffect(() => {
    if (open) {
      setDetailSourceId(initialDetailSourceId);
      setPreviewAnimeId(initialPreviewAnimeId || null);
      setPreviewExtraIdx(typeof initialPreviewExtraIdx === 'number' ? initialPreviewExtraIdx : null);
      setPreviewScope(initialPreviewScope === 'main' ? 'main' : 'all');
    }
  }, [open, initialDetailSourceId, initialPreviewAnimeId, initialPreviewExtraIdx, initialPreviewScope]);

  useEffect(() => {
    if (!open || !detailSourceId || !previewAnimeId) return;
    const t = window.setTimeout(() => {
      const el = document.querySelector('[data-adapted-vol="true"]');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(t);
  }, [open, detailSourceId, previewAnimeId, previewExtraIdx, previewScope]);

  const filteredSources = useMemo(() => {
    const kw = search.trim().toLowerCase();
    if (!kw) return seriesSources;
    return seriesSources.filter((s) =>
      [s.seriesName, s.title, s.type, s.note].join(' ').toLowerCase().includes(kw)
    );
  }, [seriesSources, search]);

  const parentGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        parent: string;
        children: Map<string, SeriesSource[]>;
      }
    >();
    filteredSources.forEach((src) => {
      const lvl = parseSeriesLevels(src.seriesName);
      if (!map.has(lvl.parent)) {
        map.set(lvl.parent, { parent: lvl.parent, children: new Map() });
      }
      const g = map.get(lvl.parent)!;
      const childKey = lvl.hasChild ? lvl.child : '__root__';
      if (!g.children.has(childKey)) g.children.set(childKey, []);
      g.children.get(childKey)!.push(src);
    });
    return Array.from(map.values());
  }, [filteredSources]);

  const seriesThemeMap = useMemo(
    () => assignSeriesThemes(seriesSources.map((s) => parseSeriesLevels(s.seriesName).parent)),
    [seriesSources]
  );

  if (!open) return null;

  const toggleCompare = (key: string) => {
    setCompareKeys((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 4) {
        onToast('最多同时对比 4 项');
        return prev;
      }
      return [...prev, key];
    });
  };

  const toggleParentCollapse = (p: string) => {
    setCollapsedParents((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const detailSource = detailSourceId ? seriesSources.find((s) => s.id === detailSourceId) || null : null;
  const detailSeriesSources = detailSource
    ? seriesSources.filter((s) => parseSeriesLevels(s.seriesName).parent === parseSeriesLevels(detailSource.seriesName).parent)
    : [];
  const detailSourceIdx = detailSource ? detailSeriesSources.findIndex((s) => s.id === detailSource.id) : -1;

  const adaptingAnime = detailSource
    ? animeList.filter(
        (a) =>
          (a.adaptations || []).some((ad) => ad.sourceId === detailSource.id) ||
          (a.extraEpisodes || []).some((ex) => ex.adaptSourceId === detailSource.id)
      )
    : [];

  const previewAnime = previewAnimeId ? animeList.find((a) => a.id === previewAnimeId) || null : null;
  const focusedExtra =
    detailSource && previewAnime && previewExtraIdx !== null
      ? (() => {
          const ex = (previewAnime.extraEpisodes || [])[previewExtraIdx];
          if (!ex || ex.adaptSourceId !== detailSource.id) return null;
          return ex;
        })()
      : null;

  const mainMatchedAdaptations =
    detailSource && previewAnime && !focusedExtra
      ? (previewAnime.adaptations || []).filter((ad) => ad.sourceId === detailSource.id)
      : [];

  const allExtraItemsOnSource =
    detailSource && previewAnime
      ? (previewAnime.extraEpisodes || []).filter(
          (ex) =>
            ex.adaptSourceId === detailSource.id &&
            (Boolean(ex.adaptRange?.trim()) ||
              (Array.isArray(ex.adaptedVolumeIds) && ex.adaptedVolumeIds.length > 0) ||
              (Array.isArray(ex.adaptedVolumes) && ex.adaptedVolumes.length > 0))
        )
      : [];

  const matchedExtraItems =
    detailSource && previewAnime
      ? focusedExtra
        ? [focusedExtra]
        : previewScope === 'main'
        ? []
        : allExtraItemsOnSource
      : [];

  const mainAdaptedVolIdxSet =
    detailSource && previewAnime && !focusedExtra
      ? resolveAdaptedVolIndices(detailSource, mainMatchedAdaptations)
      : new Set<number>();

  const extraAdaptedVolLabels = new Map<number, string[]>();
  const extraAdaptedVolIdxSet = new Set<number>();
  if (detailSource && previewAnime) {
    matchedExtraItems.forEach((ex) => {
      const epLabel = (ex.epNo || ex.type || '特典').trim();
      const exSet = resolveAdaptedVolIndices(detailSource, [
        {
          sourceId: detailSource.id,
          sourceType: detailSource.type,
          sourceTitle: detailSource.title,
          unit: detailSource.unit,
          // Keep rangeText free of epNo prefix so digits/SP in "OVA 1" / "SP1" are never parsed as volumes
          rangeText: (ex.adaptRange || '').trim(),
          isDiscontinuous: false,
          note: '',
          adaptedVolumes: ex.adaptedVolumes || [],
          ...(Array.isArray(ex.adaptedVolumeIds) ? { adaptedVolumeIds: ex.adaptedVolumeIds } : {}),
        },
      ]);
      exSet.forEach((idx) => {
        extraAdaptedVolIdxSet.add(idx);
        const list = extraAdaptedVolLabels.get(idx) || [];
        if (!list.includes(epLabel)) list.push(epLabel);
        extraAdaptedVolLabels.set(idx, list);
      });
    });
  }

  const adaptedVolIdxSet = new Set<number>([...mainAdaptedVolIdxSet, ...extraAdaptedVolIdxSet]);
  const previewRangeText = [
    ...mainMatchedAdaptations.map((ad) => (ad.rangeText || '').trim()).filter(Boolean),
    ...matchedExtraItems
      .map((ex) => {
        const range = (ex.adaptRange || '').trim();
        const label = (ex.epNo || ex.type || '特典').trim();
        if (!range) return '';
        return focusedExtra ? range : `${label}（${range}）`;
      })
      .filter(Boolean),
  ].join('、');

  const resolveCompareData = (key: string) => {
    if (key.startsWith('src:')) {
      const id = key.slice(4);
      const src = seriesSources.find((s) => s.id === id);
      if (!src) return null;
      return {
        key,
        title: src.title,
        subtitle: `${src.seriesName || '独立'} · ${src.type}`,
        sources: [src],
      };
    }
    const matched = seriesSources.filter((s) => {
      const lvl = parseSeriesLevels(s.seriesName);
      return lvl.full === key || lvl.parent === key;
    });
    return {
      key,
      title: key,
      subtitle: `系列聚合 · ${matched.length} 部原作`,
      sources: matched,
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white/95 backdrop-blur-xl border border-zinc-200/90 rounded-2xl w-full max-w-6xl h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200/80 bg-white/80 backdrop-blur-md flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
              <BookMarked className="w-4.5 h-4.5 text-amber-600" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-bold text-zinc-900">系列原作书架</h3>
              <p className="text-xs text-zinc-500">
                共 {parentGroups.length} 个大系列 · {seriesSources.length} 部原作（点击条目可查看分卷目录与笔记）
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索书架…"
                className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-400 w-44"
              />
            </div>

            <button
              type="button"
              onClick={() => setCollapsedParents(new Set())}
              className="px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50"
            >
              全部展开
            </button>
            <button
              type="button"
              onClick={() => setCollapsedParents(new Set(parentGroups.map((g) => g.parent)))}
              className="px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50"
            >
              全部折叠
            </button>

            {compareKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                <Columns3 className="w-3.5 h-3.5" /> 对比 ({compareKeys.length}/4)
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenEditor(null, null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" /> 管理 / 新增原作
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body (ambient glow removed, frosted glass preserved) */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-stone-50/90">
          <div className="relative h-full overflow-y-auto p-6 space-y-5">
          {parentGroups.length === 0 ? (
            <div className="text-center py-16 text-xs text-zinc-400 space-y-2">
              <p>书架为空，点击右上角「管理 / 新增原作」添加小说、漫画或游戏原作。</p>
            </div>
          ) : (
            parentGroups.map((pg) => {
              const isCollapsed = collapsedParents.has(pg.parent);
              const allInParent = Array.from(pg.children.values()).flat();
              const theme = seriesThemeMap.get(pg.parent) || getSeriesTheme(pg.parent);
              const parentCmpKey = pg.parent;
              const isParentCmp = compareKeys.includes(parentCmpKey);

              return (
                <section
                  key={pg.parent}
                  style={{
                    background: theme.sectionBg,
                    borderColor: theme.sectionBorder,
                    boxShadow:
                      'inset 0 1px 0 rgba(255,255,255,0.85), 0 8px 24px -10px rgba(15,23,42,0.1)',
                  }}
                  className="rounded-2xl border-[1.5px] overflow-hidden transition-shadow"
                >
                  <div
                    style={{
                      backgroundColor: theme.headerBg,
                      borderColor: theme.sectionBorder,
                    }}
                    className="px-4 py-3 border-b flex items-center justify-between flex-wrap gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleParentCollapse(pg.parent)}
                      className="flex items-center gap-2.5 text-left"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-zinc-600" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-600" />
                      )}
                      <span
                        className="w-1.5 h-4 rounded-full shrink-0"
                        style={{ backgroundColor: theme.accent }}
                      />
                      <h4 className="font-semibold text-sm text-zinc-900">{pg.parent}</h4>
                      <span
                        style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                        className="text-[11px] font-mono-num font-medium px-2 py-0.5 rounded-md"
                      >
                        {allInParent.length} 部原作
                      </span>
                    </button>

                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleCompare(parentCmpKey)}
                        className={`px-2.5 py-1 rounded-md border transition-colors ${
                          isParentCmp
                            ? 'bg-red-50/90 border-red-300 text-red-700 font-medium'
                            : 'bg-white/85 border-white/80 text-zinc-700 hover:bg-white'
                        }`}
                      >
                        {isParentCmp ? '✓ 对比中' : '+ 对比整系'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFilterBoardBySeries(pg.parent);
                          onClose();
                        }}
                        className="px-2.5 py-1 bg-white/85 hover:bg-white border border-white/80 rounded-md text-zinc-700 transition-colors"
                      >
                        看板筛选此系
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEditor(pg.parent, null)}
                        className="px-2.5 py-1 bg-white/85 hover:bg-white border border-white/80 rounded-md text-zinc-700 transition-colors"
                      >
                        编辑本系
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="p-4 space-y-4">
                      {Array.from(pg.children.entries()).map(([childKey, srcs]) => {
                        const childFull = childKey === '__root__' ? '' : `${pg.parent}/${childKey}`;
                        const isChildCmp = childFull ? compareKeys.includes(childFull) : false;

                        return (
                          <div key={childKey} className="space-y-2.5">
                            {childKey !== '__root__' && (
                              <div
                                style={{ borderColor: theme.cardBorder }}
                                className="flex items-center justify-between border-b pb-1.5"
                              >
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: theme.accent }}
                                  />
                                  子系列：{childKey}（{srcs.length}）
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleCompare(childFull)}
                                  className={`text-[11px] px-2 py-0.5 rounded ${
                                    isChildCmp ? 'text-red-600 font-semibold' : 'text-zinc-600 hover:text-zinc-900'
                                  }`}
                                >
                                  {isChildCmp ? '✓ 已选对比' : '+ 对比子系'}
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                              {srcs.map((src, srcIdxInSub) => {
                                const w = srcTotalWatched(src);
                                const tot = srcTotalCount(src);
                                const pct = tot > 0 ? Math.min(100, Math.round((w / tot) * 100)) : 0;
                                const verb = sourceProgressVerb(src.type);
                                const links = normalizeLinkList(src);
                                const srcCmpKey = `src:${src.id}`;
                                const isSrcCmp = compareKeys.includes(srcCmpKey);
                                const volSum = volumeSummaryText(src.volumes);
                                const cardGroupKey = `${pg.parent}::${childKey}`;
                                const canDragCard = srcs.length > 1 && Boolean(onReorderSource);
                                const isDraggingCard = draggingCard?.id === src.id;
                                const isDragOverCard =
                                  dragOverCardId === src.id &&
                                  draggingCard !== null &&
                                  draggingCard.groupKey === cardGroupKey &&
                                  draggingCard.id !== src.id;

                                return (
                                  <div
                                    key={src.id}
                                    draggable={canDragCard}
                                    onDragStart={(e) => {
                                      if (!canDragCard || !onReorderSource) return;
                                      setDraggingCard({ id: src.id, groupKey: cardGroupKey });
                                      e.dataTransfer.effectAllowed = 'move';
                                      e.dataTransfer.setData('text/plain', src.id);
                                    }}
                                    onDragOver={(e) => {
                                      if (
                                        !draggingCard ||
                                        draggingCard.groupKey !== cardGroupKey ||
                                        draggingCard.id === src.id ||
                                        !onReorderSource
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.dataTransfer.dropEffect = 'move';
                                      if (dragOverCardId !== src.id) setDragOverCardId(src.id);
                                    }}
                                    onDragLeave={(e) => {
                                      const related = e.relatedTarget as Node | null;
                                      if (related && e.currentTarget.contains(related)) return;
                                      if (dragOverCardId === src.id) setDragOverCardId(null);
                                    }}
                                    onDrop={(e) => {
                                      if (
                                        !draggingCard ||
                                        draggingCard.groupKey !== cardGroupKey ||
                                        !onReorderSource
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      const fromId = draggingCard.id;
                                      setDraggingCard(null);
                                      setDragOverCardId(null);
                                      if (fromId && fromId !== src.id) {
                                        onReorderSource(fromId, src.id);
                                      }
                                    }}
                                    onDragEnd={() => {
                                      setDraggingCard(null);
                                      setDragOverCardId(null);
                                    }}
                                    onClick={() => setDetailSourceId(src.id)}
                                    style={{
                                      backgroundColor: theme.cardBg,
                                      borderColor: isDragOverCard ? theme.accent : theme.cardBorder,
                                      boxShadow: isDragOverCard
                                        ? `0 0 0 2px ${theme.accent}44, 0 8px 20px -6px rgba(15,23,42,0.16)`
                                        : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 10px -4px rgba(15,23,42,0.06)',
                                    }}
                                    className={`group border rounded-xl p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 ${
                                      isDraggingCard ? 'opacity-45 scale-[0.98]' : ''
                                    }`}
                                  >
                                    <div className="space-y-1.5">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-start gap-1 min-w-0">
                                          {canDragCard && (
                                            <span
                                              className="mt-0.5 -ml-1 shrink-0 cursor-grab active:cursor-grabbing text-zinc-300 group-hover:text-zinc-500 transition-colors"
                                              title="拖动卡片调整顺序"
                                            >
                                              <GripVertical className="w-3.5 h-3.5" />
                                            </span>
                                          )}
                                          <div className="font-semibold text-sm text-zinc-900 leading-snug">
                                            {src.title}
                                          </div>
                                        </div>
                                        <span
                                          style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                                          className="text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0"
                                        >
                                          {src.status}
                                        </span>
                                      </div>

                                      <div className="text-[11px] text-zinc-600 flex items-center flex-wrap gap-1.5">
                                        <span className="font-medium text-zinc-700">{src.type}</span>
                                        {isNonMainOnlySource(src) && (
                                          <span
                                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${DETAIL_KIND_STYLES[primaryKindOfSource(src)].badge}`}
                                          >
                                            {primaryKindOfSource(src)}
                                          </span>
                                        )}
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono-num">
                                          {verb} {w}/{tot}
                                          {src.unit}
                                        </span>
                                        {volSum && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span>{volSum}</span>
                                          </>
                                        )}
                                      </div>

                                      {src.note && (
                                        <p className="text-[11px] text-zinc-500 line-clamp-2">{src.note}</p>
                                      )}

                                      {links.length > 0 && (
                                        <div className="pt-1">
                                          <ReadLinks
                                            links={links}
                                            fallbackLabel="链接"
                                            localOpenMode={localOpenMode}
                                            openerCfg={openerCfg}
                                            onToast={onToast}
                                            maxVisible={2}
                                          />
                                        </div>
                                      )}
                                    </div>

                                    <div className="space-y-2">
                                      <div className="w-full h-1.5 bg-zinc-900/5 rounded-full overflow-hidden">
                                        <div
                                          className="h-full rounded-full transition-all"
                                          style={{ width: `${pct}%`, backgroundColor: theme.barBg }}
                                        />
                                      </div>

                                      <div
                                        className="flex items-center justify-between gap-1 text-xs"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <div className="flex items-center gap-1">
                                          {(() => {
                                            const pk = primaryKindOfSource(src);
                                            return (
                                              <button
                                                type="button"
                                                onClick={() => onPlusSourceKind(src.id, pk)}
                                                className="px-2 py-0.5 text-[11px] font-mono-num bg-white/90 border border-zinc-200/80 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 rounded text-zinc-800 transition-colors"
                                              >
                                                +1{pk}
                                              </button>
                                            );
                                          })()}
                                          <button
                                            type="button"
                                            onClick={() => setDetailSourceId(src.id)}
                                            className="px-2 py-0.5 text-[11px] text-zinc-600 hover:text-zinc-950 font-medium"
                                          >
                                            分卷详情
                                          </button>
                                        </div>

                                        <div className="flex items-center gap-0.5">
                                          <button
                                            type="button"
                                            onClick={() => toggleCompare(srcCmpKey)}
                                            className={`px-1.5 py-0.5 text-[11px] rounded ${
                                              isSrcCmp ? 'text-red-600 font-semibold' : 'text-zinc-400 hover:text-zinc-900'
                                            }`}
                                          >
                                            {isSrcCmp ? '✓对比' : '+对比'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={srcIdxInSub === 0}
                                            onClick={() => onMoveSource(src.id, -1, true)}
                                            className="p-1 text-zinc-400 hover:text-zinc-800 disabled:opacity-25 disabled:pointer-events-none"
                                            title="子系列内上移"
                                          >
                                            <ArrowUp className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={srcIdxInSub === srcs.length - 1}
                                            onClick={() => onMoveSource(src.id, 1, true)}
                                            className="p-1 text-zinc-400 hover:text-zinc-800 disabled:opacity-25 disabled:pointer-events-none"
                                            title="子系列内下移"
                                          >
                                            <ArrowDown className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onOpenEditor(null, src.id)}
                                            className="p-1 text-zinc-400 hover:text-sky-600"
                                            title="编辑原作"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
          </div>
        </div>

        {/* Compare Sub-Modal */}
        {compareOpen && (
          <div
            className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
            onClick={() => setCompareOpen(false)}
          >
            <div
              className="bg-white border border-zinc-200 rounded-2xl w-full max-w-5xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
                <h4 className="font-editorial text-base font-bold text-zinc-900">
                  原作与系列横向对比（{compareKeys.length} 项）
                </h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCompareKeys([]);
                      setCompareOpen(false);
                    }}
                    className="text-xs text-zinc-500 hover:text-zinc-900"
                  >
                    清空选择
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareOpen(false)}
                    className="p-1 text-zinc-400 hover:text-zinc-900"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {compareKeys.map((ck) => {
                  const data = resolveCompareData(ck);
                  if (!data) return null;
                  const totalW = data.sources.reduce((s, x) => s + srcTotalWatched(x), 0);
                  const totalC = data.sources.reduce((s, x) => s + srcTotalCount(x), 0);
                  const pct = totalC > 0 ? Math.round((totalW / totalC) * 100) : 0;
                  const linkedAnimeCount = animeList.filter((a) =>
                    (a.adaptations || []).some((ad) => data.sources.some((s) => s.id === ad.sourceId))
                  ).length;

                  return (
                    <div key={ck} className="border border-zinc-200 rounded-xl p-4 flex flex-col justify-between gap-4 bg-zinc-50/40">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-zinc-900">{data.title}</div>
                            <div className="text-[11px] text-zinc-500">{data.subtitle}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompare(ck)}
                            className="text-zinc-400 hover:text-red-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="bg-zinc-950 text-white rounded-lg p-3 font-mono-num">
                          <div className="text-[10px] text-zinc-400">总进度</div>
                          <div className="text-xl font-bold mt-0.5">
                            {totalW} / {totalC}{' '}
                            <span className="text-xs font-normal text-zinc-400">({pct}%)</span>
                          </div>
                        </div>

                        <div className="space-y-1 text-xs text-zinc-600">
                          <div>包含原作：{data.sources.length} 部</div>
                          <div>关联改编动画：{linkedAnimeCount} 部</div>
                        </div>

                        <div className="space-y-1.5 border-t border-zinc-200 pt-2">
                          {data.sources.map((s) => (
                            <div key={s.id} className="text-[11px] flex justify-between gap-2">
                              <span className="truncate text-zinc-700">{s.title}</span>
                              <span className="font-mono-num text-zinc-500 shrink-0">
                                {srcTotalWatched(s)}/{srcTotalCount(s)}
                                {s.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 3-Pane Volume Detail Sub-Modal */}
        {detailSource && (() => {
          const detailParent = parseSeriesLevels(detailSource.seriesName).parent;
          const detailTheme = seriesThemeMap.get(detailParent) || getSeriesTheme(detailParent);
          const detailTotalW = srcTotalWatched(detailSource);
          const detailTotalC = srcTotalCount(detailSource);
          const detailVerb = sourceProgressVerb(detailSource.type);

          return (
            <div
              className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
              onClick={() => setDetailSourceId(null)}
            >
              <div
                className="bg-white/95 backdrop-blur-xl border border-zinc-200/90 rounded-2xl w-full max-w-6xl h-[86vh] flex flex-col shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Sub-Modal Header */}
                <div
                  style={{
                    background: detailTheme.sectionBg,
                    borderColor: detailTheme.sectionBorder,
                  }}
                  className="px-6 py-3.5 border-b flex items-center justify-between flex-wrap gap-3 shrink-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setDetailSourceId(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/85 hover:bg-white border border-white/90 shadow-xs rounded-lg text-zinc-700 transition-colors shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> 返回书架
                    </button>
                    <span
                      className="w-1.5 h-8 rounded-full shrink-0"
                      style={{ backgroundColor: detailTheme.accent }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-editorial text-lg font-bold text-zinc-900 truncate">
                          {detailSource.title}
                        </h4>
                        <span
                          style={{ backgroundColor: detailTheme.badgeBg, color: detailTheme.badgeText }}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md font-mono-num shrink-0"
                        >
                          {detailVerb} {detailTotalW}/{detailTotalC}
                          {detailSource.unit}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-600 mt-0.5">
                        {detailSource.seriesName || '独立原作'} · {detailSource.type} · {detailSource.status}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {detailSeriesSources.length > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={detailSourceIdx <= 0}
                          onClick={() => {
                            setDetailSourceId(detailSeriesSources[detailSourceIdx - 1].id);
                            setPreviewAnimeId(null);
                            setPreviewExtraIdx(null);
                            setPreviewScope('all');
                          }}
                          className="p-1.5 bg-white/85 border border-white/90 rounded-lg text-zinc-600 hover:bg-white disabled:opacity-30 shadow-xs"
                          title="同系上一部"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={detailSourceIdx >= detailSeriesSources.length - 1}
                          onClick={() => {
                            setDetailSourceId(detailSeriesSources[detailSourceIdx + 1].id);
                            setPreviewAnimeId(null);
                            setPreviewExtraIdx(null);
                            setPreviewScope('all');
                          }}
                          className="p-1.5 bg-white/85 border border-white/90 rounded-lg text-zinc-600 hover:bg-white disabled:opacity-30 shadow-xs"
                          title="同系下一部"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setAiPatchOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/85 hover:bg-indigo-50 border border-indigo-200/80 text-indigo-700 rounded-lg shadow-xs transition-colors"
                      title="导出此原作的精简 JSON 模板给 AI，或导回补全结果"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> AI 补全
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEditor(null, detailSource.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 shadow-xs"
                    >
                      <Pencil className="w-3.5 h-3.5" /> 编辑本部
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailSourceId(null)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-white/70"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Sub-Modal Body */}
                <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                  {/* Left Sidebar: Distinct Top (Adapting Anime - Cool Sky/Indigo) & Bottom (Series Sources - Warm Amber) */}
                  <div className="w-full lg:w-[292px] shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/90 bg-gradient-to-b from-slate-100/75 via-zinc-100/55 to-stone-100/80 p-3.5 overflow-y-auto space-y-3.5 text-xs">
                    {/* Left Top Region: Adapting Anime (Sky / Indigo Card) */}
                    <section className="rounded-xl border border-sky-200/85 bg-gradient-to-br from-sky-50/90 via-indigo-50/45 to-white/90 p-3 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-sky-200/70">
                        <div className="flex items-center gap-1.5 font-semibold text-sky-950">
                          <span className="w-5 h-5 rounded-md bg-sky-500/15 text-sky-700 flex items-center justify-center shrink-0">
                            <Tv className="w-3.5 h-3.5" />
                          </span>
                          <span>关联改编动画</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 font-mono-num text-[10px] font-semibold">
                          {adaptingAnime.length}
                        </span>
                      </div>

                      {adaptingAnime.length === 0 ? (
                        <p className="text-sky-700/60 py-1.5 text-[11px]">暂无关联改编动画</p>
                      ) : (
                        <div className="space-y-1.5">
                          {adaptingAnime.map((a) => {
                            const matchedAd = (a.adaptations || []).find((ad) => ad.sourceId === detailSource.id);
                            const isSelected = previewAnimeId === a.id;
                            return (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => {
                                  setPreviewAnimeId(isSelected ? null : a.id);
                                  setPreviewExtraIdx(null);
                                  setPreviewScope('all');
                                }}
                                className={`w-full text-left p-2.5 rounded-lg border transition-all ${
                                  isSelected
                                    ? 'bg-gradient-to-r from-sky-600 to-indigo-600 border-sky-600 text-white shadow-sm'
                                    : 'border-sky-200/75 bg-white/85 hover:bg-white hover:border-sky-400 text-zinc-900'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-semibold truncate">{a.title}</span>
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                                      isSelected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-sky-50 text-sky-700 border border-sky-200/70'
                                    }`}
                                  >
                                    {a.status}
                                  </span>
                                </div>
                                {matchedAd?.rangeText && (
                                  <div
                                    className={`text-[11px] font-mono-num mt-1 ${
                                      isSelected ? 'text-sky-100' : 'text-sky-700/85'
                                    }`}
                                  >
                                    改编：{matchedAd.rangeText}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Left Bottom Region: Same Series Sources (Warm Amber / Parchment Card) */}
                    <section className="rounded-xl border border-amber-200/85 bg-gradient-to-br from-amber-50/90 via-orange-50/40 to-white/90 p-3 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-amber-200/70">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                          <span className="w-5 h-5 rounded-md bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
                            <Layers className="w-3.5 h-3.5" />
                          </span>
                          <span>同系列原作</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-mono-num text-[10px] font-semibold">
                          {detailSeriesSources.length}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {detailSeriesSources.map((s, sIdx) => {
                          const isCurrent = s.id === detailSource.id;
                          const subLabel = parseSeriesLevels(s.seriesName).child;
                          const isDragging = draggingSiblingId === s.id;
                          const isDragOver =
                            dragOverSiblingId === s.id &&
                            draggingSiblingId !== null &&
                            draggingSiblingId !== s.id;
                          const canReorder = detailSeriesSources.length > 1;
                          return (
                            <div
                              key={s.id}
                              draggable={canReorder && Boolean(onReorderSource)}
                              onDragStart={(e) => {
                                if (!canReorder || !onReorderSource) return;
                                setDraggingSiblingId(s.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', s.id);
                              }}
                              onDragOver={(e) => {
                                if (!draggingSiblingId || draggingSiblingId === s.id || !onReorderSource) {
                                  return;
                                }
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverSiblingId !== s.id) setDragOverSiblingId(s.id);
                              }}
                              onDragLeave={() => {
                                if (dragOverSiblingId === s.id) setDragOverSiblingId(null);
                              }}
                              onDrop={(e) => {
                                if (!draggingSiblingId || !onReorderSource) return;
                                e.preventDefault();
                                const fromId = draggingSiblingId;
                                setDraggingSiblingId(null);
                                setDragOverSiblingId(null);
                                if (fromId && fromId !== s.id) {
                                  onReorderSource(fromId, s.id);
                                }
                              }}
                              onDragEnd={() => {
                                setDraggingSiblingId(null);
                                setDragOverSiblingId(null);
                              }}
                              onClick={() => {
                                setDetailSourceId(s.id);
                                setPreviewAnimeId(null);
                                setPreviewExtraIdx(null);
                                setPreviewScope('all');
                              }}
                              className={`group flex items-center gap-1.5 w-full text-left px-2 py-2 rounded-lg border text-xs transition-all cursor-pointer select-none ${
                                isCurrent
                                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 border-amber-600 text-white font-medium shadow-sm'
                                  : 'bg-white/85 border-amber-200/70 text-zinc-800 hover:bg-white hover:border-amber-400'
                              } ${isDragging ? 'opacity-45' : ''} ${
                                isDragOver ? 'ring-2 ring-amber-500 border-amber-500' : ''
                              }`}
                            >
                              {canReorder && onReorderSource && (
                                <span
                                  className={`shrink-0 cursor-grab active:cursor-grabbing ${
                                    isCurrent
                                      ? 'text-amber-100/80'
                                      : 'text-amber-400/80 group-hover:text-amber-600'
                                  }`}
                                  title="拖动调整顺序"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate">{s.title}</div>
                                <div
                                  className={`text-[10px] font-mono-num mt-0.5 truncate ${
                                    isCurrent ? 'text-amber-100' : 'text-amber-800/75'
                                  }`}
                                >
                                  {subLabel ? `${subLabel} · ` : ''}
                                  {s.type} · {srcTotalWatched(s)}/{srcTotalCount(s)}
                                  {s.unit}
                                </div>
                              </div>
                              {canReorder && (
                                <div
                                  className="flex flex-col shrink-0 opacity-75 group-hover:opacity-100"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={sIdx === 0}
                                    onClick={() => onMoveSource(s.id, -1, false)}
                                    className={`p-0.5 rounded disabled:opacity-25 ${
                                      isCurrent
                                        ? 'hover:bg-white/20 text-white'
                                        : 'hover:bg-amber-100 text-amber-700'
                                    }`}
                                    title="上移"
                                  >
                                    <ArrowUp className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === detailSeriesSources.length - 1}
                                    onClick={() => onMoveSource(s.id, 1, false)}
                                    className={`p-0.5 rounded disabled:opacity-25 ${
                                      isCurrent
                                        ? 'hover:bg-white/20 text-white'
                                        : 'hover:bg-amber-100 text-amber-700'
                                    }`}
                                    title="下移"
                                  >
                                    <ArrowDown className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {detailSeriesSources.length <= 1 && (
                          <p className="text-[11px] text-amber-800/60 pt-0.5">当前仅收录此 1 部原作</p>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Right Main Area: Distinct Bright Editorial Workspace with Emerald/Mint & Kind Accents */}
                  <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-gradient-to-br from-white via-stone-50/60 to-emerald-50/35">
                    {previewAnime && (
                      <div
                        className={`bg-gradient-to-r text-white rounded-xl p-4 flex items-center justify-between gap-4 text-xs shadow-lg border ${
                          focusedExtra
                            ? 'from-teal-950 via-slate-900 to-teal-950 border-teal-400/35'
                            : 'from-slate-900 via-indigo-950 to-slate-900 border-indigo-400/30'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                focusedExtra
                                  ? 'bg-teal-500/25 text-teal-200'
                                  : 'bg-sky-500/25 text-sky-200'
                              }`}
                            >
                              {focusedExtra ? '特典定位' : previewScope === 'main' ? '正篇改编定位' : '关联动画预览'}
                            </span>
                            <span className="font-semibold text-sm">{previewAnime.title}</span>
                            {focusedExtra && (
                              <span className="px-2 py-0.5 rounded bg-teal-600/80 text-white text-[11px] font-mono-num font-semibold">
                                {(focusedExtra.epNo || focusedExtra.type || '特典').trim()}
                                {focusedExtra.title ? ` · ${focusedExtra.title}` : ''}
                              </span>
                            )}
                            {adaptedVolIdxSet.size > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded text-white text-[10px] font-semibold font-mono-num ${
                                  focusedExtra ? 'bg-teal-500' : 'bg-sky-500'
                                }`}
                              >
                                已标亮 {adaptedVolIdxSet.size} {detailSource.unit}改编对应卷目
                              </span>
                            )}
                          </div>
                          <div className="text-indigo-200/85 font-mono-num flex items-center gap-2 flex-wrap">
                            {focusedExtra ? (
                              <span>
                                特典进度：{focusedExtra.watched || 0}/{focusedExtra.count || 1}集
                              </span>
                            ) : (
                              <span>
                                状态：{previewAnime.status} · 观看进度：{previewAnime.watchedEp}/{previewAnime.totalEp}集
                              </span>
                            )}
                            {previewRangeText && (
                              <span className={focusedExtra ? 'text-teal-300' : 'text-sky-300'}>
                                · 改编区间：{previewRangeText}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {focusedExtra && (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewExtraIdx(null);
                                setPreviewScope('all');
                              }}
                              className="px-2.5 py-1.5 bg-teal-900/70 text-teal-100 border border-teal-400/35 rounded-lg font-medium hover:bg-teal-800 transition-colors"
                            >
                              查看整部作品改编
                            </button>
                          )}
                          {!focusedExtra && previewScope === 'main' && allExtraItemsOnSource.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setPreviewScope('all')}
                              className="px-2.5 py-1.5 bg-indigo-900/70 text-indigo-100 border border-indigo-400/35 rounded-lg font-medium hover:bg-indigo-800 transition-colors"
                            >
                              含特典查看
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onJumpAnimeOnBoard(previewAnime.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 bg-white text-zinc-900 rounded-lg font-medium hover:bg-sky-50 transition-colors"
                          >
                            在看板中查看详情
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewAnimeId(null);
                              setPreviewExtraIdx(null);
                              setPreviewScope('all');
                            }}
                            className="p-1 text-indigo-300 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Per-Kind Progress Summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {(() => {
                        const hasAnyKind = VOL_KINDS.some((k) => readKindTotal(detailSource, k) > 0);
                        return VOL_KINDS.map((k) => {
                          const tot = readKindTotal(detailSource, k);
                          if (!tot && !(k === '正卷' && !hasAnyKind)) return null;
                          const w = readKindCount(detailSource, k);
                          const pct = tot > 0 ? Math.min(100, Math.round((w / tot) * 100)) : 0;
                          const ks = DETAIL_KIND_STYLES[k];
                          return (
                            <div
                              key={k}
                              className={`border rounded-xl p-3 space-y-2 shadow-xs ${ks.card}`}
                            >
                              <div className="flex items-center justify-between text-xs gap-1">
                                <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${ks.badge}`}>
                                  {k}
                                </span>
                                <span className="font-mono-num font-semibold text-zinc-800">
                                  {w}/{tot}
                                  {detailSource.unit}
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-white/90 border border-zinc-200/60 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{ width: `${pct}%`, backgroundColor: ks.bar }}
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-mono-num text-zinc-500">{pct}%</span>
                                {w < tot && (
                                  <button
                                    type="button"
                                    onClick={() => onPlusSourceKind(detailSource.id, k)}
                                    className="px-2 py-0.5 text-[11px] bg-white/95 border border-zinc-200/90 rounded-md hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors font-mono-num shadow-2xs"
                                  >
                                    +1 {k}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>

                    {/* Volumes Grouped by Kind */}
                    {(() => {
                      const volEntries = getVolEntries(detailSource);
                      if (volEntries.length === 0) {
                        return (
                          <div className="text-center py-12 border border-dashed border-emerald-200 rounded-2xl bg-white/75 text-xs text-zinc-500 space-y-2">
                            <BookOpen className="w-6 h-6 text-emerald-500/70 mx-auto" />
                            <p>尚未录入具体分卷目录，可点击右上角「编辑本部」添加每卷名称与链接。</p>
                          </div>
                        );
                      }

                      const activeKinds = VOL_KINDS.filter((k) => volEntries.some((v) => v.kind === k));
                      const hasAdaptedFilter = Boolean(previewAnime && adaptedVolIdxSet.size > 0);
                      return (
                        <div className="space-y-6">
                          {activeKinds.map((k) => {
                            const list = volEntries.filter((v) => v.kind === k);
                            const ks = DETAIL_KIND_STYLES[k];
                            const readInKind = list.filter((v) => v.read).length;
                            const adaptedInKind = hasAdaptedFilter
                              ? list.filter((v) => adaptedVolIdxSet.has(v.idx)).length
                              : 0;

                            return (
                              <div key={k} className="space-y-3">
                                <div
                                  className={`flex items-center justify-between px-3 py-2 rounded-xl border ${ks.headerBg}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="w-1.5 h-4 rounded-full"
                                      style={{ backgroundColor: ks.bar }}
                                    />
                                    <h5 className="font-semibold text-sm text-zinc-900">{k}目录</h5>
                                    {adaptedInKind > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-600 text-white text-[11px] font-medium font-mono-num">
                                        <Tv className="w-3 h-3" />
                                        含本作改编 {adaptedInKind} {detailSource.unit}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`text-xs font-mono-num font-semibold px-2 py-0.5 rounded-md border ${ks.badge}`}
                                  >
                                    {readInKind} / {list.length} {detailSource.unit}
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {list.map((v, idxInKind) => {
                                    const volNo = idxInKind + 1;
                                    const lbl = v.label;
                                    const noteKey = `${detailSource.id}:${k}:${volNo}`;
                                    const noteVal = noteInputs[noteKey] || '';
                                    const isAdaptedByMain = Boolean(
                                      previewAnime && mainAdaptedVolIdxSet.has(v.idx)
                                    );
                                    const extraLabelsForVol = previewAnime
                                      ? extraAdaptedVolLabels.get(v.idx) || []
                                      : [];
                                    const isAdaptedByExtra = extraLabelsForVol.length > 0;
                                    const isAdaptedByPreview = isAdaptedByMain || isAdaptedByExtra;
                                    const useTealHighlight = isAdaptedByExtra && !isAdaptedByMain;
                                    const prevVolDate = idxInKind > 0 ? list[idxInKind - 1]?.date : '';
                                    const gapInfo =
                                      idxInKind > 0 && v.date && prevVolDate
                                        ? formatVolumeDateGap(prevVolDate, v.date)
                                        : null;

                                    return (
                                      <div
                                        key={v.id || volNo}
                                        data-adapted-vol={isAdaptedByPreview ? 'true' : undefined}
                                        className={`border rounded-xl p-3.5 space-y-2.5 text-xs transition-all ${
                                          useTealHighlight
                                            ? v.read
                                              ? 'border-2 border-teal-500 ring-2 ring-teal-300/60 bg-gradient-to-br from-teal-50/90 via-emerald-50/45 to-white shadow-md'
                                              : 'border-2 border-teal-500 ring-2 ring-teal-300/60 bg-gradient-to-br from-teal-50/95 via-cyan-50/45 to-white shadow-md'
                                            : isAdaptedByMain
                                            ? v.read
                                              ? 'border-2 border-sky-500 ring-2 ring-sky-300/60 bg-gradient-to-br from-sky-50/90 via-emerald-50/45 to-white shadow-md'
                                              : 'border-2 border-sky-500 ring-2 ring-sky-300/60 bg-gradient-to-br from-sky-50/95 via-indigo-50/45 to-white shadow-md'
                                            : v.read
                                            ? `border-emerald-300/85 bg-gradient-to-br from-emerald-50/85 via-teal-50/40 to-white/95 shadow-xs ${
                                                hasAdaptedFilter ? 'opacity-55 hover:opacity-100' : ''
                                              }`
                                            : `border-zinc-200/90 bg-white/95 hover:border-zinc-300 shadow-xs ${
                                                hasAdaptedFilter ? 'opacity-55 hover:opacity-100' : ''
                                              }`
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <span
                                              className={`inline-block font-mono-num font-semibold text-[11px] px-1.5 py-0.5 rounded border mr-1.5 ${
                                                useTealHighlight
                                                  ? 'bg-teal-600 text-white border-teal-600'
                                                  : isAdaptedByMain
                                                  ? 'bg-sky-600 text-white border-sky-600'
                                                  : v.read
                                                  ? 'bg-emerald-100/90 text-emerald-800 border-emerald-200'
                                                  : ks.badge
                                              }`}
                                            >
                                              {lbl}
                                            </span>
                                            {isAdaptedByMain && (
                                              <span className="inline-flex items-center gap-1 font-sans font-semibold text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300 mr-1.5 align-middle">
                                                <Tv className="w-2.5 h-2.5 text-sky-600" />
                                                本作改编
                                              </span>
                                            )}
                                            {isAdaptedByExtra && (
                                              <span className="inline-flex items-center gap-1 font-sans font-semibold text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-300 mr-1.5 align-middle">
                                                <Tv className="w-2.5 h-2.5 text-teal-600" />
                                                {extraLabelsForVol.join(' / ')} 改编
                                              </span>
                                            )}
                                            <span className="font-semibold text-zinc-900">
                                              {v.name || '未命名'}
                                            </span>
                                            {v.date && (
                                              <span className="ml-2 text-[11px] font-mono-num text-zinc-400 whitespace-nowrap">
                                                {v.date}
                                              </span>
                                            )}
                                            {gapInfo && (
                                              <span
                                                title={gapInfo.title}
                                                className="ml-1.5 inline-block text-[10px] font-mono-num text-zinc-500 bg-white/75 border border-zinc-200/80 px-1.5 py-0.5 rounded leading-none align-middle whitespace-nowrap"
                                              >
                                                {gapInfo.text}
                                              </span>
                                            )}
                                          </div>

                                          <button
                                            type="button"
                                            onClick={() => onToggleVolumeRead(detailSource.id, k, volNo)}
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition-colors ${
                                              v.read
                                                ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-2xs'
                                                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-900 hover:text-white'
                                            }`}
                                          >
                                            {v.read ? (
                                              <>
                                                <Check className="w-3 h-3" /> 已读
                                              </>
                                            ) : (
                                              '标记已读'
                                            )}
                                          </button>
                                        </div>

                                        {v.intro && (
                                          <p className="text-zinc-600 leading-relaxed bg-white/60 rounded-lg px-2.5 py-1.5 border border-zinc-200/50">
                                            {v.intro}
                                          </p>
                                        )}

                                        {v.links.length > 0 && (
                                          <ReadLinks
                                            links={v.links}
                                            fallbackLabel="阅读"
                                            localOpenMode={localOpenMode}
                                            openerCfg={openerCfg}
                                            onToast={onToast}
                                          />
                                        )}

                                        {/* Multi-note list */}
                                        {v.notes.length > 0 && (
                                          <div className="space-y-1 pt-0.5">
                                            {v.notes.map((nt, ni) => (
                                              <div
                                                key={ni}
                                                className="flex items-start justify-between gap-2 bg-amber-50/85 border border-amber-200/80 rounded-lg px-2.5 py-1.5 text-amber-950"
                                              >
                                                <span>{nt}</span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onDeleteVolumeNote(detailSource.id, k, volNo, ni)
                                                  }
                                                  className="text-amber-500 hover:text-red-600 shrink-0"
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                </button>
                                              </div>
                                            ))}
                                          </div>
                                        )}

                                        <div className="flex items-center gap-1.5 pt-0.5">
                                          <input
                                            type="text"
                                            value={noteVal}
                                            onChange={(e) =>
                                              setNoteInputs((p) => ({ ...p, [noteKey]: e.target.value }))
                                            }
                                            onKeyDown={(e) => {
                                              if (e.nativeEvent.isComposing) return;
                                              if (e.key === 'Enter' && noteVal.trim()) {
                                                e.preventDefault();
                                                onAddVolumeNote(detailSource.id, k, volNo, noteVal);
                                                setNoteInputs((p) => ({ ...p, [noteKey]: '' }));
                                              }
                                            }}
                                            placeholder="+ 本卷笔记（回车保存）"
                                            className="flex-1 px-2.5 py-1 text-[11px] bg-white/90 border border-dashed border-zinc-300 rounded-lg focus:outline-none focus:border-emerald-500"
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
              <AiPatchModal
                open={aiPatchOpen}
                onClose={() => setAiPatchOpen(false)}
                heading="原作分卷 AI 补全（导入 / 导出）"
                targetTitle={detailSource.title}
                fileName={`原作补全_${sanitizeFileName(detailSource.title)}.json`}
                templateData={buildSourceAiPatch(detailSource, { existingSources: seriesSources })}
                existingSources={seriesSources}
                saveHint="已读状态与个人笔记不会被改动。"
                onApplyPatch={(parsed, opts) => {
                  const res = mergeSourceAiPatch(detailSource, parsed, { overwrite: opts.overwrite });
                  const created = createRelatedSourcesFromPatch(
                    parsed,
                    res.next,
                    seriesSources,
                    opts.selectedRelatedIndices,
                    opts.relatedSubSeriesOverrides
                  );
                  if (res.changedCount > 0 || created.length > 0) {
                    if (onApplySourceAiBatch) {
                      onApplySourceAiBatch(
                        res.changedCount > 0 ? res.next : null,
                        created,
                        detailSource.id
                      );
                    } else if (res.changedCount > 0) {
                      onUpdateSource(res.next);
                    }
                  }
                  const summaryParts: string[] = [];
                  if (res.changedCount > 0) summaryParts.push(res.summary);
                  if (created.length > 0) {
                    const titles = created
                      .slice(0, 3)
                      .map((c) => `${c.title}(${c.type})`)
                      .join('、');
                    const more = created.length > 3 ? ` 等 ${created.length} 部` : '';
                    summaryParts.push(`新建 ${created.length} 部同系列原作：${titles}${more}`);
                  }
                  const finalSummary =
                    summaryParts.length > 0 ? summaryParts.join('；') : res.summary;
                  onToast(finalSummary);
                  return finalSummary;
                }}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
};
