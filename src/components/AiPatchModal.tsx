import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  FolderPlus,
  Globe,
  Loader2,
  Maximize2,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SeriesSource } from '../types';
import {
  type AiApiConfig,
  type AiConfigStore,
  type AiPatchWatchConfig,
  getActiveAiProfile,
  getAiProviderMeta,
  hasUsableAiConfig,
  loadAiConfigStore,
  requestAiPatchCompletion,
  sanitizeAiPatchWatchConfig,
  saveAiConfigStore,
} from '../utils/aiConfig';
import {
  buildAiPatchPreview,
  downloadAiPatchJson,
  parseAiPatchJson,
} from '../utils/aiPatch';
import {
  attachPatchToken,
  DEFAULT_AI_PATCH_WATCH_CONFIG,
  evaluatePatchDownloadCandidate,
  fetchDefaultDownloadDir,
  generatePatchToken,
  getShortDirLabel,
  type MatchedPatchDownload,
  pickLocalDirectory,
  resolveEffectiveWatchDirs,
  saveAndCopyAiPatchFile,
  scanMatchingPatchDownloads,
} from '../utils/aiPatchWatch';
import {
  type AiPatchWebBridgeResult,
  downloadUserscriptFile,
  listenWebAiBridgeResults,
  normalizeWebAiUrl,
  queueAndOpenWebAiTemplate,
  takePendingWebAiResults,
  WEB_AI_QUICK_PRESETS,
} from '../utils/aiWebBridge';
import { getTauriInvoke } from '../utils/links';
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
  existingSources?: ReadonlyArray<SeriesSource>;
  onApplyPatch: (
    parsed: Record<string, unknown>,
    options: {
      overwrite: boolean;
      selectedRelatedIndices?: number[];
      relatedSubSeriesOverrides?: Record<number, string>;
    }
  ) => string;
  saveHint?: string;
}

