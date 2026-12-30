import React from 'react';
import { BookOpen, Film, Info, Sparkles } from 'lucide-react';
import type { AiPatchChangeKind, AiPatchFieldDiff, AiPatchPreview } from '../utils/aiPatch';

interface AiPatchPreviewViewProps {
  preview: AiPatchPreview;
  overwrite: boolean;
}

const KIND_STYLE: Record<AiPatchChangeKind, { label: string; className: string }> = {
  add: {
    label: '新增',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  replace: {
    label: '覆盖',
    className: 'bg-amber-50 text-amber-700 border-amber-200/80',
  },
  append: {
    label: '追加',
    className: 'bg-sky-50 text-sky-700 border-sky-200/80',
  },
};

const KindTag: React.FC<{ kind: AiPatchChangeKind }> = ({ kind }) => {
  const meta = KIND_STYLE[kind];
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 leading-none ${meta.className}`}
    >
      {meta.label}
    </span>
  );
};

const FieldRow: React.FC<{ field: AiPatchFieldDiff; compact?: boolean }> = ({ field, compact }) => {
  return (
    <div
      className={`flex items-start gap-2 ${
        compact ? 'text-[11px] leading-relaxed' : 'text-[11px] leading-relaxed py-1.5 border-b border-zinc-100 last:border-b-0'
      }`}
    >
      <span className="text-zinc-500 shrink-0 min-w-[54px]">{field.label}</span>
      <KindTag kind={field.kind} />
      <div className="min-w-0 flex-1 text-zinc-800 break-words">
        {field.kind === 'replace' && field.oldValue ? (
          <div className="space-y-0.5">
            <div className="text-zinc-400 line-through line-clamp-2" title={field.oldValue}>
              {field.oldValue}
            </div>
            <div className="text-zinc-900 font-medium line-clamp-3" title={field.newValue}>
              {field.newValue}
            </div>
          </div>
        ) : (
          <span
            className={
              field.label === '标题' ||
              field.label === '卷名' ||
              field.label === '话名' ||
              field.label === '章名' ||
              field.label === '篇名'
                ? 'font-medium text-zinc-900 line-clamp-2'
                : 'line-clamp-3'
            }
            title={field.newValue}
          >
            {field.newValue}
          </span>
        )}
      </div>
    </div>
  );
};

export const AiPatchPreviewView: React.FC<AiPatchPreviewViewProps> = ({ preview, overwrite }) => {
  if (preview.error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-4 text-[11px] text-rose-700">
        {preview.error}
      </div>
    );
  }

  if (preview.totalChanges === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-7 text-center space-y-1">
        <p className="text-xs font-medium text-zinc-700">未检测到可补充的新内容</p>
        <p className="text-[11px] text-zinc-500">
          {overwrite
            ? 'AI 返回的内容与当前已有字段相同，没有需要更新的项目。'
            : '已有字段均已保留；如果想用 AI 返回内容替换现有内容，可勾选下方「允许覆盖已有内容」。'}
        </p>
      </div>
    );
  }

  const sourceUnit = (preview.unit || '卷').trim() || '卷';
  const isChapterSource = sourceUnit === '话' || sourceUnit === '章';
  const sourceSectionLabel = `原作分${sourceUnit}`;
  const sourceNewBadge = `新增${sourceUnit}`;
  const formatVolKind = (kind: string) => (kind === '正卷' && isChapterSource ? '正篇' : kind);

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 max-h-[330px] overflow-y-auto p-3 space-y-3">
      {/* Compact summary counts */}
      <div className="flex items-center gap-1.5 flex-wrap pb-2 border-b border-zinc-200/80">
        <span className="text-[11px] font-medium text-zinc-600 mr-1">本次将变动：</span>
        {preview.basicFields.length > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-white border border-zinc-200 text-[10px] font-medium text-zinc-700">
            基础信息 {preview.basicFields.length} 项
          </span>
        )}
        {preview.episodes.length > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-[10px] font-medium text-indigo-700">
            正篇分集 {preview.episodes.length} 集
          </span>
        )}
        {preview.extras.length > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200/80 text-[10px] font-medium text-teal-700">
            特典 {preview.extras.length} 条
            {preview.extraDetailCount > 0 ? `（含 ${preview.extraDetailCount} 集详情）` : ''}
          </span>
        )}
        {preview.volumes.length > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-[10px] font-medium text-indigo-700">
            {sourceSectionLabel} {preview.volumes.length} {sourceUnit}
          </span>
        )}
      </div>

      {/* Basic fields */}
      {preview.basicFields.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-100 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-zinc-500" />
            <span className="text-[11px] font-semibold text-zinc-800">基础信息</span>
          </div>
          <div className="px-3 py-1">
            {preview.basicFields.map((f, idx) => (
              <FieldRow key={`${f.label}-${idx}`} field={f} />
            ))}
          </div>
        </section>
      )}

      {/* Main episodes */}
      {preview.episodes.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <div className="px-3 py-1.5 bg-indigo-50/60 border-b border-indigo-100 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-[11px] font-semibold text-indigo-900">
              正篇分集（{preview.episodes.length} 集）
            </span>
          </div>
          <div className="divide-y divide-zinc-100">
            {preview.episodes.map((ep) => (
              <div key={ep.epNo} className="px-3 py-2 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono-num font-semibold text-zinc-900">
                    第{ep.epNo}集
                  </span>
                  {ep.isNew && (
                    <span className="px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-[10px] font-medium leading-none">
                      新增集
                    </span>
                  )}
                </div>
                <div className="space-y-1 pl-0.5">
                  {ep.fields.map((f, idx) => (
                    <FieldRow key={`${ep.epNo}-${f.label}-${idx}`} field={f} compact />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Extra tracks (OVA / OAD / SP / Special) */}
      {preview.extras.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 px-0.5">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" />
            <span className="text-[11px] font-semibold text-zinc-800">
              OVA / OAD / SP / 特别篇（{preview.extras.length} 条）
            </span>
          </div>
          {preview.extras.map((ex, idx) => (
            <div
              key={`${ex.type}-${ex.epNo}-${idx}`}
              className="rounded-lg border border-teal-200/80 bg-white overflow-hidden"
            >
              <div className="px-3 py-1.5 bg-teal-50/60 border-b border-teal-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-white border border-teal-200 text-teal-700 text-[10px] font-semibold shrink-0">
                    {ex.type}
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-900 truncate">
                    {ex.epNo}
                    {ex.label ? ` · ${ex.label}` : ''}
                  </span>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 leading-none ${
                    ex.isNew
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-white text-teal-700 border-teal-200'
                  }`}
                >
                  {ex.isNew ? `新增轨道${ex.newCount ? ` · ${ex.newCount}集` : ''}` : '更新轨道'}
                </span>
              </div>
              <div className="px-3 py-2 space-y-2">
                {ex.fields.length > 0 && (
                  <div className="space-y-1">
                    {ex.fields.map((f, fIdx) => (
                      <FieldRow key={`${idx}-meta-${fIdx}`} field={f} compact />
                    ))}
                  </div>
                )}
                {ex.details.length > 0 && (
                  <div className={ex.fields.length > 0 ? 'pt-2 border-t border-zinc-100 space-y-1.5' : 'space-y-1.5'}>
                    {ex.details.map((d) => (
                      <div key={d.epNo} className="rounded-md bg-zinc-50/80 border border-zinc-100 px-2.5 py-1.5 space-y-0.5">
                        <div className="text-[10px] font-mono-num font-semibold text-teal-800">
                          第{d.epNo}集
                        </div>
                        {d.fields.map((f, fIdx) => (
                          <FieldRow key={`${idx}-d-${d.epNo}-${fIdx}`} field={f} compact />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Source volumes */}
      {preview.volumes.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
          <div className="px-3 py-1.5 bg-indigo-50/60 border-b border-indigo-100 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-[11px] font-semibold text-indigo-900">
              {sourceSectionLabel}（{preview.volumes.length} {sourceUnit}）
            </span>
          </div>
          <div className="divide-y divide-zinc-100">
            {preview.volumes.map((v, idx) => (
              <div key={`${v.kind}-${v.volNo}-${idx}`} className="px-3 py-2 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-medium">
                    {formatVolKind(v.kind)}
                  </span>
                  <span className="text-[11px] font-mono-num font-semibold text-zinc-900">
                    第{v.volNo}{sourceUnit}
                  </span>
                  {v.isNew && (
                    <span className="px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-medium leading-none">
                      {sourceNewBadge}
                    </span>
                  )}
                </div>
                <div className="space-y-1 pl-0.5">
                  {v.fields.map((f, fIdx) => (
                    <FieldRow key={`${v.kind}-${v.volNo}-${fIdx}`} field={f} compact />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
