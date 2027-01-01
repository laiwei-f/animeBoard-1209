import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import type { LinkItem } from '../types';
import {
  type AnimePlaybackSite,
  type AnimeSiteSearchResult,
  buildAnimeSiteOpenSearchUrl,
  getAnimeSiteDomainLabel,
  getCandidateMatchBadge,
  hasPlaybackUrl,
  loadSavedAnimePlaybackSites,
  normalizeAnimeSiteHttpUrl,
  saveAnimePlaybackSites,
  searchAnimePlaybackSite,
} from '../utils/animeSites';
import { getTauriInvoke, safeHref } from '../utils/links';

interface AnimeLinkFinderModalProps {
  open: boolean;
  onClose: () => void;
  defaultKeyword: string;
  existingLinks: LinkItem[];
  onAddLink: (item: LinkItem) => void;
  onToast?: (msg: string) => void;
  footerHint?: string;
}

export const AnimeLinkFinderModal: React.FC<AnimeLinkFinderModalProps> = ({
  open,
  onClose,
  defaultKeyword,
  existingLinks,
  onAddLink,
  onToast,
  footerHint = '填入后请回到番剧编辑弹窗底部点击保存。',
}) => {
  const [sites, setSites] = useState<AnimePlaybackSite[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState<string>('__all__');
  const [showManageSites, setShowManageSites] = useState(false);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteUrl, setNewSiteUrl] = useState('');
  const [newSiteSearchUrl, setNewSiteSearchUrl] = useState('');
  const [siteError, setSiteError] = useState('');
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultsBySite, setResultsBySite] = useState<
    Array<{ site: AnimePlaybackSite; result: AnimeSiteSearchResult }>
  >([]);
  const isTauriEnv = Boolean(getTauriInvoke());

  useEffect(() => {
    if (!open) return;
    const loaded = loadSavedAnimePlaybackSites();
    setSites(loaded);
    setKeyword((defaultKeyword || '').trim());
    setSelectedSiteId('__all__');
    setShowManageSites(loaded.length === 0);
    setSiteError('');
    setResultsBySite([]);
    setHasSearched(false);
    setSearching(false);
  }, [open, defaultKeyword]);

  if (!open) return null;

  const persistSites = (next: AnimePlaybackSite[]) => {
    setSites(next);
    saveAnimePlaybackSites(next);
  };

  const handleAddSite = () => {
    setSiteError('');
    const rawUrl = newSiteUrl.trim();
    const rawSearch = newSiteSearchUrl.trim();
    if (!rawUrl && !rawSearch) {
      setSiteError('请填写网站地址（例如 https://example.com）');
      return;
    }
    const cleanUrl = rawUrl
      ? normalizeAnimeSiteHttpUrl(rawUrl)
      : normalizeAnimeSiteHttpUrl(rawSearch).replace(/\{q\}|%7bq%7d/gi, '');
    const cleanSearch = rawSearch ? normalizeAnimeSiteHttpUrl(rawSearch) : '';
    try {
      new URL(cleanUrl.replace(/\{q\}|%7bq%7d/gi, 'test'));
    } catch {
      setSiteError('网站地址格式不正确，请包含有效域名');
      return;
    }
    if (cleanSearch) {
      try {
        new URL(cleanSearch.replace(/\{q\}|%7bq%7d/gi, 'test'));
      } catch {
        setSiteError('搜索模板格式不正确，请检查网址');
        return;
      }
    }
    const label = newSiteName.trim() || getAnimeSiteDomainLabel(cleanUrl);
    const nextSite: AnimePlaybackSite = {
      id: `anime-site-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: label,
      url: cleanUrl,
      ...(cleanSearch ? { searchUrl: cleanSearch } : {}),
    };
    const next = [...sites, nextSite];
    persistSites(next);
    setNewSiteName('');
    setNewSiteUrl('');
    setNewSiteSearchUrl('');
    setSiteError('');
    onToast?.(`已添加播放站：${label}`);
  };

  const handleRemoveSite = (id: string) => {
    const next = sites.filter((s) => s.id !== id);
    persistSites(next);
    if (selectedSiteId === id) setSelectedSiteId('__all__');
    setResultsBySite((prev) => prev.filter((item) => item.site.id !== id));
  };

  const handleRunSearch = async () => {
    const kw = keyword.trim();
    if (!kw) {
      setSiteError('请输入要查找的番剧名称');
      return;
    }
    const targets =
      selectedSiteId === '__all__'
        ? sites
        : sites.filter((s) => s.id === selectedSiteId);
    if (targets.length === 0) {
      setShowManageSites(true);
      setSiteError('请先添加至少一个播放网站');
      return;
    }
    setSiteError('');
    setSearching(true);
    setHasSearched(true);
    try {
      const settled = await Promise.all(
        targets.map(async (site) => ({
          site,
          result: await searchAnimePlaybackSite(site, kw),
        }))
      );
      setResultsBySite(settled);
    } finally {
      setSearching(false);
    }
  };

  const handleOpenUrl = (url: string) => {
    const href = safeHref(url);
    if (!href) return;
    const invoke = getTauriInvoke();
    if (invoke) {
      invoke('cmd_open_external_url', { url: href }).catch(() => {});
    } else {
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handlePickCandidate = (site: AnimePlaybackSite, title: string, url: string) => {
    if (hasPlaybackUrl(existingLinks, url)) {
      onToast?.('该播放地址已在链接列表中');
      return;
    }
    onAddLink({ label: site.name || getAnimeSiteDomainLabel(url), url });
    onToast?.(`已填入「${title}」的主播放页链接`);
  };

  return (
    <div
      className="fixed inset-0 z-[72] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-zinc-200 rounded-2xl w-full max-w-3xl max-h-[86vh] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h4 className="font-semibold text-sm text-zinc-900">站内查找补全主播放页</h4>
              <p className="text-[11px] text-zinc-500 truncate">
                在你指定的网站内搜索番剧，核对后一键填入主播放页 / 详情页链接
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowManageSites((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                showManageSites
                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              管理网站 ({sites.length})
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
        <div className="p-5 space-y-4 overflow-y-auto text-xs flex-1 min-h-0">
          {!isTauriEnv && (
            <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed">
              当前是网页预览环境，浏览器跨域限制无法在后台直接抓取第三方网站；你仍可保存常用网站并一键打开站内搜索页，重新打包桌面版 EXE 后即可直接自动抓回链接。
            </div>
          )}

          {/* Manage configured sites */}
          {showManageSites && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/75 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-zinc-800">我的播放网站列表</span>
                <span className="text-[10px] text-zinc-500">
                  搜索模板可选，若自动识别搜索框失败可填含 {'{q}'} 的搜索网址
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="网站名（可选）"
                  className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-sky-400"
                />
                <input
                  type="text"
                  value={newSiteUrl}
                  onChange={(e) => setNewSiteUrl(e.target.value)}
                  placeholder="首页网址，如 https://example.com"
                  className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
                />
                <input
                  type="text"
                  value={newSiteSearchUrl}
                  onChange={(e) => setNewSiteSearchUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSite();
                    }
                  }}
                  placeholder="搜索模板（可选），如 …/search?wd={q}"
                  className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={handleAddSite}
                  className="sm:col-span-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 font-medium"
                  title="添加网站"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {sites.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {sites.map((site) => (
                    <div
                      key={site.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200/80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 shrink-0">{site.name}</span>
                          <span className="text-[10px] font-mono-num text-zinc-500 truncate">
                            {site.url}
                          </span>
                        </div>
                        {site.searchUrl && (
                          <div className="text-[10px] font-mono-num text-sky-700 truncate">
                            模板：{site.searchUrl}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenUrl(buildAnimeSiteOpenSearchUrl(site, keyword || defaultKeyword))
                          }
                          className="p-1 text-zinc-400 hover:text-sky-600 rounded"
                          title="在浏览器打开该站"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSite(site.id)}
                          className="p-1 text-zinc-400 hover:text-rose-600 rounded"
                          title="移除此网站"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Search bar & site filter */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleRunSearch();
                    }
                  }}
                  placeholder="输入番剧名进行站内查找…"
                  className="w-full pl-8 pr-3 py-2 bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="button"
                disabled={searching || sites.length === 0}
                onClick={() => void handleRunSearch()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 font-medium shrink-0 transition-colors"
              >
                {searching ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    查找中…
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />
                    开始查找
                  </>
                )}
              </button>
            </div>

            {sites.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedSiteId('__all__')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                    selectedSiteId === '__all__'
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                  }`}
                >
                  全部网站 ({sites.length})
                </button>
                {sites.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => setSelectedSiteId(site.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                      selectedSiteId === site.id
                        ? 'bg-sky-50 border-sky-300 text-sky-800'
                        : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    {site.name}
                  </button>
                ))}
              </div>
            )}

            {siteError && (
              <div className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                {siteError}
              </div>
            )}
          </div>

          {/* Search results */}
          {!hasSearched ? (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 py-10 text-center text-zinc-400 text-[11px]">
              {sites.length === 0
                ? '先在上方添加至少一个常用播放网站，再点击「开始查找」。'
                : '确认番剧名称后点击「开始查找」，匹配到的主播放页会列在这里供你选择。'}
            </div>
          ) : searching ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 py-10 text-center text-zinc-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
              <span>正在检索站点页面，请稍候…</span>
            </div>
          ) : (
            <div className="space-y-4">
              {resultsBySite.map(({ site, result }) => (
                <section
                  key={site.id}
                  className="rounded-xl border border-zinc-200 bg-white overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-zinc-50 border-b border-zinc-200/80 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-zinc-900 truncate">{site.name}</span>
                      <span className="text-[10px] text-zinc-500 font-mono-num">
                        {result.ok ? `找到 ${result.candidates.length} 条` : '抓取受阻'}
                      </span>
                      {result.ok && !result.usedRemoteSearch && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700">
                          未识别搜索框，仅扫描当前页
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenUrl(
                          result.searchUrl || buildAnimeSiteOpenSearchUrl(site, keyword)
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-sky-700 hover:text-sky-900 font-medium shrink-0"
                    >
                      打开该站搜索页
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  {!result.ok ? (
                    <div className="px-3.5 py-3 text-[11px] text-amber-800 bg-amber-50/60">
                      {result.error || '未能读取该网站结果，请尝试填写含 {q} 的搜索模板或直接打开浏览器查看。'}
                    </div>
                  ) : result.candidates.length === 0 ? (
                    <div className="px-3.5 py-4 text-[11px] text-zinc-500">
                      未提取到匹配的番剧主播放页链接。
                      {!result.supportsSearch
                        ? '该站可能使用 JS 动态搜索，建议在「管理网站」里补充含 {q} 的搜索地址模板，或点右上角在浏览器打开。'
                        : '可尝试缩短关键词（如去掉副标题 / 季度名）重试。'}
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-100">
                      {result.candidates.map((cand) => {
                        const added = hasPlaybackUrl(existingLinks, cand.url);
                        const badge = getCandidateMatchBadge(cand.score);
                        return (
                          <div
                            key={cand.url}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-sky-50/30 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {cand.coverUrl && (
                                <img
                                  src={cand.coverUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  }}
                                  className="w-9 h-12 rounded object-cover border border-zinc-200 bg-zinc-100 shrink-0"
                                />
                              )}
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-zinc-900 truncate">
                                    {cand.title}
                                  </span>
                                  {badge && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium leading-none shrink-0 ${badge.className}`}
                                    >
                                      {badge.label}
                                    </span>
                                  )}
                                </div>
                                <div
                                  className="text-[10px] font-mono-num text-zinc-500 truncate"
                                  title={cand.url}
                                >
                                  {cand.url}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenUrl(cand.url)}
                                className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-sky-700 hover:border-sky-200"
                                title="在浏览器打开预览"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={added}
                                onClick={() => handlePickCandidate(site, cand.title, cand.url)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                                  added
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                    : 'bg-sky-600 text-white hover:bg-sky-700'
                                }`}
                              >
                                {added ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    已填入
                                  </>
                                ) : (
                                  '填入链接'
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-zinc-500">
            {footerHint}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 text-xs font-medium"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
