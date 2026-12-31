import type { SeriesSource } from '../types';
import type { AiPatchWatchConfig } from './aiConfig';
import { buildAiPatchPreview, parseAiPatchJson } from './aiPatch';
import { getTauriInvoke } from './links';

export interface RawDownloadCandidate {
  path: string;
  fileName: string;
  dir: string;
  modifiedMs: number;
  size: number;
  content: string;
}

export type PatchMatchLevel = 'token' | 'target';

export interface MatchedPatchDownload {
  key: string;
  path: string;
  fileName: string;
  dir: string;
  dirLabel: string;
  modifiedMs: number;
  content: string;
  matchLevel: PatchMatchLevel;
  totalChanges: number;
  skippedCount: number;
}

export const DEFAULT_AI_PATCH_WATCH_CONFIG: AiPatchWatchConfig = {
  enabled: true,
  primaryDir: '',
  fallbackDirs: [],
  webAiUrl: '',
  autoOpenWebAiOnDownload: false,
};

export function generatePatchToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    }
  } catch {
    // fallback below
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0').slice(0, 8);
}

export function attachPatchToken<T>(templateData: T, patchToken: string): T {
  if (!templateData || typeof templateData !== 'object' || Array.isArray(templateData)) {
    return templateData;
  }
  return {
    ...(templateData as Record<string, unknown>),
    _patchToken: patchToken,
  } as T;
}

export function normalizeTextForMatch(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s·•・:：\-—_~～!！?？,，.。()（）[\]【】「」『』"']+/g, '');
}

export function getShortDirLabel(dirPath: string): string {
  const cleaned = String(dirPath || '').replace(/[\\/]+$/, '');
  if (!cleaned) return '下载目录';
  const parts = cleaned.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || cleaned;
}

