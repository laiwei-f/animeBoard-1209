import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AI_PROVIDER_LIST,
  type AiApiConfig,
  type AiApiProfile,
  type AiConfigStore,
  type AiModelOption,
  type AiProvider,
  callAiRaw,
  DEFAULT_GEMINI_BASE_URL,
  DEFAULT_GEMINI_MODEL,
  fetchAiModels,
  generateAiProfileId,
  getActiveAiProfile,
  getAiProviderMeta,
  getDefaultAiConfig,
  hasUsableAiConfig,
  isKnownDefaultBaseUrl,
  isKnownDefaultModel,
  loadAiConfigStore,
  saveAiConfigStore,
  searchKeenable,
} from '../utils/aiConfig';

interface AiSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (cfg: AiApiConfig, store: AiConfigStore) => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({ open, onClose, onSaved }) => {
  const [profiles, setProfiles] = useState<AiApiProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState('default');
  const [profileName, setProfileName] = useState('默认方案');
  const [renaming, setRenaming] = useState(false);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  const [provider, setProvider] = useState<AiProvider>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(DEFAULT_GEMINI_BASE_URL);
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [enableSearch, setEnableSearch] = useState(true);
  const [keenableSearch, setKeenableSearch] = useState(false);
  const [keenableApiKey, setKeenableApiKey] = useState('');
  const [showKeenableKey, setShowKeenableKey] = useState(false);
  const [testingSearch, setTestingSearch] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [fetchingModels, setFetchingModels] = useState(false);
  const [models, setModels] = useState<AiModelOption[]>([]);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [modelFetchError, setModelFetchError] = useState<string | null>(null);

  const applyProfileToForm = (p: AiApiProfile) => {
    setActiveProfileId(p.id);
    setProfileName(p.name);
    setProvider(p.provider);
    setApiKey(p.apiKey);
    setBaseUrl(p.baseUrl);
    setModel(p.model);
    setEnableSearch(p.enableSearch);
    setKeenableSearch(p.keenableSearch);
    setKeenableApiKey(p.keenableApiKey);
    setShowKey(false);
    setShowKeenableKey(false);
    setTestResult(null);
    setModels([]);
    setModelPickerOpen(false);
    setModelFilter('');
    setModelFetchError(null);
    setRenaming(false);
  };

  useEffect(() => {
    if (!open) return;
    void loadAiConfigStore().then((store) => {
      setProfiles(store.profiles);
      applyProfileToForm(getActiveAiProfile(store));
    });
  }, [open]);

