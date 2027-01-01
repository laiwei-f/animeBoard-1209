import type { LinkItem } from '../types';
import { getTauriInvoke } from './links';

export interface AnimePlaybackSite {
  id: string;
  name: string;
  url: string;
  searchUrl?: string;
}

export interface AnimeSiteCandidate {
  title: string;
  url: string;
  coverUrl: string;
  score: number;
}

export interface AnimeSiteSearchResult {
  ok: boolean;
  siteUrl: string;
  siteName: string;
  searchUrl: string;
  usedRemoteSearch: boolean;
  supportsSearch: boolean;
  candidates: AnimeSiteCandidate[];
  error: string;
}

export const ANIME_PLAYBACK_SITES_STORAGE_KEY = 'anime_tracker_playback_sites_v1';

export function normalizeAnimeSiteHttpUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getAnimeSiteDomainLabel(rawUrl: string): string {
  const normalized = normalizeAnimeSiteHttpUrl(rawUrl).replace(/\{q\}|%7bq%7d/gi, 'test');
  try {
    const u = new URL(normalized);
    return u.hostname.replace(/^www\./i, '') || rawUrl;
  } catch {
    return rawUrl.trim() || '播放站';
  }
}

export function loadSavedAnimePlaybackSites(): AnimePlaybackSite[] {
  try {
    const raw = localStorage.getItem(ANIME_PLAYBACK_SITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx): AnimePlaybackSite | null => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const url = typeof obj.url === 'string' ? normalizeAnimeSiteHttpUrl(obj.url) : '';
        const searchUrl =
          typeof obj.searchUrl === 'string' && obj.searchUrl.trim()
            ? normalizeAnimeSiteHttpUrl(obj.searchUrl)
            : '';
        if (!url && !searchUrl) return null;
        const id =
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim()
            : `anime-site-${idx}-${Date.now()}`;
        const name =
          typeof obj.name === 'string' && obj.name.trim()
            ? obj.name.trim()
            : getAnimeSiteDomainLabel(url || searchUrl);
        return {
          id,
          name,
          url: url || getOriginFromUrl(searchUrl),
          ...(searchUrl ? { searchUrl } : {}),
        };
      })
      .filter((x): x is AnimePlaybackSite => x !== null);
  } catch {
    return [];
  }
}

export function saveAnimePlaybackSites(sites: AnimePlaybackSite[]): void {
  try {
    localStorage.setItem(ANIME_PLAYBACK_SITES_STORAGE_KEY, JSON.stringify(sites));
  } catch {
    // ignore storage errors
  }
}

function getOriginFromUrl(rawUrl: string): string {
  const safe = normalizeAnimeSiteHttpUrl(rawUrl).replace(/\{q\}|%7bq%7d/gi, '');
  try {
    const u = new URL(safe);
    return u.origin;
  } catch {
    return safe;
  }
}

export function buildAnimeSiteOpenSearchUrl(
  site: AnimePlaybackSite,
  keyword: string
): string {
  const q = encodeURIComponent(String(keyword || '').trim());
  const tpl = (site.searchUrl || '').trim();
  if (tpl && /\{q\}|%7bq%7d/i.test(tpl)) {
    return normalizeAnimeSiteHttpUrl(tpl).replace(/\{q\}|%7bq%7d/gi, q);
  }
  const siteUrl = (site.url || '').trim();
  if (siteUrl && /\{q\}|%7bq%7d/i.test(siteUrl)) {
    return normalizeAnimeSiteHttpUrl(siteUrl).replace(/\{q\}|%7bq%7d/gi, q);
  }
  return normalizeAnimeSiteHttpUrl(tpl || siteUrl);
}

export function normalizeComparePlaybackUrl(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/#.*$/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function hasPlaybackUrl(links: ReadonlyArray<LinkItem>, url: string): boolean {
  const key = normalizeComparePlaybackUrl(url);
  if (!key) return false;
  return links.some((l) => normalizeComparePlaybackUrl(l.url) === key);
}

