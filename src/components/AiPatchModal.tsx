import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Loader2,
  Maximize2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  type AiApiConfig,
  type AiConfigStore,
  getActiveAiProfile,
  getAiProviderMeta,
  hasUsableAiConfig,
  loadAiConfigStore,
  requestAiPatchCompletion,
  saveAiConfigStore,
} from '../utils/aiConfig';
import {
  buildAiPatchPreview,
  downloadAiPatchJson,
  parseAiPatchJson,
} from '../utils/aiPatch';
import { AiPatchPreviewModal } from './AiPatchPreviewModal';
import { AiPatchPreviewView } from './AiPatchPreviewView';
import { AiSettingsModal } from './AiSettingsModal';

interface AiPatchModalProps {
  open: boolean;
  onClose: () => void;
  heading: string;
  targetTitle: string;
  fileName: string;
  templateData: unknown;
  onApplyPatch: (parsed: Record<string, unknown>, options: { overwrite: boolean }) => string;
  saveHint?: string;
}

export const AiPatchModal: React.FC<AiPatchModalProps> = ({
  open,
  onClose,
  heading,
  targetTitle,
  fileName,
  templateData,
  onApplyPatch,
  saveHint = '已读 / 已看进度、个人笔记与封面不会被改动。',
}) => {
  const [pasteText, setPasteText] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadedOnce, setDownloadedOnce] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiStore, setAiStore] = useState<AiConfigStore | null>(null);
  const [aiCfg, setAiCfg] = useState<AiApiConfig | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatusText, setAiStatusText] = useState('');
  const [aiGeneratedNotice, setAiGeneratedNotice] = useState(false);
  const [aiSearchCount, setAiSearchCount] = useState(0);
  const [aiSearchWarning, setAiSearchWarning] = useState('');
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('raw');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const downloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setPasteText('');
      setOverwrite(false);
      setErrorMsg('');
      setCopied(false);
      setDownloaded(false);
      setDownloadedOnce(false);
      setLoadedFileName('');
      setIsDragging(false);
      setAiLoading(false);
      setAiStatusText('');
      setAiGeneratedNotice(false);
      setAiSearchCount(0);
      setAiSearchWarning('');
      setViewMode('raw');
      setPreviewModalOpen(false);
      void loadAiConfigStore().then((store) => {
        setAiStore(store);
        setAiCfg(getActiveAiProfile(store));
      });
    }
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
        downloadTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const preventNav = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    };
    const clearDrag = () => setIsDragging(false);
    window.addEventListener('dragover', preventNav);
    window.addEventListener('drop', preventNav);
    window.addEventListener('drop', clearDrag);
    window.addEventListener('dragend', clearDrag);
    return () => {
      window.removeEventListener('dragover', preventNav);
      window.removeEventListener('drop', preventNav);
      window.removeEventListener('drop', clearDrag);
      window.removeEventListener('dragend', clearDrag);
    };
  }, [open]);

  const parsedPreview = useMemo(() => {
    const trimmed = pasteText.trim();
    if (!trimmed) return { preview: null, parseError: '' };
    try {
      const parsed = parseAiPatchJson(trimmed);
      return {
        preview: buildAiPatchPreview(templateData, parsed, { overwrite }),
        parseError: '',
      };
    } catch (err) {
      return {
        preview: null,
        parseError: err instanceof Error ? err.message : 'JSON 格式不正确',
      };
    }
  }, [pasteText, templateData, overwrite]);

  if (!open) return null;

  const handleDownload = () => {
    downloadAiPatchJson(fileName, templateData);
    setDownloaded(true);
    setDownloadedOnce(true);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      setDownloaded(false);
      downloadTimerRef.current = null;
    }, 2400);
  };

  const handleCopy = async () => {
    const json = JSON.stringify(templateData, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setPasteText(json);
      setErrorMsg('自动复制失败，已填入下方文本框供你全选复制');
    }
  };

  const loadDroppedOrSelectedFile = async (file: File) => {
    const lower = (file.name || '').toLowerCase();
    if (
      lower &&
      !lower.endsWith('.json') &&
      !lower.endsWith('.txt') &&
      file.type !== 'application/json' &&
      file.type !== 'text/plain'
    ) {
      setErrorMsg('请拖入或选择 .json / .txt 文件');
      return;
    }
    try {
      const text = await file.text();
      setPasteText(text);
      setLoadedFileName(file.name);
      setAiGeneratedNotice(false);
      setAiSearchCount(0);
      setAiSearchWarning('');
      setErrorMsg('');
      try {
        parseAiPatchJson(text);
        setViewMode('preview');
        setPreviewModalOpen(true);
      } catch {
        setViewMode('raw');
        setPreviewModalOpen(false);
      }
    } catch {
      setErrorMsg('读取文件失败，请重试');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadDroppedOrSelectedFile(file);
  };

  const isFileDrag = (e: React.DragEvent): boolean => {
    const types = e.dataTransfer?.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const dt = e.dataTransfer;
    let file: File | null | undefined = dt?.files?.[0];
    if (!file && dt?.items) {
      for (let i = 0; i < dt.items.length; i++) {
        const item = dt.items[i];
        if (item.kind === 'file') {
          file = item.getAsFile();
          if (file) break;
        }
      }
    }
    if (!file) {
      setErrorMsg('未读取到拖入的文件（若在桌面端遇到拦截，请先点击「选择 JSON 文件」或重新打包 EXE）');
      return;
    }
    await loadDroppedOrSelectedFile(file);
  };

  const handleConfirmApply = () => {
    setErrorMsg('');
    try {
      const parsed = parseAiPatchJson(pasteText);
      onApplyPatch(parsed, { overwrite });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导入失败，请检查 JSON 格式');
    }
  };

  const handleQuickSwitchProfile = async (nextId: string) => {
    if (!aiStore || nextId === aiStore.activeProfileId) return;
    const nextStore = await saveAiConfigStore({
      ...aiStore,
      activeProfileId: nextId,
    });
    setAiStore(nextStore);
    setAiCfg(getActiveAiProfile(nextStore));
  };

  const handleAiGenerate = async () => {
    const store = aiStore || (await loadAiConfigStore());
    const cfg = getActiveAiProfile(store);
    setAiStore(store);
    setAiCfg(cfg);
    if (!hasUsableAiConfig(cfg)) {
      setSettingsOpen(true);
      return;
    }
    setAiLoading(true);
    setAiStatusText(
      cfg.keenableSearch ? '正在通过 Keenable 联网搜索...' : 'AI 查询生成中...'
    );
    setAiGeneratedNotice(false);
    setAiSearchCount(0);
    setAiSearchWarning('');
    setErrorMsg('');
    try {
      const { text, searchCount, searchWarning } = await requestAiPatchCompletion(
        cfg,
        templateData,
        {
          targetTitle,
          onStatus: setAiStatusText,
        }
      );
      setPasteText(text);
      setLoadedFileName('');
      setAiGeneratedNotice(true);
      setAiSearchCount(searchCount);
      setAiSearchWarning(searchWarning || '');
      try {
        parseAiPatchJson(text);
        setViewMode('preview');
        setPreviewModalOpen(true);
      } catch {
        setViewMode('raw');
        setPreviewModalOpen(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI 生成失败，请检查接口配置或网络代理');
    } finally {
      setAiLoading(false);
      setAiStatusText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => void handleDrop(e)}
        className={`relative bg-white border rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] transition-colors ${
          isDragging ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-zinc-200'
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/90 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-indigo-700">
            <Upload className="w-8 h-8" />
            <span className="text-sm font-semibold">松开鼠标以载入 JSON 文件</span>
            <span className="text-[11px] text-indigo-600/80">支持 .json / .txt 补全结果文件</span>
          </div>
        )}
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h4 className="font-semibold text-sm text-zinc-900">{heading}</h4>
              <p className="text-[11px] text-zinc-500 truncate">{targetTitle || '未命名条目'}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/85 border border-zinc-200 text-zinc-700 hover:bg-zinc-100 transition-colors"
              title="配置本地 Gemini / OpenAI 兼容 API 接口"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              接口设置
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

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Step 1: Export or One-Click AI */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-zinc-800">1. 生成或导出补全模板</span>
              {aiStore && aiStore.profiles.length > 1 ? (
                <select
                  value={aiStore.activeProfileId}
                  onChange={(e) => void handleQuickSwitchProfile(e.target.value)}
                  className="text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200/80 rounded-md px-2 py-0.5 focus:outline-none focus:border-indigo-400 max-w-[230px]"
                  title="快速切换已保存的 AI 接口方案"
                >
                  {aiStore.profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {getAiProviderMeta(p.provider).shortLabel}
                    </option>
                  ))}
                </select>
              ) : (
                aiCfg && hasUsableAiConfig(aiCfg) && (
                  <span className="text-[10px] font-mono-num text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-1.5 py-0.5 rounded">
                    {getAiProviderMeta(aiCfg.provider).shortLabel} · {aiCfg.model}
                    {aiCfg.keenableSearch
                      ? ' · Keenable'
                      : aiCfg.provider === 'gemini' && aiCfg.enableSearch
                        ? ' · 联网'
                        : ''}
                  </span>
                )
              )}
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              可直接点「AI 一键生成」自动查询填入下方预览；也可以下载或复制模板丢给任意网页版 AI。
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAiGenerate()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 font-medium transition-colors shadow-xs"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {aiStatusText || 'AI 查询生成中...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    AI 一键生成
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  downloaded
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                {downloaded ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    已下载模板
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    下载 JSON 模板
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 font-medium transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    已复制模板
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    复制模板文本
                  </>
                )}
              </button>
            </div>
            {downloadedOnce && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  已触发下载：<span className="font-mono-num">{fileName}</span>（请到系统下载目录查看）
                </span>
              </div>
            )}
          </div>

          {/* Step 2: Import */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-zinc-800">2. 导入 AI 补全结果</span>
                {aiGeneratedNotice && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-medium">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    AI 已填入，请核对后导入
                  </span>
                )}
                {aiSearchCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 text-[10px] font-medium">
                    参考 {aiSearchCount} 条联网结果
                  </span>
                )}
                {loadedFileName && (
                  <span
                    title={loadedFileName}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-mono-num max-w-[180px] truncate"
                  >
                    <Check className="w-3 h-3 shrink-0" />
                    {loadedFileName}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {pasteText.trim() && (
                  <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('preview')}
                      disabled={!parsedPreview.preview}
                      title={parsedPreview.parseError || '直观查看本次新增与更新的内容'}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        viewMode === 'preview' && parsedPreview.preview
                          ? 'bg-white text-zinc-900 shadow-2xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      变更预览
                      {parsedPreview.preview && parsedPreview.preview.totalChanges > 0 && (
                        <span className="font-mono-num text-[10px] text-indigo-600">
                          {parsedPreview.preview.totalChanges}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('raw')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                        viewMode === 'raw' || !parsedPreview.preview
                          ? 'bg-white text-zinc-900 shadow-2xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      原始 JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewModalOpen(true)}
                      disabled={!parsedPreview.preview}
                      title="弹出独立大窗口，完整分层查看全部新增条目"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-indigo-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <Maximize2 className="w-3 h-3" />
                      弹出预览
                    </button>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json,text/plain"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100 font-medium transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  选择 JSON 文件
                </button>
              </div>
            </div>

            <div className="relative rounded-xl">
              {viewMode === 'preview' && parsedPreview.preview ? (
                <AiPatchPreviewView preview={parsedPreview.preview} overwrite={overwrite} />
              ) : (
                <textarea
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    if (loadedFileName) setLoadedFileName('');
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="直接拖入 JSON 文件到窗口任意位置，或粘贴 AI 返回的内容（支持带 ```json 代码块）..."
                  rows={8}
                  className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 bg-white focus:border-indigo-500 font-mono-num text-[11px] leading-relaxed focus:outline-none resize-y transition-colors"
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 select-none">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                  className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>允许覆盖已有内容（默认仅填空缺）</span>
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {saveHint}
              </span>
            </div>

            {aiSearchWarning && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                {aiSearchWarning}
              </div>
            )}
            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                {errorMsg}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-medium"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleConfirmApply}
            disabled={!pasteText.trim()}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors"
          >
            确认导入补全
          </button>
        </div>
      </div>

      <AiSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(cfg, store) => {
          setAiCfg(cfg);
          setAiStore(store);
        }}
      />

      {parsedPreview.preview && (
        <AiPatchPreviewModal
          open={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          onViewRawJson={() => {
            setPreviewModalOpen(false);
            setViewMode('raw');
          }}
          onConfirmApply={() => {
            setPreviewModalOpen(false);
            handleConfirmApply();
          }}
          targetTitle={targetTitle}
          preview={parsedPreview.preview}
          overwrite={overwrite}
          onToggleOverwrite={setOverwrite}
          saveHint={saveHint}
          searchCount={aiSearchCount}
          searchWarning={aiSearchWarning}
        />
      )}
    </div>
  );
};
