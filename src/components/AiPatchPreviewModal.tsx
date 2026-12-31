import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Film,
  Info,
  Layers,
  Library,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AiPatchChangeKind,
  AiPatchFieldDiff,
  AiPatchPreview,
} from '../utils/aiPatch';

interface AiPatchPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onViewRawJson: () => void;
  onConfirmApply: () => void;
  targetTitle: string;
  preview: AiPatchPreview;
  overwrite: boolean;
  onToggleOverwrite: (next: boolean) => void;
  saveHint: string;
  searchCount?: number;
  searchWarning?: string;
  selectedRelatedIndices?: Set<number>;
  onToggleRelated?: (index: number) => void;
  onToggleAllRelated?: (selectAll: boolean) => void;
  relatedSubSeriesOverrides?: Record<number, string>;
  onChangeRelatedSubSeries?: (index: number, nextSubSeries: string) => void;
}

type SectionFilter =
  | { kind: 'all' }
  | { kind: 'basic' }
  | { kind: 'episodes' }
  | { kind: 'extras' }
  | { kind: 'extra'; index: number }
  | { kind: 'volumes' }
  | { kind: 'related' };

const KIND_STYLE: Record<AiPatchChangeKind, { label: string; className: string }> = {
  add: {
    label: '新增',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  replace: {
    label: '覆盖',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  append: {
    label: '追加',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
};

const KindBadge: React.FC<{ kind: AiPatchChangeKind }> = ({ kind }) => {
  const meta = KIND_STYLE[kind];
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 leading-none ${meta.className}`}
    >
      {meta.label}
    </span>
  );
};

const FullFieldRow: React.FC<{ field: AiPatchFieldDiff }> = ({ field }) => (
  <div className="flex items-start gap-2 text-xs leading-relaxed">
    <span className="text-zinc-500 shrink-0 min-w-[60px] text-[11px] pt-0.5">
      {field.label}
    </span>
    <span className="pt-0.5 shrink-0">
      <KindBadge kind={field.kind} />
    </span>
    <div className="min-w-0 flex-1 break-words whitespace-pre-wrap">
      {field.kind === 'replace' && field.oldValue ? (
        <div className="space-y-1">
          <div className="text-[11px] text-zinc-400 line-through">
            {field.oldValue}
          </div>
          <div className="text-zinc-900 font-medium">{field.newValue}</div>
        </div>
      ) : (
        <span
          className={
            field.label === '标题' ||
            field.label === '卷名' ||
            field.label === '话名' ||
            field.label === '章名' ||
            field.label === '篇名'
              ? 'font-semibold text-zinc-900'
              : 'text-zinc-800'
          }
        >
          {field.newValue}
        </span>
      )}
    </div>
  </div>
);

export const AiPatchPreviewModal: React.FC<AiPatchPreviewModalProps> = ({
  open,
  onClose,
  onViewRawJson,
  onConfirmApply,
  targetTitle,
  preview,
  overwrite,
  onToggleOverwrite,
  saveHint,
  searchCount = 0,
  searchWarning,
  selectedRelatedIndices,
  onToggleRelated,
  onToggleAllRelated,
  relatedSubSeriesOverrides,
  onChangeRelatedSubSeries,
}) => {
  const [filter, setFilter] = useState<SectionFilter>({ kind: 'all' });
  const [collapsedExtras, setCollapsedExtras] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (open) {
      setFilter({ kind: 'all' });
      setCollapsedExtras({});
    }
  }, [open]);

  const allExtrasCollapsed = useMemo(() => {
    if (preview.extras.length === 0) return false;
    return preview.extras.every((_, i) => Boolean(collapsedExtras[i]));
  }, [preview.extras, collapsedExtras]);

  if (!open) return null;

  const isSource = preview.block === 'series_source_patch';
  const sourceUnit = (preview.unit || '卷').trim() || '卷';
  const isChapterSource = sourceUnit === '话' || sourceUnit === '章';
  const sourceSectionLabel = `原作分${sourceUnit}`;
  const sourceNewBadge = `新增${sourceUnit}`;
  const formatVolKind = (kind: string) => (kind === '正卷' && isChapterSource ? '正篇' : kind);
  const showBasic =
    preview.basicFields.length > 0 && (filter.kind === 'all' || filter.kind === 'basic');
  const showEpisodes =
    preview.episodes.length > 0 && (filter.kind === 'all' || filter.kind === 'episodes');
  const relatedSources = preview.relatedSources || [];
  const newRelatedSources = relatedSources.filter((r) => !r.alreadyExists);
  const selectedRelatedCount = newRelatedSources.filter((r) =>
    selectedRelatedIndices ? selectedRelatedIndices.has(r.index) : true
  ).length;
  const showVolumes =
    preview.volumes.length > 0 && (filter.kind === 'all' || filter.kind === 'volumes');
  const showRelated =
    relatedSources.length > 0 && (filter.kind === 'all' || filter.kind === 'related');
  const visibleExtras = preview.extras
    .map((ex, index) => ({ ex, index }))
    .filter(
      ({ index }) =>
        filter.kind === 'all' ||
        filter.kind === 'extras' ||
        (filter.kind === 'extra' && filter.index === index)
    );

  const toggleExtra = (idx: number) => {
    setCollapsedExtras((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const setAllExtras = (collapsed: boolean) => {
    const next: Record<number, boolean> = {};
    preview.extras.forEach((_, i) => {
      next[i] = collapsed;
    });
    setCollapsedExtras(next);
  };

  const navBtnClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${
      active
        ? 'bg-indigo-50 text-indigo-800 font-semibold border border-indigo-200/80'
        : 'text-zinc-700 hover:bg-zinc-100 border border-transparent'
    }`;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-zinc-200 rounded-2xl w-full max-w-5xl h-[88vh] max-h-[820px] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-gradient-to-r from-indigo-50/70 via-white to-teal-50/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-sm text-zinc-900">
                  AI 补全变更预览
                </h4>
                {preview.totalChanges > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-medium font-mono-num">
                    共 {preview.totalChanges} 处变动
                  </span>
                )}
                {searchCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-medium">
                    参考 {searchCount} 条联网结果
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                {targetTitle || '未命名条目'} · 完整显示本次将写入的全部新增 / 追加 / 覆盖内容
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-[11px] text-zinc-700 cursor-pointer select-none hover:bg-zinc-50">
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(e) => onToggleOverwrite(e.target.checked)}
                className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>允许覆盖已有内容</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
              title="关闭预览窗"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile overwrite + quick summary strip */}
        <div className="sm:hidden px-4 py-2 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-700 select-none">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => onToggleOverwrite(e.target.checked)}
              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>允许覆盖已有内容</span>
          </label>
          <span className="text-[10px] text-zinc-500">
            {isSource
              ? `原作 ${preview.volumes.length} ${sourceUnit}`
              : `正篇 ${preview.episodes.length} · 特典 ${preview.extras.length}`}
          </span>
        </div>

        {searchWarning && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-800 shrink-0">
            {searchWarning}
          </div>
        )}

        {!overwrite &&
          ((preview.skippedDetailCount || 0) > 0 ||
            (preview.skippedEpCount || 0) > 0 ||
            (preview.skippedVolCount || 0) > 0) && (
            <div className="px-5 py-2 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between gap-3 flex-wrap shrink-0">
              <span className="text-[11px] text-amber-900">
                另有{' '}
                {[
                  (preview.skippedVolCount || 0) > 0
                    ? `原作 ${preview.skippedVolCount} ${sourceUnit}`
                    : '',
                  (preview.skippedEpCount || 0) > 0
                    ? `正篇 ${preview.skippedEpCount} 集`
                    : '',
                  (preview.skippedDetailCount || 0) > 0
                    ? `特典 ${preview.skippedDetailCount} 集详情`
                    : '',
                ]
                  .filter(Boolean)
                  .join('、')}{' '}
                因为<strong>本地已有文字</strong>而被跳过未显示（若之前导入过错位或占位内容，可覆盖更新）。
              </span>
              <button
                type="button"
                onClick={() => onToggleOverwrite(true)}
                className="px-2.5 py-1 rounded-md bg-amber-600 text-white hover:bg-amber-700 text-[11px] font-medium shrink-0 transition-colors"
              >
                开启覆盖并查看全部
              </button>
            </div>
          )}

        {/* Body: Left Hierarchy Sidebar + Right Full Detail Area */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {preview.totalChanges > 0 && !preview.error && (
            <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-zinc-200 bg-zinc-50/70 p-3 overflow-x-auto md:overflow-y-auto">
              <div className="flex md:flex-col gap-1 min-w-max md:min-w-0">
                <button
                  type="button"
                  onClick={() => setFilter({ kind: 'all' })}
                  className={navBtnClass(filter.kind === 'all')}
                >
                  <span className="truncate">全部变更</span>
                  <span className="font-mono-num text-[10px] text-zinc-500 shrink-0">
                    {preview.totalChanges}
                  </span>
                </button>

                {preview.basicFields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter({ kind: 'basic' })}
                    className={navBtnClass(filter.kind === 'basic')}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Info className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
                      基础信息
                    </span>
                    <span className="font-mono-num text-[10px] text-zinc-500 shrink-0">
                      {preview.basicFields.length}
                    </span>
                  </button>
                )}

                {preview.episodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter({ kind: 'episodes' })}
                    className={navBtnClass(filter.kind === 'episodes')}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Film className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                      正篇分集
                    </span>
                    <span className="font-mono-num text-[10px] text-indigo-600 shrink-0">
                      {preview.episodes.length}集
                    </span>
                  </button>
                )}

                {preview.extras.length > 0 && (
                  <div className="flex md:flex-col gap-1 md:pt-1">
                    <button
                      type="button"
                      onClick={() => setFilter({ kind: 'extras' })}
                      className={navBtnClass(filter.kind === 'extras')}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Sparkles className="w-3.5 h-3.5 shrink-0 text-teal-600" />
                        OVA / 特典
                      </span>
                      <span className="font-mono-num text-[10px] text-teal-700 shrink-0">
                        {preview.extras.length}条
                      </span>
                    </button>
                    <div className="hidden md:flex flex-col gap-0.5 pl-3 ml-2 border-l border-zinc-200">
                      {preview.extras.map((ex, idx) => {
                        const active = filter.kind === 'extra' && filter.index === idx;
                        return (
                          <button
                            key={`${ex.type}-${ex.epNo}-${idx}`}
                            type="button"
                            onClick={() => {
                              setFilter({ kind: 'extra', index: idx });
                              setCollapsedExtras((prev) => ({ ...prev, [idx]: false }));
                            }}
                            className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] transition-colors text-left ${
                              active
                                ? 'bg-teal-50 text-teal-900 font-semibold border border-teal-200/80'
                                : 'text-zinc-600 hover:bg-zinc-100 border border-transparent'
                            }`}
                          >
                            <span className="truncate">
                              {ex.epNo}
                              {ex.label ? ` · ${ex.label}` : ''}
                            </span>
                            <span
                              className={`text-[10px] font-mono-num shrink-0 ${
                                ex.isNew
                                  ? 'text-emerald-600 font-semibold'
                                  : (ex.skippedDetailCount || 0) > 0 && ex.details.length > 0
                                    ? 'text-amber-700'
                                    : 'text-zinc-400'
                              }`}
                              title={
                                (ex.skippedDetailCount || 0) > 0
                                  ? `已显示 ${ex.details.length} 集，另有 ${ex.skippedDetailCount} 集因本地已有文字未覆盖`
                                  : undefined
                              }
                            >
                              {ex.isNew
                                ? '新'
                                : ex.details.length > 0
                                  ? (ex.skippedDetailCount || 0) > 0
                                    ? `${ex.details.length}+${ex.skippedDetailCount}`
                                    : `${ex.details.length}集`
                                  : (ex.skippedDetailCount || 0) > 0
                                    ? `跳过${ex.skippedDetailCount}`
                                    : `${ex.fields.length}项`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {preview.volumes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter({ kind: 'volumes' })}
                    className={navBtnClass(filter.kind === 'volumes')}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <BookOpen className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                      {sourceSectionLabel}
                    </span>
                    <span className="font-mono-num text-[10px] text-indigo-600 shrink-0">
                      {preview.volumes.length}{sourceUnit}
                    </span>
                  </button>
                )}

                {relatedSources.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter({ kind: 'related' })}
                    className={navBtnClass(filter.kind === 'related')}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Library className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      同系列其他原作
                    </span>
                    <span className="font-mono-num text-[10px] text-emerald-700 shrink-0">
                      {newRelatedSources.length > 0
                        ? `${selectedRelatedCount}/${newRelatedSources.length}`
                        : `已有${relatedSources.length}`}
                    </span>
                  </button>
                )}
              </div>

              <div className="hidden md:block mt-4 pt-3 border-t border-zinc-200/80 text-[10px] text-zinc-500 leading-relaxed">
                为保持清晰，这里只列出本次会<strong className="text-zinc-700">新增 / 追加 / 覆盖</strong>的字段；未变化的已有字段已自动隐藏。
              </div>
            </aside>
          )}

          {/* Right detail pane */}
          <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 bg-zinc-50/40 space-y-5">
            {preview.error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-5 text-xs text-rose-700">
                {preview.error}
              </div>
            ) : preview.totalChanges === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center space-y-2">
                <p className="text-sm font-semibold text-zinc-800">
                  未检测到可补充的新内容
                </p>
                <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">
                  {overwrite
                    ? 'AI 返回的内容与当前已有字段完全一致，没有需要更新的项目。'
                    : '你当前的已有字段已完整保留；如果想查看并替换为 AI 返回的新内容，请勾选右上角「允许覆盖已有内容」。'}
                </p>
              </div>
            ) : (
              <>
                {/* Basic Info */}
                {showBasic && (
                  <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200/80 flex items-center gap-2">
                      <Info className="w-4 h-4 text-zinc-500" />
                      <h5 className="text-xs font-semibold text-zinc-900">
                        基础信息（{preview.basicFields.length} 项）
                      </h5>
                    </div>
                    <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-3">
                      {preview.basicFields.map((f, idx) => (
                        <div
                          key={`${f.label}-${idx}`}
                          className={
                            f.newValue.length > 48 || (f.oldValue && f.oldValue.length > 48)
                              ? 'lg:col-span-2 pb-2 border-b border-zinc-100 last:border-b-0 last:pb-0'
                              : 'pb-2 border-b border-zinc-100 last:border-b-0 last:pb-0'
                          }
                        >
                          <FullFieldRow field={f} />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Main Episodes */}
                {showEpisodes && (
                  <section className="space-y-2.5">
                    <div className="flex items-center gap-2 px-0.5">
                      <Film className="w-4 h-4 text-indigo-600" />
                      <h5 className="text-xs font-semibold text-zinc-900">
                        正篇分集（{preview.episodes.length} 集）
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {preview.episodes.map((ep) => (
                        <div
                          key={ep.epNo}
                          className="rounded-xl border border-indigo-200/70 bg-white overflow-hidden shadow-2xs"
                        >
                          <div className="px-3.5 py-2 bg-indigo-50/50 border-b border-indigo-100 flex items-center justify-between gap-2">
                            <span className="text-xs font-mono-num font-semibold text-indigo-950">
                              第 {ep.epNo} 集
                            </span>
                            {ep.isNew && (
                              <span className="px-1.5 py-0.5 rounded border border-indigo-200 bg-white text-indigo-700 text-[10px] font-medium leading-none">
                                新增集
                              </span>
                            )}
                          </div>
                          <div className="p-3.5 space-y-2">
                            {ep.fields.map((f, idx) => (
                              <FullFieldRow key={`${ep.epNo}-${f.label}-${idx}`} field={f} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Extra Tracks */}
                {visibleExtras.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-teal-600" />
                        <h5 className="text-xs font-semibold text-zinc-900">
                          OVA / OAD / SP / 特别篇（{visibleExtras.length} 条
                          {preview.extraDetailCount > 0 && (filter.kind === 'all' || filter.kind === 'extras')
                            ? ` · 共 ${preview.extraDetailCount} 集详情`
                            : ''}
                          ）
                        </h5>
                      </div>
                      {visibleExtras.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setAllExtras(!allExtrasCollapsed)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60 transition-colors"
                        >
                          {allExtrasCollapsed ? (
                            <>
                              <ChevronsUpDown className="w-3.5 h-3.5" />
                              全部展开
                            </>
                          ) : (
                            <>
                              <ChevronsDownUp className="w-3.5 h-3.5" />
                              全部收起
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {visibleExtras.map(({ ex, index }) => {
                      const collapsed = Boolean(collapsedExtras[index]);
                      return (
                        <div
                          key={`${ex.type}-${ex.epNo}-${index}`}
                          className="rounded-xl border border-teal-200/80 bg-white overflow-hidden shadow-2xs"
                        >
                          <button
                            type="button"
                            onClick={() => toggleExtra(index)}
                            className="w-full px-4 py-2.5 bg-teal-50/60 hover:bg-teal-50 border-b border-teal-100 flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {collapsed ? (
                                <ChevronRight className="w-4 h-4 text-teal-700 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-teal-700 shrink-0" />
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-white border border-teal-200 text-teal-700 text-[10px] font-semibold shrink-0">
                                {ex.type}
                              </span>
                              <span className="text-xs font-semibold text-zinc-900 truncate">
                                {ex.epNo}
                                {ex.label ? ` · ${ex.label}` : ''}
                              </span>
                              {ex.details.length > 0 && (
                                <span className="text-[11px] font-mono-num text-teal-700 shrink-0">
                                  ({ex.details.length}集详情)
                                </span>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 leading-none ${
                                ex.isNew
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-white text-teal-700 border-teal-200'
                              }`}
                            >
                              {ex.isNew ? `新增轨道${ex.newCount ? ` · ${ex.newCount}集` : ''}` : '更新轨道'}
                            </span>
                          </button>

                          {!collapsed && (
                            <div className="p-4 space-y-3.5">
                              {ex.fields.length > 0 && (
                                <div className="rounded-lg bg-zinc-50/70 border border-zinc-200/70 p-3 grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-2.5">
                                  {ex.fields.map((f, fIdx) => (
                                    <div
                                      key={`${index}-meta-${fIdx}`}
                                      className={
                                        f.newValue.length > 36 || (f.oldValue && f.oldValue.length > 36)
                                          ? 'lg:col-span-2'
                                          : ''
                                      }
                                    >
                                      <FullFieldRow field={f} />
                                    </div>
                                  ))}
                                </div>
                              )}

                              {(ex.skippedDetailCount || 0) > 0 && !overwrite && (
                                <div className="rounded-lg bg-amber-50/70 border border-amber-200/70 px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11px] text-amber-800">
                                    这条特典另有 <strong>{ex.skippedDetailCount} 集</strong> 因为本地已有文字而被跳过，未显示在下方。
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onToggleOverwrite(true)}
                                    className="text-[11px] font-medium text-amber-900 underline hover:text-amber-950 shrink-0"
                                  >
                                    开启覆盖查看对比
                                  </button>
                                </div>
                              )}

                              {ex.details.length > 0 && (
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                                  {ex.details.map((d) => (
                                    <div
                                      key={d.epNo}
                                      className="rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3 space-y-1.5"
                                    >
                                      <div className="flex items-center gap-1.5 pb-1 border-b border-zinc-200/70">
                                        <span className="text-[11px] font-mono-num font-semibold text-teal-800">
                                          第 {d.epNo} 集
                                        </span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {d.fields.map((f, fIdx) => (
                                          <FullFieldRow key={`${index}-d-${d.epNo}-${fIdx}`} field={f} />
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </section>
                )}

                {/* Series Source Volumes */}
                {showVolumes && (
                  <section className="space-y-2.5">
                    <div className="flex items-center gap-2 px-0.5">
                      <BookOpen className="w-4 h-4 text-indigo-600" />
                      <h5 className="text-xs font-semibold text-zinc-900">
                        {sourceSectionLabel}（{preview.volumes.length} {sourceUnit}）
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {preview.volumes.map((v, idx) => (
                        <div
                          key={`${v.kind}-${v.volNo}-${idx}`}
                          className="rounded-xl border border-indigo-200/70 bg-white overflow-hidden shadow-2xs"
                        >
                          <div className="px-3.5 py-2 bg-indigo-50/50 border-b border-indigo-100 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700 text-[10px] font-semibold">
                                {formatVolKind(v.kind)}
                              </span>
                              <span className="text-xs font-mono-num font-semibold text-indigo-950">
                                第 {v.volNo} {sourceUnit}
                              </span>
                            </div>
                            {v.isNew && (
                              <span className="px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-semibold leading-none">
                                {sourceNewBadge}
                              </span>
                            )}
                          </div>
                          <div className="p-3.5 space-y-2">
                            {v.fields.map((f, fIdx) => (
                              <FullFieldRow key={`${v.kind}-${v.volNo}-${fIdx}`} field={f} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Related Series Sources to Batch-Create */}
                {showRelated && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Library className="w-4 h-4 text-emerald-600" />
                        <h5 className="text-xs font-semibold text-zinc-900">
                          同系列其他原作（将新建 {selectedRelatedCount} 部）
                        </h5>
                      </div>
                      {onToggleAllRelated && newRelatedSources.length > 1 && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => onToggleAllRelated(true)}
                            className="px-2 py-0.5 rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                          >
                            全选可新增
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleAllRelated(false)}
                            className="px-2 py-0.5 rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                          >
                            全不选
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                      {relatedSources.map((item) => {
                        const checked =
                          !item.alreadyExists &&
                          (selectedRelatedIndices ? selectedRelatedIndices.has(item.index) : true);
                        return (
                          <div
                            key={`${item.title}-${item.type}-${item.index}`}
                            onClick={() => {
                              if (!item.alreadyExists) onToggleRelated?.(item.index);
                            }}
                            className={`rounded-xl border overflow-hidden shadow-2xs transition-colors block ${
                              item.alreadyExists
                                ? 'border-zinc-200 bg-zinc-50/70 opacity-75 cursor-not-allowed'
                                : checked
                                  ? 'border-emerald-300 bg-white ring-1 ring-emerald-100 cursor-pointer'
                                  : 'border-zinc-200 bg-white/80 hover:border-zinc-300 cursor-pointer'
                            }`}
                          >
                            <div
                              className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
                                item.alreadyExists
                                  ? 'bg-zinc-100/70 border-zinc-200'
                                  : checked
                                    ? 'bg-emerald-50/60 border-emerald-100'
                                    : 'bg-zinc-50/70 border-zinc-100'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={item.alreadyExists}
                                  checked={checked}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => onToggleRelated?.(item.index)}
                                  className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 shrink-0 disabled:opacity-50"
                                />
                                <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-700 text-[10px] font-semibold shrink-0">
                                  {item.type}
                                </span>
                                <span className="text-xs font-semibold text-zinc-900 truncate">
                                  {item.title}
                                </span>
                              </div>
                              {item.alreadyExists ? (
                                <span
                                  title={
                                    item.existingTitle && item.existingTitle !== item.title
                                      ? `匹配到书架已有：${item.existingTitle}`
                                      : undefined
                                  }
                                  className="px-1.5 py-0.5 rounded border border-zinc-200 bg-white text-zinc-500 text-[10px] font-medium shrink-0"
                                >
                                  {item.existingTitle && item.existingTitle !== item.title
                                    ? `已有：${item.existingTitle}`
                                    : '书架已有'}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-semibold shrink-0">
                                  将新建
                                </span>
                              )}
                            </div>
                            <div className="p-3.5 space-y-1.5 text-[11px] leading-relaxed">
                              <div className="flex items-center gap-2 flex-wrap text-zinc-600">
                                <span>{item.status}</span>
                                <span className="text-zinc-300">·</span>
                                <span className="font-mono-num font-medium text-zinc-800">
                                  共 {item.total} {item.unit}
                                </span>
                                {item.volumesCount > 0 ? (
                                  <span className="text-emerald-700">
                                    （含 {item.volumesCount} {item.unit}明细）
                                  </span>
                                ) : (
                                  <span className="text-zinc-400">
                                    （先建条目骨架，可随后补全明细）
                                  </span>
                                )}
                              </div>
                              <div
                                className="flex items-center gap-1.5 flex-wrap pt-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-[10px] font-medium text-zinc-500 shrink-0">
                                  归入子系列
                                </span>
                                {item.alreadyExists ? (
                                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] text-zinc-600">
                                    {(item.existingSubSeries !== undefined
                                      ? item.existingSubSeries
                                      : item.subSeries) || '无子系列'}
                                  </span>
                                ) : onChangeRelatedSubSeries ? (
                                  <input
                                    type="text"
                                    value={
                                      Object.prototype.hasOwnProperty.call(
                                        relatedSubSeriesOverrides || {},
                                        item.index
                                      )
                                        ? relatedSubSeriesOverrides![item.index]
                                        : item.subSeries
                                    }
                                    onChange={(e) =>
                                      onChangeRelatedSubSeries(item.index, e.target.value)
                                    }
                                    placeholder="如：正篇 / 外传（留空不分组）"
                                    className="w-40 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50/40 text-[11px] text-zinc-800 focus:outline-none focus:border-emerald-500 focus:bg-white"
                                  />
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-700 font-medium">
                                    {item.subSeries || '无子系列'}
                                  </span>
                                )}
                              </div>
                              {item.note && (
                                <p className="text-zinc-700 break-words">{item.note}</p>
                              )}
                              {item.links.length > 0 && (
                                <p className="text-zinc-500 break-all">
                                  链接：
                                  {item.links
                                    .map((l) => (l.label ? `${l.label} (${l.url})` : l.url))
                                    .join('、')}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {saveHint}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onViewRawJson}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-medium transition-colors"
            >
              <Code2 className="w-3.5 h-3.5" />
              原始 JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-medium transition-colors"
            >
              返回
            </button>
            <button
              type="button"
              onClick={onConfirmApply}
              disabled={Boolean(preview.error)}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors"
            >
              确认导入补全
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