export async function searchAnimePlaybackSite(
  site: AnimePlaybackSite,
  keyword: string
): Promise<AnimeSiteSearchResult> {
  const invoke = getTauriInvoke();
  if (!invoke) {
    return {
      ok: false,
      siteUrl: site.url,
      siteName: site.name,
      searchUrl: buildAnimeSiteOpenSearchUrl(site, keyword),
      usedRemoteSearch: false,
      supportsSearch: Boolean(site.searchUrl && /\{q\}|%7bq%7d/i.test(site.searchUrl)),
      candidates: [],
      error: '网页版受浏览器跨域限制无法直接抓站，请点右侧按钮打开网站搜索页，或在桌面版 EXE 中使用',
    };
  }
  try {
    const res = (await invoke('cmd_search_anime_site', {
      siteUrl: site.url,
      searchUrlTemplate: site.searchUrl || null,
      keyword: keyword.trim(),
    })) as AnimeSiteSearchResult;
    return res;
  } catch (err) {
    return {
      ok: false,
      siteUrl: site.url,
      siteName: site.name,
      searchUrl: buildAnimeSiteOpenSearchUrl(site, keyword),
      usedRemoteSearch: false,
      supportsSearch: false,
      candidates: [],
      error: err instanceof Error ? err.message : String(err || '检索失败'),
    };
  }
}

export function getCandidateMatchBadge(
  score: number
): { label: string; className: string } | null {
  if (score >= 100) {
    return {
      label: '精确匹配',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (score >= 60) {
    return {
      label: '高度匹配',
      className: 'bg-sky-50 text-sky-700 border-sky-200',
    };
  }
  return null;
}

export interface AnimeLinkPickPayload {
  url: string;
  title?: string;
  siteName?: string;
}

export function findMatchingSiteName(
  sites: ReadonlyArray<AnimePlaybackSite>,
  rawUrl: string
): string {
  try {
    const targetHost = new URL(normalizeAnimeSiteHttpUrl(rawUrl)).hostname
      .replace(/^www\./i, '')
      .toLowerCase();
    if (!targetHost) return '';
    const matched = sites.find((s) => {
      try {
        const sh = new URL(normalizeAnimeSiteHttpUrl(s.url)).hostname
          .replace(/^www\./i, '')
          .toLowerCase();
        return sh && (targetHost === sh || targetHost.endsWith(`.${sh}`));
      } catch {
        return false;
      }
    });
    return matched?.name?.trim() || '';
  } catch {
    return '';
  }
}

export async function openAnimeLinkPickerWindow(
  url: string,
  title: string,
  targetKeyword: string,
  onToast?: (msg: string) => void
): Promise<boolean> {
  const invoke = getTauriInvoke();
  const href = normalizeAnimeSiteHttpUrl(url);
  if (!invoke || !href) return false;
  try {
    await invoke('cmd_open_anime_link_picker_window', {
      url: href,
      title: title || '',
      targetKeyword: targetKeyword.trim(),
    });
    return true;
  } catch (err) {
    onToast?.(`打开内置抓链窗口失败：${String(err)}`);
    return false;
  }
}

export function subscribeAnimeLinkPicker(
  onPick: (payload: AnimeLinkPickPayload) => void
): () => void {
  const invoke = getTauriInvoke();
  if (!invoke) return () => {};

  let disposed = false;
  let draining = false;

  const drainPending = async () => {
    if (disposed || draining) return;
    draining = true;
    try {
      const pending = (await invoke(
        'cmd_take_pending_anime_link_picks'
      )) as AnimeLinkPickPayload[];
      if (!disposed && Array.isArray(pending) && pending.length > 0) {
        for (const item of pending) {
          if (item && item.url) {
            onPick(item);
          }
        }
      }
    } catch {
      // ignore invoke error outside desktop
    } finally {
      draining = false;
    }
  };

  void drainPending();

  const onFocus = () => {
    void drainPending();
  };
  window.addEventListener('focus', onFocus);

  let unlistenFn: (() => void) | null = null;
  const win = window as unknown as {
    __TAURI__?: {
      event?: {
        listen?: (
          event: string,
          cb: (ev: { payload?: unknown }) => void
        ) => Promise<() => void>;
      };
    };
  };
  const listenApi = win.__TAURI__?.event?.listen;
  if (listenApi) {
    void listenApi('anime-link-picker-picked', () => {
      void drainPending();
    })
      .then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          unlistenFn = unlisten;
        }
      })
      .catch(() => {});
  }

  return () => {
    disposed = true;
    window.removeEventListener('focus', onFocus);
    if (unlistenFn) {
      try {
        unlistenFn();
      } catch {
        // ignore
      }
    }
  };
}