export function resolveEffectiveWatchDirs(
  cfg: AiPatchWatchConfig,
  defaultDownloadDir: string
): string[] {
  const rawList = [cfg.primaryDir || defaultDownloadDir, ...(cfg.fallbackDirs || [])];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const trimmed = String(item || '').trim();
    if (!trimmed) continue;
    const key = trimmed.replace(/[\\/]+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export async function fetchDefaultDownloadDir(): Promise<string> {
  const invoke = getTauriInvoke();
  if (!invoke) return '';
  try {
    const res = await invoke('cmd_get_default_download_dir');
    return typeof res === 'string' ? res.trim() : '';
  } catch {
    return '';
  }
}

export interface SaveAndCopyPatchFileResult {
  path: string;
  fileName: string;
  copied: boolean;
}

export async function saveAndCopyAiPatchFile(params: {
  fileName: string;
  payload: unknown;
  preferredDir?: string;
}): Promise<SaveAndCopyPatchFileResult | null> {
  const invoke = getTauriInvoke();
  if (!invoke) return null;
  let jsonText = '';
  try {
    jsonText = JSON.stringify(params.payload, null, 2);
  } catch {
    return null;
  }
  const res = (await invoke('cmd_save_and_copy_ai_patch_file', {
    fileName: params.fileName,
    jsonText,
    preferredDir: params.preferredDir || null,
  })) as SaveAndCopyPatchFileResult;
  return res && res.path ? res : null;
}

export async function pickLocalDirectory(options: {
  title: string;
  defaultPath?: string;
}): Promise<string | null> {
  const win = window as unknown as {
    __TAURI__?: {
      dialog?: {
        open?: (opts: Record<string, unknown>) => Promise<string | string[] | null>;
      };
    };
  };
  const openFn = win.__TAURI__?.dialog?.open;
  if (!openFn) return null;
  const picked = await openFn({
    directory: true,
    multiple: false,
    defaultPath: options.defaultPath || undefined,
    title: options.title,
  });
  if (typeof picked === 'string') return picked.trim() || null;
  if (Array.isArray(picked) && typeof picked[0] === 'string') return picked[0].trim() || null;
  return null;
}

export function evaluatePatchDownloadCandidate(
  candidate: RawDownloadCandidate,
  params: {
    templateData: unknown;
    targetTitle: string;
    patchToken: string;
    overwrite: boolean;
    exportedJsonSet: Set<string>;
    dismissedKeys: Set<string>;
    existingSources?: ReadonlyArray<SeriesSource>;
  }
): MatchedPatchDownload | null {
  const key = `${candidate.path}::${candidate.modifiedMs}`;
  if (params.dismissedKeys.has(key)) return null;

  const trimmed = candidate.content.trim();
  if (!trimmed) return null;
  if (params.exportedJsonSet.has(trimmed)) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = parseAiPatchJson(trimmed);
  } catch {
    return null;
  }

  // Skip exact canonical match to any exported template (ignores whitespace/indentation tweaks)
  try {
    const canonical = JSON.stringify(parsed);
    if (params.exportedJsonSet.has(canonical)) return null;
  } catch {
    // ignore stringify errors
  }

  const tplObj =
    params.templateData && typeof params.templateData === 'object'
      ? (params.templateData as Record<string, unknown>)
      : {};
  const tplBlock = typeof tplObj._block === 'string' ? tplObj._block : '';
  const candBlock = typeof parsed._block === 'string' ? parsed._block : '';

  // Reject clearly mismatched patch blocks (e.g. series patch while editing anime)
  if (tplBlock && candBlock && candBlock !== tplBlock) return null;

  // Reject unrelated JSONs that have no block and no recognizable patch fields
  if (!candBlock) {
    const hasAnimeFields =
      'episodes' in parsed || 'extraEpisodes' in parsed || 'voiceActors' in parsed || 'animeId' in parsed;
    const hasSeriesFields = 'volumes' in parsed || 'sourceId' in parsed;
    if (tplBlock === 'anime_patch' && !hasAnimeFields) return null;
    if (tplBlock === 'series_source_patch' && !hasSeriesFields) return null;
    if (!tplBlock && !hasAnimeFields && !hasSeriesFields) return null;
  }

  const candToken = typeof parsed._patchToken === 'string' ? parsed._patchToken.trim() : '';
  let matchLevel: PatchMatchLevel | null = null;

  if (params.patchToken && candToken && candToken === params.patchToken) {
    matchLevel = 'token';
  } else {
    const tplId =
      tplBlock === 'series_source_patch'
        ? String(tplObj.sourceId || '').trim()
        : String(tplObj.animeId || '').trim();
    const candId =
      tplBlock === 'series_source_patch'
        ? String(parsed.sourceId || '').trim()
        : String(parsed.animeId || '').trim();

    const idMatches = Boolean(tplId && candId && tplId === candId);
    const idConflicts = Boolean(tplId && candId && tplId !== candId);
    const tplTitleNorm = normalizeTextForMatch(tplObj.title || params.targetTitle);
    const candTitleNorm = normalizeTextForMatch(parsed.title);
    const titleMatches = Boolean(
      tplTitleNorm &&
        candTitleNorm &&
        (tplTitleNorm === candTitleNorm ||
          (tplTitleNorm.length >= 2 && candTitleNorm.includes(tplTitleNorm)) ||
          (candTitleNorm.length >= 2 && tplTitleNorm.includes(candTitleNorm)))
    );

    if (idMatches || (!idConflicts && ((candBlock === tplBlock && titleMatches) || (titleMatches && !candId)))) {
      matchLevel = 'target';
    }
  }

  if (!matchLevel) return null;

  let preview;
  try {
    preview = buildAiPatchPreview(params.templateData, parsed, {
      overwrite: params.overwrite,
      existingSources: params.existingSources,
    });
  } catch {
    return null;
  }

  const skippedCount =
    (preview.skippedEpCount || 0) +
    (preview.skippedDetailCount || 0) +
    (preview.skippedVolCount || 0);
  if (preview.totalChanges <= 0 && skippedCount <= 0) {
    return null;
  }

  return {
    key,
    path: candidate.path,
    fileName: candidate.fileName,
    dir: candidate.dir,
    dirLabel: getShortDirLabel(candidate.dir),
    modifiedMs: candidate.modifiedMs,
    content: candidate.content,
    matchLevel,
    totalChanges: preview.totalChanges,
    skippedCount,
  };
}

export async function scanMatchingPatchDownloads(params: {
  dirs: string[];
  sinceMs: number;
  templateData: unknown;
  targetTitle: string;
  patchToken: string;
  overwrite: boolean;
  exportedJsonSet: Set<string>;
  dismissedKeys: Set<string>;
  existingSources?: ReadonlyArray<SeriesSource>;
}): Promise<MatchedPatchDownload[]> {
  const invoke = getTauriInvoke();
  if (!invoke || params.dirs.length === 0) return [];
  try {
    const raw = (await invoke('cmd_scan_ai_patch_downloads', {
      dirs: params.dirs,
      sinceMs: Math.max(0, Math.floor(params.sinceMs)),
    })) as RawDownloadCandidate[];
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const matched: MatchedPatchDownload[] = [];
    for (const cand of raw) {
      const hit = evaluatePatchDownloadCandidate(cand, params);
      if (hit) matched.push(hit);
    }
    matched.sort((a, b) => {
      if (a.matchLevel !== b.matchLevel) return a.matchLevel === 'token' ? -1 : 1;
      return b.modifiedMs - a.modifiedMs;
    });
    return matched;
  } catch {
    return [];
  }
}
