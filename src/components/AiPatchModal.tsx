import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import { downloadAiPatchJson, parseAiPatchJson } from '../utils/aiPatch';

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setPasteText('');
      setOverwrite(false);
      setErrorMsg('');
      setCopied(false);
    }
  }, [open]);

  if (!open) return null;

  const handleDownload = () => {
    downloadAiPatchJson(fileName, templateData);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setPasteText(text);
      setErrorMsg('');
    } catch {
      setErrorMsg('读取文件失败，请重试');
    }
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
        className="bg-white border border-zinc-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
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
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Step 1: Export */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-2.5">
            <div className="font-semibold text-zinc-800">1. 导出精简模板给 AI</div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              模板自带中文填写说明（<span className="font-mono-num">_guide</span>），直接丢给任意 AI，让它只返回补全后的 JSON 即可。
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                下载 JSON 模板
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
          </div>

          {/* Step 2: Import */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-zinc-800">2. 导入 AI 补全结果</span>
              <div className="flex items-center gap-2">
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

            <textarea
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="直接粘贴 AI 返回的 JSON 内容（支持带 ```json 代码块）..."
              rows={8}
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 bg-white font-mono-num text-[11px] leading-relaxed focus:outline-none focus:border-indigo-500 resize-y"
            />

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
    </div>
  );
};