export const AiPatchModal: React.FC<AiPatchModalProps> = ({
  open,
  onClose,
  heading,
  targetTitle,
  fileName,
  templateData,
  existingSources,
  onApplyPatch,
  saveHint = '已读 / 已看进度、个人笔记与封面不会被改动。',
}) => {
  const [pasteText, setPasteText] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadedOnce, setDownloadedOnce] = useState(false);
  const [downloadedFileCopied, setDownloadedFileCopied] = useState(false);
  const [downloadedSavedDirect, setDownloadedSavedDirect] = useState(false);
  const [downloadedSavedName, setDownloadedSavedName] = useState('');
  const [downloadedSavedPath, setDownloadedSavedPath] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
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
  const [watchConfig, setWatchConfig] = useState<AiPatchWatchConfig>(DEFAULT_AI_PATCH_WATCH_CONFIG);
  const [watchConfigLoaded, setWatchConfigLoaded] = useState(false);
  const [webAiUrlDraft, setWebAiUrlDraft] = useState('');
  const [sendingWebAi, setSendingWebAi] = useState(false);
  const [defaultDownloadDir, setDefaultDownloadDir] = useState('');
  const [watchPanelOpen, setWatchPanelOpen] = useState(false);
  const [watchScanning, setWatchScanning] = useState(false);
  const [watchHint, setWatchHint] = useState('');
  const [watchError, setWatchError] = useState('');
  const [selectedRelatedIndices, setSelectedRelatedIndices] = useState<Set<number>>(new Set());
  const [relatedSubSeriesOverrides, setRelatedSubSeriesOverrides] = useState<Record<number, string>>({});
  const [detectedMatches, setDetectedMatches] = useState<MatchedPatchDownload[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const patchTokenRef = useRef<string>('');
  const openedAtMsRef = useRef<number>(0);
  const exportedJsonSetRef = useRef<Set<string>>(new Set());
  const dismissedKeysRef = useRef<Set<string>>(new Set());
  const scanningRef = useRef(false);
  const isTauriEnv = Boolean(getTauriInvoke());

  const effectiveWatchDirs = useMemo(
    () => resolveEffectiveWatchDirs(watchConfig, defaultDownloadDir),
    [watchConfig, defaultDownloadDir]
  );

  useEffect(() => {
    let cancelled = false;
    if (open) {
      patchTokenRef.current = generatePatchToken();
      openedAtMsRef.current = Date.now();
      exportedJsonSetRef.current = new Set();
      dismissedKeysRef.current = new Set();
      setPasteText('');
      setOverwrite(false);
      setErrorMsg('');
      setCopied(false);
      setDownloaded(false);
      setDownloadedOnce(false);
      setDownloadedFileCopied(false);
      setDownloadedSavedDirect(false);
      setDownloadedSavedName('');
      setDownloadedSavedPath('');
      setSavingTemplate(false);
      setLoadedFileName('');
      setIsDragging(false);
      setAiLoading(false);
      setAiStatusText('');
      setAiGeneratedNotice(false);
      setAiSearchCount(0);
      setAiSearchWarning('');
      setViewMode('raw');
      setPreviewModalOpen(false);
      setWatchConfigLoaded(false);
      setWatchPanelOpen(false);
      setWatchScanning(false);
      setWatchHint('');
      setWatchError('');
      setDetectedMatches([]);
      void loadAiConfigStore().then((store) => {
        if (cancelled) return;
        setAiStore(store);
        setAiCfg(getActiveAiProfile(store));
        const nextWatch = store.patchWatch
          ? sanitizeAiPatchWatchConfig(store.patchWatch)
          : DEFAULT_AI_PATCH_WATCH_CONFIG;
        setWatchConfig(nextWatch);
        setWebAiUrlDraft(nextWatch.webAiUrl || '');
        setWatchConfigLoaded(true);
      });
      if (isTauriEnv) {
        void fetchDefaultDownloadDir().then((dir) => {
          if (cancelled) return;
          setDefaultDownloadDir(dir);
        });
      }
    }
    return () => {
      cancelled = true;
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
        downloadTimerRef.current = null;
      }
    };
  }, [open, isTauriEnv]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (settingsOpen) setSettingsOpen(false);
        else if (previewModalOpen) setPreviewModalOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, settingsOpen, previewModalOpen, onClose]);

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
        preview: buildAiPatchPreview(templateData, parsed, { overwrite, existingSources }),
        parseError: '',
      };
    } catch (err) {
      return {
        preview: null,
        parseError: err instanceof Error ? err.message : 'JSON 格式不正确',
      };
    }
  }, [pasteText, templateData, overwrite, existingSources]);

  const relatedIdentityKey = useMemo(() => {
    const list = parsedPreview.preview?.relatedSources || [];
    return list.map((r) => `${r.index}:${r.title}:${r.type}`).join('|');
  }, [parsedPreview.preview?.relatedSources]);

  const relatedExistsKey = useMemo(() => {
    const list = parsedPreview.preview?.relatedSources || [];
    return list.map((r) => `${r.index}:${r.alreadyExists ? 1 : 0}`).join('|');
  }, [parsedPreview.preview?.relatedSources]);

  useEffect(() => {
    setRelatedSubSeriesOverrides({});
    const list = parsedPreview.preview?.relatedSources || [];
    const next = new Set<number>();
    list.forEach((item) => {
      if (!item.alreadyExists) next.add(item.index);
    });
    setSelectedRelatedIndices(next);
  }, [relatedIdentityKey]);

  useEffect(() => {
    const list = parsedPreview.preview?.relatedSources || [];
    const blocked = new Set(list.filter((item) => item.alreadyExists).map((item) => item.index));
    if (blocked.size === 0) return;
    setSelectedRelatedIndices((prev) => {
      let changed = false;
      const next = new Set(prev);
      blocked.forEach((idx) => {
        if (next.delete(idx)) changed = true;
      });
      return changed ? next : prev;
    });
  }, [relatedExistsKey]);

  const handleChangeRelatedSubSeries = (index: number, nextSubSeries: string) => {
    setRelatedSubSeriesOverrides((prev) => ({ ...prev, [index]: nextSubSeries }));
  };

  const handleToggleRelated = (index: number) => {
    setSelectedRelatedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleToggleAllRelated = (selectAll: boolean) => {
    const list = parsedPreview.preview?.relatedSources || [];
    if (!selectAll) {
      setSelectedRelatedIndices(new Set());
      return;
    }
    const next = new Set<number>();
    list.forEach((item) => {
      if (!item.alreadyExists) next.add(item.index);
    });
    setSelectedRelatedIndices(next);
  };

  const runWatchScanRef = useRef<(mode: 'auto' | 'manual') => Promise<void>>(async () => {});

  runWatchScanRef.current = async (mode: 'auto' | 'manual') => {
    if (!open || !isTauriEnv || scanningRef.current) return;
    if (mode === 'auto' && (!watchConfigLoaded || !watchConfig.enabled)) return;
    const dirs = effectiveWatchDirs;
    if (dirs.length === 0) {
      if (mode === 'manual') {
        setWatchError('尚未找到可检测的下载目录，请先选择主目录或添加备选文件夹');
        setWatchHint('');
      }
      return;
    }
    scanningRef.current = true;
    setWatchScanning(true);
    setWatchError('');
    try {
      const sinceMs =
        mode === 'manual' ? Math.max(0, Date.now() - 30 * 60 * 1000) : openedAtMsRef.current;
      const hits = await scanMatchingPatchDownloads({
        dirs,
        sinceMs,
        templateData,
        targetTitle,
        patchToken: patchTokenRef.current,
        overwrite,
        exportedJsonSet: exportedJsonSetRef.current,
        dismissedKeys: dismissedKeysRef.current,
        existingSources,
      });
      setDetectedMatches(hits);
      if (mode === 'manual') {
        if (hits.length > 0) {
          setWatchHint(`已发现 ${hits.length} 个匹配文件`);
        } else {
          setWatchHint(`已检查 ${dirs.length} 个目录，暂未发现最近 30 分钟内的匹配补全文件`);
        }
      } else if (hits.length > 0) {
        setWatchHint('');
      }
    } finally {
      scanningRef.current = false;
      setWatchScanning(false);
    }
  };

  const ingestBridgeResultsRef = useRef<(items: AiPatchWebBridgeResult[]) => void>(() => {});
  ingestBridgeResultsRef.current = (items: AiPatchWebBridgeResult[]) => {
    if (!open || !Array.isArray(items) || items.length === 0) return;
    const incomingMatches: MatchedPatchDownload[] = [];
    items.forEach((item) => {
      const candidate = {
        path: `web-bridge://${item.jobId || item.receivedMs}`,
        fileName: `${targetTitle || '网页AI补全'}_回传.json`,
        dir: '网页 AI 油猴',
        modifiedMs: item.receivedMs || Date.now(),
        size: item.content.length,
        content: item.content,
      };
      const hit = evaluatePatchDownloadCandidate(candidate, {
        templateData,
        targetTitle,
        patchToken: patchTokenRef.current,
        overwrite,
        exportedJsonSet: exportedJsonSetRef.current,
        dismissedKeys: dismissedKeysRef.current,
        existingSources,
      });
      if (hit) {
        incomingMatches.push({
          ...hit,
          dirLabel: '网页 AI 油猴',
        });
      }
    });
    if (incomingMatches.length > 0) {
      setDetectedMatches((prev) => {
        const seen = new Set(prev.map((m) => m.key));
        const merged = [...incomingMatches.filter((m) => !seen.has(m.key)), ...prev];
        merged.sort((a, b) => {
          if (a.matchLevel !== b.matchLevel) return a.matchLevel === 'token' ? -1 : 1;
          return b.modifiedMs - a.modifiedMs;
        });
        return merged;
      });
      setWatchHint('已收到来自网页 AI 油猴脚本的补全结果，请点击「载入并预览」核对');
    }
  };

  useEffect(() => {
    if (!open || !isTauriEnv) return;
    void takePendingWebAiResults().then((pending) => {
      if (pending.length > 0) ingestBridgeResultsRef.current(pending);
    });
    const unlisten = listenWebAiBridgeResults((item) => {
      ingestBridgeResultsRef.current([item]);
    });
    return () => {
      unlisten();
    };
  }, [open, isTauriEnv]);

  useEffect(() => {
    if (!open || !isTauriEnv) return;
    let timerId: number | null = null;
    const scheduleScan = () => {
      if (document.visibilityState === 'hidden') return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        void takePendingWebAiResults().then((pending) => {
          if (pending.length > 0) ingestBridgeResultsRef.current(pending);
        });
        if (watchConfigLoaded && watchConfig.enabled) {
          void runWatchScanRef.current('auto');
        }
      }, 260);
    };
    window.addEventListener('focus', scheduleScan);
    document.addEventListener('visibilitychange', scheduleScan);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('focus', scheduleScan);
      document.removeEventListener('visibilitychange', scheduleScan);
    };
  }, [open, isTauriEnv, watchConfigLoaded, watchConfig.enabled]);

  if (!open) return null;

  const persistWatchConfig = async (next: AiPatchWatchConfig) => {
    const clean = sanitizeAiPatchWatchConfig(next);
    setWatchConfig(clean);
    setWatchError('');
    setWatchHint('');
    const store = aiStore || (await loadAiConfigStore());
    const nextStore = await saveAiConfigStore({
      ...store,
      patchWatch: clean,
    });
    setAiStore(nextStore);
    if (nextStore.patchWatch) {
      setWatchConfig(sanitizeAiPatchWatchConfig(nextStore.patchWatch));
    }
  };

  const handleToggleWatchEnabled = (enabled: boolean) => {
    void persistWatchConfig({ ...watchConfig, enabled });
  };

  const handlePickPrimaryDir = async () => {
    if (!isTauriEnv) {
      setWatchError('当前为网页版环境，仅桌面版 EXE 支持选择本地文件夹并自动检测');
      return;
    }
    try {
      const picked = await pickLocalDirectory({
        title: '选择 AI 补全结果的主下载目录',
        defaultPath: watchConfig.primaryDir || defaultDownloadDir || undefined,
      });
      if (!picked) return;
      await persistWatchConfig({
        ...watchConfig,
        enabled: true,
        primaryDir: picked,
      });
      setWatchHint(`已设为主目录：${getShortDirLabel(picked)}`);
    } catch (err) {
      setWatchError(`选择目录失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleResetPrimaryDir = () => {
    void persistWatchConfig({ ...watchConfig, primaryDir: '' });
  };

  const handleAddFallbackDir = async () => {
    if (!isTauriEnv) {
      setWatchError('当前为网页版环境，仅桌面版 EXE 支持添加备选本地文件夹');
      return;
    }
    if (watchConfig.fallbackDirs.length >= 8) {
      setWatchError('最多可添加 8 个备选下载文件夹');
      return;
    }
    try {
      const picked = await pickLocalDirectory({
        title: '添加备选下载文件夹',
        defaultPath: defaultDownloadDir || watchConfig.primaryDir || undefined,
      });
      if (!picked) return;
      const norm = picked.replace(/[\\/]+$/, '').toLowerCase();
      const effectivePrimary = (watchConfig.primaryDir || defaultDownloadDir || '')
        .replace(/[\\/]+$/, '')
        .toLowerCase();
      if (effectivePrimary && norm === effectivePrimary) {
        setWatchHint('该文件夹已经是主检测目录');
        return;
      }
      if (
        watchConfig.fallbackDirs.some(
          (d) => d.replace(/[\\/]+$/, '').toLowerCase() === norm
        )
      ) {
        setWatchHint('该文件夹已在备选列表中');
        return;
      }
      await persistWatchConfig({
        ...watchConfig,
        enabled: true,
        fallbackDirs: [...watchConfig.fallbackDirs, picked],
      });
      setWatchHint(`已添加备选目录：${getShortDirLabel(picked)}`);
    } catch (err) {
      setWatchError(`添加备选目录失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRemoveFallbackDir = (target: string) => {
    void persistWatchConfig({
      ...watchConfig,
      fallbackDirs: watchConfig.fallbackDirs.filter((d) => d !== target),
    });
  };

  const handleLoadDetectedMatch = (match: MatchedPatchDownload) => {
    dismissedKeysRef.current.add(match.key);
    setDetectedMatches((prev) => prev.filter((m) => m.key !== match.key));
    setPasteText(match.content);
    setLoadedFileName(match.fileName);
    setAiGeneratedNotice(false);
    setAiSearchCount(0);
    setAiSearchWarning('');
    setErrorMsg('');
    try {
      parseAiPatchJson(match.content);
      setViewMode('preview');
      setPreviewModalOpen(true);
    } catch {
      setViewMode('raw');
      setPreviewModalOpen(false);
    }
  };

  const handleDismissDetectedMatch = (match: MatchedPatchDownload) => {
    dismissedKeysRef.current.add(match.key);
    setDetectedMatches((prev) => prev.filter((m) => m.key !== match.key));
  };

  const buildTaggedTemplatePayload = () => {
    const token = patchTokenRef.current || generatePatchToken();
    patchTokenRef.current = token;
    const payload = attachPatchToken(templateData, token);
    try {
      exportedJsonSetRef.current.add(JSON.stringify(payload, null, 2).trim());
      exportedJsonSetRef.current.add(JSON.stringify(payload));
    } catch {
      // ignore stringify errors
    }
    return payload;
  };

  const handleSaveWebAiUrl = async (rawOverride?: string) => {
    const raw = rawOverride !== undefined ? rawOverride : webAiUrlDraft;
    const trimmed = raw.trim();
    if (trimmed && !normalizeWebAiUrl(trimmed)) {
      setWatchError('网页 AI 对话网址需以 https:// 或 http:// 开头');
      return;
    }
    const cleanUrl = trimmed ? normalizeWebAiUrl(trimmed) : '';
    const hadUrl = Boolean(watchConfig.webAiUrl);
    setWebAiUrlDraft(cleanUrl);
    await persistWatchConfig({
      ...watchConfig,
      webAiUrl: cleanUrl,
      autoOpenWebAiOnDownload: cleanUrl
        ? hadUrl
          ? Boolean(watchConfig.autoOpenWebAiOnDownload)
          : true
        : false,
    });
    setWatchHint(cleanUrl ? '已保存网页 AI 对话网址' : '已清除网页 AI 对话网址');
  };

  const handleToggleAutoOpenWebAi = (checked: boolean) => {
    void persistWatchConfig({
      ...watchConfig,
      autoOpenWebAiOnDownload: checked,
    });
  };

  const handleSendToWebAi = async (payloadOverride?: unknown, urlOverride?: string) => {
    const targetUrl = normalizeWebAiUrl(urlOverride || watchConfig.webAiUrl || webAiUrlDraft);
    if (!targetUrl) {
      setWatchPanelOpen(true);
      setWatchError('请先在下方填写网页 AI 对话网址，并安装一次油猴桥接脚本');
      return;
    }
    const payload = payloadOverride || buildTaggedTemplatePayload();
    setSendingWebAi(true);
    setWatchError('');
    try {
      const res = await queueAndOpenWebAiTemplate({
        webAiUrl: targetUrl,
        fileName,
        targetTitle,
        payload,
      });
      if (!res.ok) {
        setWatchError(res.error || '发送到网页 AI 失败');
      } else {
        setWatchHint('已打开网页 AI，油猴脚本将自动挂载模板（请确认后再点发送）');
      }
    } finally {
      setSendingWebAi(false);
    }
  };

  const handleExportUserscript = () => {
    downloadUserscriptFile(webAiUrlDraft || watchConfig.webAiUrl || '');
    setWatchHint('已导出油猴脚本 anime_tracker_ai_bridge.user.js，请在浏览器 Tampermonkey 中安装');
  };

  const handleDownload = async () => {
    if (savingTemplate) return;
    const payload = buildTaggedTemplatePayload();
    let fileCopied = false;
    let savedDirect = false;
    let savedName = fileName;
    let savedPath = '';
    setSavingTemplate(true);
    try {
      if (isTauriEnv) {
        try {
          const res = await saveAndCopyAiPatchFile({
            fileName,
            payload,
            preferredDir: watchConfig.primaryDir || defaultDownloadDir || undefined,
          });
          if (res) {
            savedDirect = true;
            fileCopied = res.copied;
            savedName = res.fileName || fileName;
            savedPath = res.path || '';
          } else {
            downloadAiPatchJson(fileName, payload);
          }
        } catch {
          downloadAiPatchJson(fileName, payload);
        }
      } else {
        downloadAiPatchJson(fileName, payload);
      }
      setDownloaded(true);
      setDownloadedOnce(true);
      setDownloadedFileCopied(fileCopied);
      setDownloadedSavedDirect(savedDirect);
      setDownloadedSavedName(savedName);
      setDownloadedSavedPath(savedPath);
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
      downloadTimerRef.current = window.setTimeout(() => {
        setDownloaded(false);
        downloadTimerRef.current = null;
      }, 2400);
      if (isTauriEnv && watchConfig.autoOpenWebAiOnDownload && watchConfig.webAiUrl) {
        void handleSendToWebAi(payload, watchConfig.webAiUrl);
      }
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCopy = async () => {
    const payload = buildTaggedTemplatePayload();
    const json = JSON.stringify(payload, null, 2);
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
      onApplyPatch(parsed, {
        overwrite,
        selectedRelatedIndices: Array.from(selectedRelatedIndices),
        relatedSubSeriesOverrides,
      });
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
                disabled={savingTemplate}
                onClick={() => void handleDownload()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors disabled:opacity-60 ${
                  downloaded
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                {savingTemplate ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    正在保存模板...
                  </>
                ) : downloaded ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {downloadedFileCopied ? '已保存并复制' : '已保存模板'}
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    {isTauriEnv && watchConfig.autoOpenWebAiOnDownload && watchConfig.webAiUrl
                      ? '下载并发送网页 AI'
                      : '下载 JSON 模板'}
                  </>
                )}
              </button>
              {isTauriEnv && watchConfig.webAiUrl && (
                <button
                  type="button"
                  disabled={sendingWebAi}
                  onClick={() => void handleSendToWebAi()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 font-medium transition-colors"
                  title="通过本机桥接把模板交给浏览器油猴脚本并自动挂载到网页 AI 对话"
                >
                  {sendingWebAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  发送到网页 AI
                </button>
              )}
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
              <div
                className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50/80 border border-emerald-200/70 rounded-lg px-2.5 py-1.5"
                title={downloadedSavedPath || undefined}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {downloadedFileCopied
                    ? '已保存并复制文件：'
                    : downloadedSavedDirect
                      ? '已保存到目录：'
                      : '已触发下载：'}
                  <span className="font-mono-num">{downloadedSavedName || fileName}</span>
                  {downloadedFileCopied
                    ? '（可直接 Ctrl+V 粘贴上传文件）'
                    : downloadedSavedDirect
                      ? '（自动复制剪贴板失败，可到下载目录取用）'
                      : isTauriEnv && watchConfig.enabled
                        ? '（切回窗口时将自动检测新补全文件）'
                        : '（请到系统下载目录查看）'}
                </span>
              </div>
            )}

            {/* Watch folders compact bar */}
            <div className="pt-2 border-t border-zinc-200/80 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-600 min-w-0">
                  <FolderOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="font-medium text-zinc-700 shrink-0">自动检测下载目录</span>
                  {isTauriEnv ? (
                    watchConfig.enabled ? (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-medium truncate max-w-[220px]">
                        已开启 ·{' '}
                        {effectiveWatchDirs.length > 0
                          ? `${getShortDirLabel(effectiveWatchDirs[0])}${
                              effectiveWatchDirs.length > 1
                                ? ` +${effectiveWatchDirs.length - 1} 备选`
                                : ''
                            }`
                          : '待选目录'}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 text-zinc-600 text-[10px]">
                        已关闭
                      </span>
                    )
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px]">
                      仅桌面版 EXE 自动生效
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isTauriEnv && (
                    <button
                      type="button"
                      disabled={watchScanning}
                      onClick={() => void runWatchScanRef.current('manual')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 text-[11px] font-medium transition-colors"
                      title="立即扫描主目录与备选目录中最近 30 分钟的匹配 JSON 文件"
                    >
                      <RefreshCw className={`w-3 h-3 ${watchScanning ? 'animate-spin' : ''}`} />
                      立即检测
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWatchPanelOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-zinc-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-medium transition-colors"
                  >
                    目录与网页
                    {watchPanelOpen ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>

              {watchPanelOpen && (
                <div className="rounded-lg border border-zinc-200 bg-white p-3 space-y-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 select-none">
                      <input
                        type="checkbox"
                        checked={watchConfig.enabled}
                        onChange={(e) => handleToggleWatchEnabled(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>切回窗口时自动检测新 JSON（零后台轮询）</span>
                    </label>
                    <span className="text-[10px] text-zinc-400">
                      最多 1 个主目录 + 8 个备选
                    </span>
                  </div>

                  {/* Primary directory */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-medium text-zinc-500">主检测目录</div>
                    <div className="flex items-center gap-1.5">
                      <div
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-zinc-50 border border-zinc-200 font-mono-num text-[11px] text-zinc-700 truncate"
                        title={watchConfig.primaryDir || defaultDownloadDir || '系统默认 Downloads'}
                      >
                        {watchConfig.primaryDir ||
                          (defaultDownloadDir
                            ? `${defaultDownloadDir}（系统默认）`
                            : '系统默认 Downloads 目录')}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handlePickPrimaryDir()}
                        className="px-2.5 py-1.5 rounded-md bg-zinc-900 text-white hover:bg-zinc-800 font-medium shrink-0 transition-colors"
                      >
                        选择目录
                      </button>
                      {watchConfig.primaryDir && (
                        <button
                          type="button"
                          onClick={handleResetPrimaryDir}
                          className="px-2 py-1.5 rounded-md bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 shrink-0 transition-colors"
                          title="恢复为系统默认 Downloads 目录"
                        >
                          恢复默认
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fallback directories */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium text-zinc-500">
                        备选下载文件夹（{watchConfig.fallbackDirs.length}/8）
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleAddFallbackDir()}
                        disabled={watchConfig.fallbackDirs.length >= 8}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100 disabled:opacity-40 font-medium transition-colors"
                      >
                        <FolderPlus className="w-3 h-3" />
                        添加备选文件夹
                      </button>
                    </div>
                    {watchConfig.fallbackDirs.length > 0 ? (
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                        {watchConfig.fallbackDirs.map((dir) => (
                          <div
                            key={dir}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200/80"
                          >
                            <FolderOpen className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span
                              className="flex-1 min-w-0 font-mono-num text-[11px] text-zinc-700 truncate"
                              title={dir}
                            >
                              {dir}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFallbackDir(dir)}
                              className="p-0.5 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                              title="移除此备选目录"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-zinc-400">
                        暂无备选目录；如果偶尔把 AI 文件存到桌面或其他盘，可在这里一并添加。
                      </p>
                    )}
                  </div>

                  {/* Web AI chat URL + Tampermonkey bridge */}
                  <div className="pt-2 border-t border-zinc-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-600">
                        <Globe className="w-3 h-3 text-emerald-600" />
                        网页 AI 对话桥接（配合油猴脚本）
                      </span>
                      <button
                        type="button"
                        onClick={handleExportUserscript}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100 font-medium transition-colors"
                        title="导出油猴脚本文件，在浏览器 Tampermonkey 中安装一次即可自动挂载附件并一键回传 JSON"
                      >
                        <Download className="w-3 h-3" />
                        导出油猴脚本
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={webAiUrlDraft}
                        onChange={(e) => setWebAiUrlDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveWebAiUrl();
                          }
                        }}
                        placeholder="粘贴网页 AI 对话网址，如 https://gemini.google.com/app"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-zinc-50 border border-zinc-200 font-mono-num text-[11px] text-zinc-700 focus:outline-none focus:border-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveWebAiUrl()}
                        className="px-2.5 py-1.5 rounded-md bg-zinc-900 text-white hover:bg-zinc-800 font-medium shrink-0 transition-colors"
                      >
                        保存网址
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-zinc-400">快捷填入：</span>
                      {WEB_AI_QUICK_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => void handleSaveWebAiUrl(preset.url)}
                          className="px-1.5 py-0.5 rounded bg-zinc-100 hover:bg-indigo-50 text-zinc-600 hover:text-indigo-700 border border-zinc-200/80 text-[10px] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-zinc-700 select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(watchConfig.autoOpenWebAiOnDownload)}
                        disabled={!watchConfig.webAiUrl}
                        onChange={(e) => handleToggleAutoOpenWebAi(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                      />
                      <span>点击「下载 JSON 模板」时同时打开该网页并自动挂载模板</span>
                    </label>
                    <p className="text-[10px] text-zinc-400 leading-relaxed">
                      首次使用请先导出油猴脚本并拖入浏览器 Tampermonkey 安装；打开对话后脚本会自动尝试挂载 .json 附件，优先让 AI 直接返回可下载的 .json 文件（下载后切回软件自动识别）；若 AI 只输出代码块，也可点「回传到追番看板」直接进入预览。
                    </p>
                  </div>

                  {!isTauriEnv && (
                    <div className="px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-800 text-[10px]">
                      当前处于网页环境，浏览器限制无法读取本地文件夹或启动本地桥接；重新打包桌面版 EXE 后即可完整使用。
                    </div>
                  )}
                </div>
              )}

              {watchHint && (
                <div className="text-[11px] text-indigo-700 bg-indigo-50/70 border border-indigo-200/70 rounded-md px-2.5 py-1">
                  {watchHint}
                </div>
              )}
              {watchError && (
                <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200/80 rounded-md px-2.5 py-1">
                  {watchError}
                </div>
              )}
            </div>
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

            {detectedMatches.length > 0 && (() => {
              const best = detectedMatches[0];
              return (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-emerald-900">
                        {best.dirLabel === '网页 AI 油猴' ? '收到网页 AI 补全结果' : '检测到新补全文件'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700 text-[10px] font-medium">
                        {best.matchLevel === 'token' ? '回执码精确匹配' : '标题/ID 匹配'}
                      </span>
                      <span className="text-[10px] text-emerald-700/90 font-mono-num">
                        来自 {best.dirLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-800 truncate">
                      <span className="font-mono-num font-medium" title={best.path}>
                        {best.fileName}
                      </span>
                      <span className="mx-1.5 text-emerald-400">·</span>
                      <span>
                        {best.totalChanges > 0
                          ? `可新增/更新 ${best.totalChanges} 项`
                          : `另有 ${best.skippedCount} 项需开启覆盖`}
                      </span>
                      {detectedMatches.length > 1 && (
                        <span className="ml-1.5 text-[10px] text-emerald-700/80">
                          （共 {detectedMatches.length} 个匹配文件）
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadDetectedMatch(best)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-medium transition-colors"
                    >
                      <Eye className="w-3 h-3" />
                      载入并预览
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismissDetectedMatch(best)}
                      className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-[11px] font-medium transition-colors"
                    >
                      忽略
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="relative rounded-xl">
              {viewMode === 'preview' && parsedPreview.preview ? (
                <AiPatchPreviewView
                  preview={parsedPreview.preview}
                  overwrite={overwrite}
                  selectedRelatedIndices={selectedRelatedIndices}
                  onToggleRelated={handleToggleRelated}
                  relatedSubSeriesOverrides={relatedSubSeriesOverrides}
                />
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
          selectedRelatedIndices={selectedRelatedIndices}
          onToggleRelated={handleToggleRelated}
          onToggleAllRelated={handleToggleAllRelated}
          relatedSubSeriesOverrides={relatedSubSeriesOverrides}
          onChangeRelatedSubSeries={handleChangeRelatedSubSeries}
        />
      )}
    </div>
  );
};