  useEffect(() => {
    if (renaming) {
      window.requestAnimationFrame(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      });
    }
  }, [renaming]);

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || (m.label && m.label.toLowerCase().includes(q))
    );
  }, [models, modelFilter]);

  if (!open) return null;

  const currentMeta = getAiProviderMeta(provider);

  const buildCurrentConfig = (): AiApiConfig => ({
    provider,
    apiKey: apiKey.trim(),
    baseUrl: baseUrl.trim().replace(/\/+$/, ''),
    model: model.trim(),
    enableSearch,
    keenableSearch,
    keenableApiKey: keenableApiKey.trim(),
  });

  const snapshotCurrentProfiles = (): AiApiProfile[] => {
    const cfg = buildCurrentConfig();
    const cleanName = profileName.trim() || `${getAiProviderMeta(cfg.provider).shortLabel} 方案`;
    const updated: AiApiProfile = { id: activeProfileId, name: cleanName, ...cfg };
    if (profiles.length === 0) return [updated];
    return profiles.map((p) => (p.id === activeProfileId ? updated : p));
  };

  const handleSelectProfile = (nextId: string) => {
    if (nextId === activeProfileId) return;
    const synced = snapshotCurrentProfiles();
    const target = synced.find((p) => p.id === nextId);
    if (!target) return;
    setProfiles(synced);
    applyProfileToForm(target);
  };

  const handleAddProfile = () => {
    const synced = snapshotCurrentProfiles();
    const newId = generateAiProfileId();
    const def = getDefaultAiConfig(provider);
    const nextIdx = synced.length + 1;
    const created: AiApiProfile = {
      ...def,
      id: newId,
      name: `方案 ${nextIdx}`,
      keenableApiKey: keenableApiKey.trim(),
    };
    setProfiles([...synced, created]);
    applyProfileToForm(created);
    setRenaming(true);
  };

  const handleDuplicateProfile = () => {
    const synced = snapshotCurrentProfiles();
    const current = synced.find((p) => p.id === activeProfileId);
    if (!current) return;
    const copy: AiApiProfile = {
      ...current,
      id: generateAiProfileId(),
      name: `${current.name} 副本`,
    };
    setProfiles([...synced, copy]);
    applyProfileToForm(copy);
    setRenaming(true);
  };

  const handleDeleteProfile = () => {
    if (profiles.length <= 1) return;
    const remaining = profiles.filter((p) => p.id !== activeProfileId);
    const fallback = remaining[0];
    setProfiles(remaining);
    if (fallback) applyProfileToForm(fallback);
  };

  const handleSwitchProvider = (next: AiProvider) => {
    if (next === provider) return;
    const nextMeta = getAiProviderMeta(next);
    setProvider(next);
    setTestResult(null);
    setModels([]);
    setModelPickerOpen(false);
    setModelFilter('');
    setModelFetchError(null);
    if (!baseUrl.trim() || isKnownDefaultBaseUrl(baseUrl)) {
      setBaseUrl(nextMeta.defaultBaseUrl);
    }
    if (!model.trim() || isKnownDefaultModel(model)) {
      setModel(nextMeta.defaultModel);
    }
    setEnableSearch(next === 'gemini');
  };

  const handleTest = async () => {
    const cfg = buildCurrentConfig();
    if (!hasUsableAiConfig(cfg)) {
      setTestResult({ ok: false, msg: '请先填写 API Key、接口地址和模型名' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const start = Date.now();
    try {
      await callAiRaw({ ...cfg, enableSearch: false }, '请仅回复 OK 两个字母', 25);
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      setTestResult({ ok: true, msg: `连接成功（耗时 ${sec} 秒）` });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '连接失败，请检查配置或网络代理',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setModelFetchError(null);
    try {
      const list = await fetchAiModels(buildCurrentConfig());
      setModels(list);
      setModelFilter('');
      setModelPickerOpen(true);
    } catch (err) {
      setModelFetchError(err instanceof Error ? err.message : '获取模型列表失败');
      setModelPickerOpen(false);
    } finally {
      setFetchingModels(false);
    }
  };

  const handleTestKeenable = async () => {
    setTestingSearch(true);
    setTestResult(null);
    const start = Date.now();
    try {
      const results = await searchKeenable('魔法禁书目录 轻小说', keenableApiKey.trim(), 15);
      const sec = ((Date.now() - start) / 1000).toFixed(1);
      setTestResult({
        ok: true,
        msg: `Keenable 搜索成功（返回 ${results.length} 条，耗时 ${sec} 秒）`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Keenable 搜索失败，请检查网络或代理设置',
      });
    } finally {
      setTestingSearch(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextProfiles = snapshotCurrentProfiles();
      const latestStore = await loadAiConfigStore();
      const savedStore = await saveAiConfigStore({
        activeProfileId,
        profiles: nextProfiles,
        ...(latestStore.patchWatch ? { patchWatch: latestStore.patchWatch } : {}),
      });
      onSaved?.(getActiveAiProfile(savedStore), savedStore);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-zinc-200 rounded-2xl w-full max-w-md max-h-[90vh] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </span>
            <h4 className="font-semibold text-sm text-zinc-900">AI 接口设置</h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sleek single-row profile bar */}
        <div className="px-4 py-2 border-b border-zinc-100 bg-zinc-50/60 flex items-center justify-between gap-2">
          {renaming ? (
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <input
                ref={renameInputRef}
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    setRenaming(false);
                  }
                }}
                onBlur={() => setRenaming(false)}
                placeholder="输入方案名称..."
                className="flex-1 min-w-0 px-2.5 py-1 rounded-md border border-indigo-400 bg-white text-xs text-zinc-900 focus:outline-none"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setRenaming(false)}
                className="p-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 shrink-0"
                title="完成重命名"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
                {profiles.map((p) => {
                  const isActive = p.id === activeProfileId;
                  const liveProvider = isActive ? provider : p.provider;
                  const liveName = isActive ? profileName.trim() || p.name : p.name;
                  const dotColor =
                    liveProvider === 'gemini'
                      ? 'bg-indigo-500'
                      : liveProvider === 'openai'
                        ? 'bg-emerald-500'
                        : liveProvider === 'openai-responses'
                          ? 'bg-sky-500'
                          : 'bg-amber-500';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProfile(p.id)}
                      onDoubleClick={() => {
                        if (isActive) setRenaming(true);
                      }}
                      title={`${liveName}（${getAiProviderMeta(liveProvider).label}）${isActive ? ' · 双击重命名' : ''}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-all ${
                        isActive
                          ? 'bg-white text-zinc-900 border border-zinc-200/90 shadow-2xs'
                          : 'text-zinc-500 border border-transparent hover:text-zinc-800 hover:bg-white/60'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                      <span className="max-w-[110px] truncate">{liveName}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleAddProfile}
                  className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 hover:bg-white shrink-0 transition-colors"
                  title="新建方案"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-0.5 shrink-0 pl-1 border-l border-zinc-200/70">
                <button
                  type="button"
                  onClick={() => setRenaming(true)}
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-white transition-colors"
                  title="重命名当前方案"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateProfile}
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-800 hover:bg-white transition-colors"
                  title="复制当前方案（方便同接口换模型）"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {profiles.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDeleteProfile}
                    className="p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="删除当前方案"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">

          {/* Provider Switch */}
          <div className="space-y-1.5">
            <span className="text-zinc-600 font-medium">接口协议</span>
            <div className="grid grid-cols-2 gap-2">
              {AI_PROVIDER_LIST.map((meta) => (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => handleSwitchProvider(meta.id)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    provider === meta.id
                      ? 'bg-indigo-50 border-indigo-400 text-indigo-800'
                      : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-zinc-600 font-medium">
              API Key{' '}
              {(provider === 'openai' || provider === 'openai-responses') && (
                <span className="text-zinc-400 font-normal">（本地服务可留空）</span>
              )}
            </span>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={currentMeta.keyPlaceholder}
                autoComplete="off"
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-zinc-200 bg-white font-mono-num focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
                title={showKey ? '隐藏' : '显示'}
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </label>

          <label className="block space-y-1">
            <span className="text-zinc-600 font-medium">接口地址（Base URL）</span>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={currentMeta.defaultBaseUrl}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white font-mono-num focus:outline-none focus:border-indigo-500"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-600 font-medium">模型名称</span>
              <div className="flex items-center gap-1.5">
                {models.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModelPickerOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-medium transition-colors"
                  >
                    <span>已拉取 {models.length} 个</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${modelPickerOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  disabled={fetchingModels}
                  onClick={() => void handleFetchModels()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 text-[11px] font-medium transition-colors"
                >
                  {fetchingModels ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  获取模型
                </button>
              </div>
            </div>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={currentMeta.defaultModel}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white font-mono-num focus:outline-none focus:border-indigo-500"
            />
            {modelFetchError && (
              <div className="text-[11px] text-rose-600 break-words px-0.5">{modelFetchError}</div>
            )}
            {modelPickerOpen && models.length > 0 && (
              <div className="border border-zinc-200 rounded-lg bg-zinc-50/70 overflow-hidden">
                {models.length > 6 && (
                  <div className="relative border-b border-zinc-200 bg-white">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={modelFilter}
                      onChange={(e) => setModelFilter(e.target.value)}
                      placeholder="搜索筛选模型名称..."
                      className="w-full pl-8 pr-3 py-1.5 text-[11px] bg-transparent focus:outline-none"
                    />
                  </div>
                )}
                <div className="max-h-40 overflow-y-auto divide-y divide-zinc-100">
                  {filteredModels.length === 0 ? (
                    <div className="px-3 py-3 text-center text-[11px] text-zinc-400">没有匹配的模型</div>
                  ) : (
                    filteredModels.map((opt) => {
                      const active = model.trim() === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setModel(opt.id);
                            setModelPickerOpen(false);
                          }}
                          className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-indigo-50 text-indigo-800'
                              : 'bg-white hover:bg-zinc-50 text-zinc-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono-num text-[11px] font-medium truncate">
                              {opt.id}
                            </div>
                            {opt.label && (
                              <div className="text-[10px] text-zinc-400 truncate">{opt.label}</div>
                            )}
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {provider === 'gemini' && (
            <label className="flex items-center gap-2 cursor-pointer select-none text-zinc-700">
              <input
                type="checkbox"
                checked={enableSearch}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setEnableSearch(checked);
                  if (checked) setKeenableSearch(false);
                }}
                className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>启用 Google 联网搜索（官方独立额度，易触发 429）</span>
            </label>
          )}

          <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5">
            <label className="flex items-center gap-2 cursor-pointer select-none text-zinc-700">
              <input
                type="checkbox"
                checked={keenableSearch}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setKeenableSearch(checked);
                  if (checked && provider === 'gemini') setEnableSearch(false);
                }}
                className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>启用 Keenable 联网搜索（先查网页再填表）</span>
            </label>
              {keenableSearch && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500">
                      Keenable API Key <span className="text-zinc-400">（留空则走免 Key 公共接口）</span>
                    </span>
                    <button
                      type="button"
                      disabled={testingSearch}
                      onClick={() => void handleTestKeenable()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 text-[10px] font-medium shrink-0"
                    >
                      {testingSearch ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                      测试搜索
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showKeenableKey ? 'text' : 'password'}
                      value={keenableApiKey}
                      onChange={(e) => setKeenableApiKey(e.target.value)}
                      placeholder="可选：keen_..."
                      autoComplete="off"
                      className="w-full pl-2.5 pr-8 py-1.5 rounded-lg border border-zinc-200 bg-white font-mono-num text-[11px] focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeenableKey((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-700"
                      title={showKeenableKey ? '隐藏' : '显示'}
                    >
                      {showKeenableKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

          <div className="flex items-start gap-1.5 text-[11px] text-emerald-700 bg-emerald-50/75 border border-emerald-200/70 rounded-lg px-2.5 py-2 leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>密钥仅保存在你本机（data/ai_config.json 与浏览器本地），桌面端自动复用你的系统/网络代理设置。</span>
          </div>

          {testResult && (
            <div
              className={`px-3 py-2 rounded-lg border text-[11px] break-words ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {testResult.msg}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 text-xs font-medium"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            测试连接
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-medium"
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-1.5 rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-50 text-xs font-medium"
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
