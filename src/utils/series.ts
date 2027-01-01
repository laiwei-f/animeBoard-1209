import type { AdaptationItem, AnimeItem, SeriesSource, SourceType, VolKind, VolumeItem } from '../types';
import { normalizeLinkList } from './links';

export const VOL_KINDS: VolKind[] = ['正卷', '前传', '后传', '外传', 'SP'];

export const SOURCE_TYPES: Array<{ value: SourceType; label: string; unit: string }> = [
  { value: '轻小说', label: '轻小说', unit: '卷' },
  { value: '小说', label: '小说', unit: '卷' },
  { value: '漫画', label: '漫画', unit: '话' },
  { value: '游戏', label: '游戏', unit: '章' },
  { value: '真人影视剧', label: '真人影视剧', unit: '集' },
];

export const SOURCE_UNITS = ['卷', '话', '章', '部', '作', '集', '季'];

export interface SeriesTheme {
  accent: string;
  sectionBg: string;
  sectionBorder: string;
  headerBg: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  barBg: string;
}

export const SERIES_THEMES: SeriesTheme[] = [
  {
    accent: '#4f46e5',
    sectionBg: 'linear-gradient(135deg, rgba(238, 242, 255, 0.78) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(129, 140, 248, 0.52)',
    headerBg: 'rgba(224, 231, 255, 0.56)',
    cardBg: 'rgba(255, 255, 255, 0.72)',
    cardBorder: 'rgba(165, 180, 252, 0.58)',
    badgeBg: 'rgba(224, 231, 255, 0.85)',
    badgeText: '#3730a3',
    barBg: '#4f46e5',
  },
  {
    accent: '#e11d48',
    sectionBg: 'linear-gradient(135deg, rgba(255, 241, 242, 0.8) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(251, 113, 133, 0.5)',
    headerBg: 'rgba(255, 228, 230, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(253, 164, 175, 0.6)',
    badgeBg: 'rgba(255, 228, 230, 0.85)',
    badgeText: '#9f1239',
    barBg: '#e11d48',
  },
  {
    accent: '#0d9488',
    sectionBg: 'linear-gradient(135deg, rgba(240, 253, 250, 0.82) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(45, 212, 191, 0.52)',
    headerBg: 'rgba(204, 251, 241, 0.56)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(153, 246, 228, 0.7)',
    badgeBg: 'rgba(204, 251, 241, 0.85)',
    badgeText: '#115e59',
    barBg: '#0d9488',
  },
  {
    accent: '#d97706',
    sectionBg: 'linear-gradient(135deg, rgba(255, 251, 235, 0.82) 0%, rgba(255, 255, 255, 0.64) 100%)',
    sectionBorder: 'rgba(251, 191, 36, 0.55)',
    headerBg: 'rgba(254, 243, 199, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(253, 230, 138, 0.72)',
    badgeBg: 'rgba(254, 243, 199, 0.88)',
    badgeText: '#92400e',
    barBg: '#d97706',
  },
  {
    accent: '#7c3aed',
    sectionBg: 'linear-gradient(135deg, rgba(245, 243, 255, 0.8) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(167, 139, 250, 0.52)',
    headerBg: 'rgba(237, 233, 254, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(196, 181, 253, 0.62)',
    badgeBg: 'rgba(237, 233, 254, 0.85)',
    badgeText: '#5b21b6',
    barBg: '#7c3aed',
  },
  {
    accent: '#0284c7',
    sectionBg: 'linear-gradient(135deg, rgba(240, 249, 255, 0.82) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(56, 189, 248, 0.52)',
    headerBg: 'rgba(224, 242, 254, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(186, 230, 253, 0.72)',
    badgeBg: 'rgba(224, 242, 254, 0.86)',
    badgeText: '#075985',
    barBg: '#0284c7',
  },
  {
    accent: '#059669',
    sectionBg: 'linear-gradient(135deg, rgba(236, 253, 245, 0.8) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(52, 211, 153, 0.52)',
    headerBg: 'rgba(209, 250, 229, 0.56)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(167, 243, 208, 0.68)',
    badgeBg: 'rgba(209, 250, 229, 0.85)',
    badgeText: '#065f46',
    barBg: '#059669',
  },
  {
    accent: '#c026d3',
    sectionBg: 'linear-gradient(135deg, rgba(253, 244, 255, 0.8) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(232, 121, 249, 0.5)',
    headerBg: 'rgba(250, 232, 255, 0.56)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(245, 208, 254, 0.68)',
    badgeBg: 'rgba(250, 232, 255, 0.85)',
    badgeText: '#86198f',
    barBg: '#c026d3',
  },
  {
    accent: '#ea580c',
    sectionBg: 'linear-gradient(135deg, rgba(255, 247, 237, 0.8) 0%, rgba(255, 255, 255, 0.62) 100%)',
    sectionBorder: 'rgba(251, 146, 60, 0.52)',
    headerBg: 'rgba(255, 237, 213, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(254, 215, 170, 0.68)',
    badgeBg: 'rgba(255, 237, 213, 0.86)',
    badgeText: '#9a3412',
    barBg: '#ea580c',
  },
  {
    accent: '#475569',
    sectionBg: 'linear-gradient(135deg, rgba(241, 245, 249, 0.82) 0%, rgba(255, 255, 255, 0.64) 100%)',
    sectionBorder: 'rgba(148, 163, 184, 0.58)',
    headerBg: 'rgba(226, 232, 240, 0.58)',
    cardBg: 'rgba(255, 255, 255, 0.74)',
    cardBorder: 'rgba(203, 213, 225, 0.72)',
    badgeBg: 'rgba(226, 232, 240, 0.86)',
    badgeText: '#334155',
    barBg: '#475569',
  },
];

export const SERIES_SWATCHES = SERIES_THEMES.map((t) => t.accent);

function hashSeriesName(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

export function getSeriesSwatch(name?: string): string {
  const n = (name || '').trim();
  if (!n) return '#71717a';
  return SERIES_THEMES[hashSeriesName(n) % SERIES_THEMES.length].accent;
}

export function getSeriesTheme(name?: string): SeriesTheme {
  const n = (name || '').trim();
  if (!n) return SERIES_THEMES[SERIES_THEMES.length - 1];
  return SERIES_THEMES[hashSeriesName(n) % SERIES_THEMES.length];
}

export function assignSeriesThemes(seriesNames: string[]): Map<string, SeriesTheme> {
  const map = new Map<string, SeriesTheme>();
  const used = new Set<number>();
  seriesNames.forEach((raw) => {
    const name = raw.trim() || '未指定系列';
    if (map.has(name)) return;
    let idx = hashSeriesName(name) % SERIES_THEMES.length;
    if (used.size < SERIES_THEMES.length) {
      while (used.has(idx)) {
        idx = (idx + 1) % SERIES_THEMES.length;
      }
      used.add(idx);
    }
    map.set(name, SERIES_THEMES[idx]);
  });
  return map;
}

export function parseSeriesLevels(seriesName?: string): {
  full: string;
  parent: string;
  child: string;
  hasChild: boolean;
} {
  const full =
    (seriesName || '')
      .trim()
      .replace(/[\\／]+/g, '/')
      .replace(/\s*\/\s*/g, '/')
      .replace(/^\/+|\/+$/g, '') || '未指定系列';
  const slashIdx = full.indexOf('/');
  if (slashIdx <= 0 || slashIdx === full.length - 1) {
    return { full, parent: full, child: '', hasChild: false };
  }
  return {
    full,
    parent: full.slice(0, slashIdx).trim(),
    child: full.slice(slashIdx + 1).trim(),
    hasChild: true,
  };
}

export function isNovelType(t?: string): boolean {
  return t === '轻小说' || t === '小说';
}

export function srcTypeInfo(t?: string) {
  return SOURCE_TYPES.find((x) => x.value === t) || SOURCE_TYPES[2];
}

export function sourceProgressVerb(t?: string): string {
  if (t === '游戏') return '已玩';
  if (t === '真人影视剧') return '已看';
  return '已读';
}

const normalizedVolumesCache = new WeakMap<Array<VolumeItem | string>, VolumeItem[]>();

export function genVolumeId(): string {
  return `vol-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeVolumes(vols?: Array<VolumeItem | string> | null): VolumeItem[] {
  if (!Array.isArray(vols)) return [];
  const cached = normalizedVolumesCache.get(vols);
  if (cached) return cached;
  const result = vols.map((v) =>
    typeof v === 'string'
      ? { kind: '正卷' as VolKind, name: v.trim(), intro: '', date: '', links: [], read: false, notes: [] }
      : {
          ...(typeof v?.id === 'string' && v.id.trim() ? { id: v.id.trim() } : {}),
          kind: VOL_KINDS.includes(v?.kind as VolKind) ? (v.kind as VolKind) : ('正卷' as VolKind),
          name: String(v?.name || '').trim(),
          intro: String(v?.intro || '').trim(),
          date: String(v?.date || '').trim(),
          links: normalizeLinkList(v),
          read: Boolean(v?.read),
          notes: Array.isArray(v?.notes) ? v.notes.map((n) => String(n || '').trim()).filter(Boolean) : [],
        }
  );
  normalizedVolumesCache.set(vols, result);
  // Also cache self so repeated normalizeVolumes(normalizeVolumes(x)) is an instant O(1) hit
  normalizedVolumesCache.set(result, result);
  return result;
}

export function ensureVolumeIds(vols?: Array<VolumeItem | string> | null): { volumes: VolumeItem[]; changed: boolean } {
  const normalized = normalizeVolumes(vols);
  if (normalized.length === 0) return { volumes: normalized, changed: false };
  const seen = new Set<string>();
  let changed = false;
  const volumes = normalized.map((v) => {
    const rawId = typeof v.id === 'string' ? v.id.trim() : '';
    if (rawId && !seen.has(rawId)) {
      seen.add(rawId);
      return v;
    }
    let nextId = genVolumeId();
    while (seen.has(nextId)) nextId = genVolumeId();
    seen.add(nextId);
    changed = true;
    return { ...v, id: nextId };
  });
  return { volumes, changed };
}

interface CachedSourceStats {
  countByKind: Record<VolKind, number>;
  totalByKind: Record<VolKind, number>;
  watchedTotal: number;
  countTotal: number;
  primaryKind: VolKind;
  isNonMainOnly: boolean;
}

const sourceStatsCache = new WeakMap<SeriesSource, CachedSourceStats>();

function getSourceStats(src: SeriesSource | null | undefined): CachedSourceStats | null {
  if (!src || typeof src !== 'object') return null;
  const cached = sourceStatsCache.get(src);
  if (cached) return cached;

  const vols = normalizeVolumes(src.volumes);
  const rowCounts: Record<VolKind, number> = { 正卷: 0, 前传: 0, 后传: 0, 外传: 0, SP: 0 };
  const readCounts: Record<VolKind, number> = { 正卷: 0, 前传: 0, 后传: 0, 外传: 0, SP: 0 };
  for (let i = 0; i < vols.length; i++) {
    const v = vols[i];
    rowCounts[v.kind] += 1;
    if (v.read) readCounts[v.kind] += 1;
  }

  const countByKind: Record<VolKind, number> = { 正卷: 0, 前传: 0, 后传: 0, 外传: 0, SP: 0 };
  const totalByKind: Record<VolKind, number> = { 正卷: 0, 前传: 0, 后传: 0, 外传: 0, SP: 0 };
  let watchedTotal = 0;
  let countTotal = 0;
  let primaryKind: VolKind = '正卷';
  let foundPrimary = false;
  let hasNonMain = false;

  for (const k of VOL_KINDS) {
    const c =
      rowCounts[k] > 0
        ? readCounts[k]
        : src.watchedByKind && typeof src.watchedByKind === 'object' && k in src.watchedByKind
        ? Math.max(0, Number(src.watchedByKind[k]) || 0)
        : k === '正卷'
        ? Math.max(0, Number(src.watched) || 0)
        : 0;
    const hasKindTotal = src.totalByKind && typeof src.totalByKind === 'object' && k in src.totalByKind;
    const stored = hasKindTotal
      ? Math.max(0, Number(src.totalByKind![k]) || 0)
      : k === '正卷'
      ? Math.max(0, Number(src.total) || 0)
      : 0;
    const t = Math.max(rowCounts[k], stored);
    countByKind[k] = c;
    totalByKind[k] = t;
    watchedTotal += Math.min(t, c);
    countTotal += t;
    if (!foundPrimary && (t > 0 || rowCounts[k] > 0)) {
      primaryKind = k;
      foundPrimary = true;
    }
    if (k !== '正卷' && (t > 0 || rowCounts[k] > 0)) {
      hasNonMain = true;
    }
  }

  const hasMain = totalByKind['正卷'] > 0 || rowCounts['正卷'] > 0;
  const computed: CachedSourceStats = {
    countByKind,
    totalByKind,
    watchedTotal,
    countTotal,
    primaryKind,
    isNonMainOnly: !hasMain && hasNonMain,
  };
  sourceStatsCache.set(src, computed);
  return computed;
}

export function volumeLabel(kind: VolKind | string, no: number, unit = '卷'): string {
  if (kind === '正卷') return `第${no}${unit || '卷'}`;
  if (kind === 'SP') return `SP ${no}`;
  return `${kind} ${no}`;
}

export function readKindCount(src: SeriesSource | null | undefined, kind: VolKind): number {
  const st = getSourceStats(src);
  return st ? st.countByKind[kind] : 0;
}

export function readKindTotal(src: SeriesSource | null | undefined, kind: VolKind): number {
  const st = getSourceStats(src);
  return st ? st.totalByKind[kind] : 0;
}

export function srcTotalWatched(src: SeriesSource | null | undefined): number {
  const st = getSourceStats(src);
  return st ? st.watchedTotal : 0;
}

export function srcTotalCount(src: SeriesSource | null | undefined): number {
  const st = getSourceStats(src);
  return st ? st.countTotal : 0;
}

export function primaryKindOfSource(src: SeriesSource | null | undefined): VolKind {
  const st = getSourceStats(src);
  return st ? st.primaryKind : '正卷';
}

export function isNonMainOnlySource(src: SeriesSource | null | undefined): boolean {
  const st = getSourceStats(src);
  return st ? st.isNonMainOnly : false;
}

export function syncLegacyWatchedFields(src: SeriesSource): SeriesSource {
  const byKind: Record<string, number> = {};
  const totalByKind: Record<string, number> = {};
  VOL_KINDS.forEach((k) => {
    byKind[k] = readKindCount(src, k);
    totalByKind[k] = readKindTotal(src, k);
  });
  return {
    ...src,
    totalByKind,
    total: totalByKind['正卷'] || 0,
    watchedByKind: byKind,
    watched: byKind['正卷'] || 0,
  };
}

export function bumpSourceKindWatched(src: SeriesSource, kind: VolKind): SeriesSource {
  const vols = normalizeVolumes(src.volumes);
  if (vols.some((v) => v.kind === kind)) {
    let bumped = false;
    const nextVols = vols.map((v) => {
      if (!bumped && v.kind === kind && !v.read) {
        bumped = true;
        return { ...v, read: true };
      }
      return v;
    });
    return syncLegacyWatchedFields({ ...src, volumes: nextVols });
  }
  const byKind: Record<string, number> = src.watchedByKind
    ? { ...src.watchedByKind }
    : { 正卷: Math.max(0, Number(src.watched) || 0) };
  const total = readKindTotal(src, kind);
  const cur = Math.max(0, Number(byKind[kind]) || 0);
  byKind[kind] = total > 0 ? Math.min(total, cur + 1) : cur + 1;
  return syncLegacyWatchedFields({
    ...src,
    watchedByKind: byKind,
    watched: Math.max(0, Number(byKind['正卷']) || 0),
  });
}

export function toggleSourceVolumeRead(src: SeriesSource, kind: VolKind, volNo: number): SeriesSource {
  const vols = normalizeVolumes(src.volumes);
  let seq = 0;
  const nextVols = vols.map((v) => {
    if (v.kind === kind) {
      seq += 1;
      if (seq === volNo) return { ...v, read: !v.read };
    }
    return v;
  });
  return syncLegacyWatchedFields({ ...src, volumes: nextVols });
}

export function addSourceVolumeNote(src: SeriesSource, kind: VolKind, volNo: number, noteText: string): SeriesSource {
  const text = noteText.trim();
  if (!text) return src;
  const vols = normalizeVolumes(src.volumes);
  let seq = 0;
  const nextVols = vols.map((v) => {
    if (v.kind === kind) {
      seq += 1;
      if (seq === volNo) return { ...v, notes: [...v.notes, text] };
    }
    return v;
  });
  return { ...src, volumes: nextVols };
}

export function deleteSourceVolumeNote(src: SeriesSource, kind: VolKind, volNo: number, noteIdx: number): SeriesSource {
  const vols = normalizeVolumes(src.volumes);
  let seq = 0;
  const nextVols = vols.map((v) => {
    if (v.kind === kind) {
      seq += 1;
      if (seq === volNo) {
        const nextNotes = v.notes.filter((_, idx) => idx !== noteIdx);
        return { ...v, notes: nextNotes };
      }
    }
    return v;
  });
  return { ...src, volumes: nextVols };
}

export function volumeSummaryText(vols?: Array<VolumeItem | string> | null): string {
  const list = normalizeVolumes(vols);
  return VOL_KINDS.map((k) => {
    const c = list.filter((v) => v.kind === k).length;
    return c ? `${k} ${c}` : '';
  })
    .filter(Boolean)
    .join(' · ');
}

export interface VolEntryWithIdx extends VolumeItem {
  idx: number;
  label: string;
}

export function normalizeStartVol(val?: number | string | null): number {
  const n = Math.floor(Number(val));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function getVolEntries(src?: SeriesSource | null): VolEntryWithIdx[] {
  const vols = normalizeVolumes(src?.volumes);
  const startVol = normalizeStartVol(src?.startVol);
  const cnt: Record<string, number> = {};
  return vols.map((v, i) => {
    cnt[v.kind] = (cnt[v.kind] || 0) + 1;
    const displayNo = v.kind === '正卷' ? startVol + cnt[v.kind] - 1 : cnt[v.kind];
    return { ...v, idx: i, label: volumeLabel(v.kind, displayNo, src?.unit || '卷') };
  });
}

export function buildRangeTextFromPicked(entries: VolEntryWithIdx[]): string {
  const firstMain = entries.find((e) => e.kind === '正卷');
  const mainUnitMatch = firstMain?.label.match(/\d+(?:\.\d+)?\s*([^\d\s]+)$/);
  const mainUnit = (mainUnitMatch?.[1] || '').trim() || '卷';
  const parts: string[] = [];
  VOL_KINDS.forEach((k) => {
    const nums = entries
      .filter((e) => e.kind === k)
      .map((e) => Number(e.label.match(/\d+(?:\.\d+)?/)?.[0] || 0))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    let i = 0;
    while (i < nums.length) {
      let j = i;
      while (
        j + 1 < nums.length &&
        Number.isInteger(nums[j]) &&
        Number.isInteger(nums[j + 1]) &&
        nums[j + 1] === nums[j] + 1
      ) {
        j++;
      }
      const seg = i === j ? `${nums[i]}` : `${nums[i]}~${nums[j]}`;
      parts.push(k === '正卷' ? `第${seg}${mainUnit}` : `${k}${seg}`);
      i = j + 1;
    }
  });
  return parts.join(', ');
}

export function isVolEntryPicked(
  entry: VolEntryWithIdx,
  adaptedVolumeIds?: string[],
  adaptedVolumes?: number[]
): boolean {
  if (Array.isArray(adaptedVolumeIds) && adaptedVolumeIds.length > 0) {
    return Boolean(entry.id && adaptedVolumeIds.includes(entry.id));
  }
  if (Array.isArray(adaptedVolumeIds) && adaptedVolumeIds.length === 0 && !adaptedVolumes?.length) {
    return false;
  }
  if (Array.isArray(adaptedVolumes) && adaptedVolumes.length > 0) {
    return adaptedVolumes.includes(entry.idx);
  }
  return false;
}

export function filterPickedVolEntries(
  entries: VolEntryWithIdx[],
  adaptedVolumeIds?: string[],
  adaptedVolumes?: number[]
): VolEntryWithIdx[] {
  if (entries.length === 0) return [];
  if (Array.isArray(adaptedVolumeIds) && adaptedVolumeIds.length > 0) {
    const idSet = new Set(adaptedVolumeIds);
    return entries.filter((en) => Boolean(en.id && idSet.has(en.id)));
  }
  if (Array.isArray(adaptedVolumeIds)) {
    // Explicitly saved with IDs (empty means none selected)
    return [];
  }
  if (Array.isArray(adaptedVolumes) && adaptedVolumes.length > 0) {
    const idxSet = new Set(adaptedVolumes);
    return entries.filter((en) => idxSet.has(en.idx));
  }
  return [];
}

export function toggleVolEntryPick(
  entries: VolEntryWithIdx[],
  target: VolEntryWithIdx,
  adaptedVolumeIds?: string[],
  adaptedVolumes?: number[]
): { adaptedVolumeIds?: string[]; adaptedVolumes: number[] } {
  const allHaveIds = entries.every((en) => Boolean(en.id));
  if (allHaveIds && target.id) {
    const currentPickedIds = filterPickedVolEntries(entries, adaptedVolumeIds, adaptedVolumes)
      .map((en) => en.id!)
      .filter(Boolean);
    const has = currentPickedIds.includes(target.id);
    const nextIds = has
      ? currentPickedIds.filter((id) => id !== target.id)
      : [...currentPickedIds, target.id];
    // Clear legacy index array once IDs are authoritative so deletions never shift back to old indices
    return { adaptedVolumeIds: nextIds, adaptedVolumes: [] };
  }
  const cur = adaptedVolumes || [];
  const next = cur.includes(target.idx) ? cur.filter((x) => x !== target.idx) : [...cur, target.idx];
  return { adaptedVolumeIds: undefined, adaptedVolumes: next };
}

export interface AutoPickVolumesResult {
  matched: VolEntryWithIdx[];
  adaptedVolumeIds?: string[];
  adaptedVolumes: number[];
}

function normSeriesMatchKey(raw?: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s·•・:：\-—_~～()（）[\]【】「」『』"']+/g, '');
}

function stripSourceMediaSuffix(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(
      /\s*[（(][^）)]*(?:游戏|轻小说|小说|漫画|原作|视觉小说|galgame|gal|adv|pc|psp|ps\d|ns|switch|steam|动画|剧场版|漫画版|小说版|游戏版|web版|文库版)[^）)]*[）)]\s*$/gi,
      ''
    )
    .trim();
}

function getSeriesParentKey(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  return normSeriesMatchKey(parseSeriesLevels(trimmed).parent);
}

function expandRangeNums(
  text: string,
  target: Set<number>
): void {
  // Handle explicit ranges like 1~6, 1-6, 1至6, 1到6, 第1卷~第6卷, 卷1~卷3, 第1~3线
  const rangeRe =
    /(\d+(?:\.\d+)?)\s*(?:卷|话|册|章|集|部|作|季|线|篇|关|幕|回)?\s*[~～\-–—至到]\s*(?:第|卷|话|册|章|线|篇|关|幕|回)?\s*(\d+(?:\.\d+)?)/g;
  let stripped = text;
  let rm: RegExpExecArray | null;
  while ((rm = rangeRe.exec(text)) !== null) {
    const a = Number(rm[1]);
    const b = Number(rm[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a >= 1 && b >= a && b - a <= 200) {
      target.add(a);
      target.add(b);
      for (let n = Math.ceil(a); n <= Math.floor(b); n++) target.add(n);
    }
  }
  stripped = stripped.replace(rangeRe, ' ');

  // Handle single numbers left behind (e.g. 第18卷, 1、3、5卷, 卷4, 第1.5卷)
  const numRe = /\d+(?:\.\d+)?/g;
  let nm: RegExpExecArray | null;
  while ((nm = numRe.exec(stripped)) !== null) {
    const n = Number(nm[0]);
    if (Number.isFinite(n) && n > 0 && n <= 2000) {
      target.add(n);
    }
  }
}

export function matchVolEntriesFromRangeText(
  entries: VolEntryWithIdx[],
  rangeText?: string
): AutoPickVolumesResult {
  const empty: AutoPickVolumesResult = { matched: [], adaptedVolumes: [] };
  if (entries.length === 0) return empty;
  const raw = String(rangeText || '').trim();
  if (!raw) return empty;
  if (/^(无|暂无|未知|待定|不详|原创|动画原创|tv原创|[—\-]+)$/i.test(raw)) return empty;
  if (/^(动画|tv)?原创/i.test(raw) && !/(改编|对应|取材)/.test(raw)) return empty;

  const pickedIdxSet = new Set<number>();
  let remaining = raw;

  // 1) Match explicit non-main kinds first (前传/后传/外传/SP) so their numbers don't bleed into 正卷
  const nonMainKinds = VOL_KINDS.filter((k) => k !== '正卷');
  nonMainKinds.forEach((kind) => {
    const kindEsc = kind.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const kindSegRe = new RegExp(
      `${kindEsc}\\s*第?\\s*\\d+(?:\\s*(?:卷|话|册|章|集|部|线|篇|关|幕|回)?\\s*[~～\\-–—至到、,，/和及]\\s*第?\\s*\\d+)*\\s*(?:卷|话|册|章|集|部|线|篇|关|幕|回)?`,
      'gi'
    );
    const kindNums = new Set<number>();
    remaining = remaining.replace(kindSegRe, (seg) => {
      expandRangeNums(seg, kindNums);
      return ' ';
    });
    if (kindNums.size > 0) {
      entries.forEach((en) => {
        if (en.kind !== kind) return;
        const num = Number(en.label.match(/\d+(?:\.\d+)?/)?.[0] || 0);
        if (kindNums.has(num)) pickedIdxSet.add(en.idx);
      });
    }
  });

  // 2) Match main (正卷) numbers/ranges from remaining text
  // Strip parenthetical explanations like （后扩充为第18卷相关） only if they mention "扩充"/"相关"
  const cleanedMain = remaining
    .replace(/[（(][^）)]*(?:扩充|相关|原创|参考)[^）)]*[）)]/g, ' ')
    .trim();

  // Handle full-adaptation phrases common for games & short sources (e.g. 全篇 / 全章 / 序章~终章 / 完整改编)
  const isFullMainAdaptation =
    /^(?:全|完整|全部|本篇全部|主线全部|完整改编|全剧|全篇|全章|全卷|全话|全作|全线|全部章节|全部路线|全部剧情|全部正卷|主线全篇|本篇全章|游戏全篇|原作全篇|原作全章)(?:改编|内容|剧情|章节|路线|故事|主线|收录)?$/i.test(
      cleanedMain
    ) ||
    /(?:序章|第\s*0\s*章|第\s*1\s*章)\s*[~～\-–—至到]\s*(?:终章|最终章|完结章|结局|尾声)/i.test(
      cleanedMain
    );
  if (isFullMainAdaptation) {
    entries.forEach((en) => {
      if (en.kind === '正卷') pickedIdxSet.add(en.idx);
    });
  }

  const hasExplicitUnit =
    /(第\s*\d+|卷\s*\d+|\d+\s*(?:卷|话|册|章|集|部|作|季|线|篇|关|幕|回)|^\s*\d+(?:\s*[~～\-–—至到、,，/]\s*\d+)*\s*$)/.test(
      cleanedMain
    );
  if (pickedIdxSet.size === 0 && hasExplicitUnit) {
    const mainNums = new Set<number>();
    // Prefer matching explicit unit clauses when present so dates, total counts, and secondary units don't leak in
    const usesHua = entries.some((e) => e.label.includes('话'));
    const usesZhang = entries.some((e) => e.label.includes('章'));
    const usesBu = entries.some((e) => e.label.includes('部'));
    const usesPian = entries.some((e) => e.label.includes('篇'));
    const sanitizedForNums = cleanedMain
      .replace(/\b\d{4}\s*年(?:\s*\d{1,2}\s*月(?:\s*\d{1,2}\s*日)?)?/g, ' ')
      .replace(/\d{1,2}\s*月\s*\d{1,2}\s*日/g, ' ')
      .replace(/(?:全|共|合计|总计)\s*\d+\s*[卷话册集部篇回章线关幕]/g, ' ')
      .replace(/含\s*\d+\s*(?:话|集|篇|章|部|个|线)/g, ' ')
      .replace(/\d+\s*(?:篇|个)(?:短篇|番外|故事)?/g, (m) => (usesPian ? m : ' '))
      .replace(/第?\s*\d+(?:\s*(?:卷|话|册|章|集|部|季|期)?\s*[~～\-–—至到]\s*(?:第|卷|话|册|章|集|部|季|期)?\s*\d+)?\s*(?:集|期|季)/g, ' ')
      .replace(/第?\s*\d+(?:\s*[~～\-–—至到]\s*(?:第|话)?\s*\d+)?\s*话中?/g, (m) => (usesHua ? m : ' '))
      .replace(/第?\s*\d+(?:\s*[~～\-–—至到]\s*(?:第|章)?\s*\d+)?\s*章/g, (m) => (usesZhang ? m : ' '))
      .replace(/第?\s*\d+(?:\s*[~～\-–—至到]\s*(?:第|部)?\s*\d+)?\s*部/g, (m) => (usesBu ? m : ' '));
    expandRangeNums(sanitizedForNums, mainNums);
    if (mainNums.size > 0) {
      entries.forEach((en) => {
        if (en.kind !== '正卷') return;
        const num = Number(en.label.match(/\d+(?:\.\d+)?/)?.[0] || 0);
        if (mainNums.has(num)) pickedIdxSet.add(en.idx);
      });
    }
  }

  // 3) Fallback: direct volume title match (when no numeric match succeeded)
  if (pickedIdxSet.size === 0) {
    const normRange = normSeriesMatchKey(raw);
    if (normRange.length >= 2) {
      entries.forEach((en) => {
        const normName = normSeriesMatchKey(en.name);
        if (normName.length >= 2 && normRange.includes(normName)) {
          pickedIdxSet.add(en.idx);
        }
      });
    }
  }

  if (pickedIdxSet.size === 0) return empty;

  const matched = entries.filter((en) => pickedIdxSet.has(en.idx));
  const allHaveIds = entries.every((en) => Boolean(en.id));
  if (allHaveIds) {
    return {
      matched,
      adaptedVolumeIds: matched.map((en) => en.id!).filter(Boolean),
      adaptedVolumes: [],
    };
  }
  return {
    matched,
    adaptedVolumeIds: undefined,
    adaptedVolumes: matched.map((en) => en.idx),
  };
}

export function findMatchingSeriesSources(
  sources: SeriesSource[] | undefined,
  seriesName?: string,
  title?: string
): SeriesSource[] {
  if (!Array.isArray(sources) || sources.length === 0) return [];
  const sKey = normSeriesMatchKey(seriesName);
  const sParentKey = getSeriesParentKey(seriesName);
  const tKey = normSeriesMatchKey(title);
  const tBaseKey = normSeriesMatchKey(stripSourceMediaSuffix(title));
  if (!sKey && !sParentKey && !tKey) return [];

  return sources.filter((src) => {
    const srcSeries = normSeriesMatchKey(src.seriesName);
    const srcParent = getSeriesParentKey(src.seriesName);
    const srcTitle = normSeriesMatchKey(src.title);
    const srcBaseTitle = normSeriesMatchKey(stripSourceMediaSuffix(src.title));
    if (sKey && srcSeries && srcSeries === sKey) return true;
    if (sParentKey && srcParent && srcParent === sParentKey) return true;
    if (sKey && (srcTitle === sKey || (srcBaseTitle && srcBaseTitle === sKey))) return true;
    if (sParentKey && (srcTitle === sParentKey || (srcBaseTitle && srcBaseTitle === sParentKey))) {
      return true;
    }
    if (!sKey && tKey) {
      if (srcSeries === tKey || srcTitle === tKey) return true;
      if (tBaseKey && srcBaseTitle && srcBaseTitle === tBaseKey) return true;
    }
    return false;
  });
}

export function resolveBestAdaptSource(
  sources: SeriesSource[] | undefined,
  opts: {
    explicitSourceId?: string;
    seriesName?: string;
    title?: string;
    existingAdaptations?: AdaptationItem[];
    rangeText?: string;
  }
): SeriesSource | undefined {
  if (!Array.isArray(sources) || sources.length === 0) return undefined;
  if (opts.explicitSourceId) {
    const exact = sources.find((s) => s.id === opts.explicitSourceId);
    if (exact) return exact;
  }

  const candidateMap = new Map<string, SeriesSource>();
  findMatchingSeriesSources(sources, opts.seriesName, opts.title).forEach((s) => {
    candidateMap.set(s.id, s);
  });
  (opts.existingAdaptations || []).forEach((ad) => {
    const found = sources.find((s) => s.id === ad.sourceId);
    if (found) candidateMap.set(found.id, found);
  });

  const candidates = Array.from(candidateMap.values());
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];

  const r = String(opts.rangeText || '');
  if (r.includes('话') && !r.includes('卷')) {
    const manga = candidates.find((s) => s.type === '漫画' || s.unit === '话');
    if (manga) return manga;
  }
  if (r.includes('卷') || r.includes('册')) {
    const novel = candidates.find(
      (s) => s.type === '轻小说' || s.type === '小说' || s.unit === '卷'
    );
    if (novel) return novel;
  }
  if (/(章|线|关|幕|序章|终章)/.test(r)) {
    const game = candidates.find((s) => s.type === '游戏' || s.unit === '章');
    if (game) return game;
  }

  // Prefer already linked adaptation source
  for (const ad of opts.existingAdaptations || []) {
    const found = candidateMap.get(ad.sourceId);
    if (found) return found;
  }

  return (
    candidates.find((s) => s.type === '轻小说') ||
    candidates.find((s) => s.type === '小说') ||
    candidates.find((s) => s.type === '游戏') ||
    candidates.find((s) => s.type === '漫画') ||
    candidates[0]
  );
}

export function resolveAdaptedVolIndices(
  src: SeriesSource | null | undefined,
  matchedAdaptations: AdaptationItem[]
): Set<number> {
  const result = new Set<number>();
  if (!src || matchedAdaptations.length === 0) return result;
  const entries = getVolEntries(src);
  if (entries.length === 0) return result;

  const idToIdx = new Map<string, number>();
  entries.forEach((en) => {
    if (en.id) idToIdx.set(en.id, en.idx);
  });

  // Map (kind, displayNumberInKind) -> global entry idx
  const startVol = normalizeStartVol(src.startVol);
  const lookup = new Map<string, number>();
  const kindCounters: Record<string, number> = {};
  entries.forEach((en) => {
    kindCounters[en.kind] = (kindCounters[en.kind] || 0) + 1;
    const displayNo = en.kind === '正卷' ? startVol + kindCounters[en.kind] - 1 : kindCounters[en.kind];
    lookup.set(`${en.kind}:${displayNo}`, en.idx);
  });

  matchedAdaptations.forEach((ad) => {
    // Prefer stable volume IDs when present; deleted IDs simply resolve to nothing instead of shifting
    if (Array.isArray(ad.adaptedVolumeIds) && ad.adaptedVolumeIds.length > 0) {
      ad.adaptedVolumeIds.forEach((id) => {
        const idx = idToIdx.get(id);
        if (idx !== undefined) result.add(idx);
      });
      return;
    }

    if (
      !Array.isArray(ad.adaptedVolumeIds) &&
      Array.isArray(ad.adaptedVolumes) &&
      ad.adaptedVolumes.length > 0
    ) {
      ad.adaptedVolumes.forEach((idx) => {
        if (idx >= 0 && idx < entries.length) result.add(idx);
      });
      return;
    }

    const text = (ad.rangeText || '').trim();
    if (!text) return;

    // Fallback: parse rangeText such as "第1~6卷", "第1, 3~4卷", "外传1~2", "SP 1"
    const segments = text.split(/[,，、;；/／]+/).map((s) => s.trim()).filter(Boolean);
    let lastKind: VolKind = '正卷';

    segments.forEach((rawSeg) => {
      // Strip leading episode label prefixes like "OVA 1: " / "SP1：" / "特别篇2: "
      // without touching valid kind prefixes like "SP: 1" or "外传: 1"
      const seg = rawSeg
        .replace(/^(?:OVA|OAD|特别篇|特典|番外篇?|剧场版)\s*[\d０-９]*\s*[:：]\s*/i, '')
        .replace(/^SP\s*[\d０-９]+\s*[:：]\s*/i, '')
        .trim();
      if (!seg) return;

      let kind: VolKind = lastKind;
      if (/前传/.test(seg)) kind = '前传';
      else if (/后传/.test(seg)) kind = '后传';
      else if (/外传/.test(seg)) kind = '外传';
      else if (/SP/i.test(seg)) kind = 'SP';
      else if (/正卷|第/.test(seg)) kind = '正卷';
      lastKind = kind;

      const rangeMatch = seg.match(/(\d+)\s*[~\-–—到至]\s*(\d+)/);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1], 10);
        const end = parseInt(rangeMatch[2], 10);
        if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
          for (let n = start; n <= Math.min(end, start + 500); n++) {
            const idx = lookup.get(`${kind}:${n}`);
            if (idx !== undefined) result.add(idx);
          }
        }
        return;
      }

      const singleMatches = seg.match(/\d+/g);
      if (singleMatches) {
        singleMatches.forEach((numStr) => {
          const n = parseInt(numStr, 10);
          const idx = lookup.get(`${kind}:${n}`);
          if (idx !== undefined) result.add(idx);
        });
      }
    });
  });

  return result;
}

export function migrateVolumesToReadFlags(sources: SeriesSource[]): { sources: SeriesSource[]; changed: boolean } {
  let changed = false;
  const next = sources.map((src) => {
    if (!Array.isArray(src.volumes) || src.volumes.length === 0) return src;
    const alreadyMigrated = src.volumes.some((v) => v && typeof v === 'object' && 'read' in v);
    if (alreadyMigrated) return src;
    const byKind = src.watchedByKind && typeof src.watchedByKind === 'object' ? src.watchedByKind : null;
    const countByKind: Record<string, number> = {};
    VOL_KINDS.forEach((k) => {
      countByKind[k] =
        byKind && k in byKind
          ? Math.max(0, Number(byKind[k]) || 0)
          : k === '正卷'
          ? Math.max(0, Number(src.watched) || 0)
          : 0;
    });
    const seenIdx: Record<string, number> = {};
    const nextVols = normalizeVolumes(src.volumes).map((v) => {
      seenIdx[v.kind] = (seenIdx[v.kind] || 0) + 1;
      return { ...v, read: seenIdx[v.kind] <= (countByKind[v.kind] || 0) };
    });
    changed = true;
    return { ...src, volumes: nextVols };
  });
  return { sources: next, changed };
}

export function migrateVolumeIdsAndRefs(
  animeList: AnimeItem[],
  sources: SeriesSource[]
): { animeList: AnimeItem[]; seriesSources: SeriesSource[]; changed: boolean } {
  let changed = false;
  const srcIdVolList = new Map<string, VolumeItem[]>();
  const nextSources = sources.map((src) => {
    if (!Array.isArray(src.volumes) || src.volumes.length === 0) return src;
    const ensured = ensureVolumeIds(src.volumes);
    srcIdVolList.set(src.id, ensured.volumes);
    if (ensured.changed) {
      changed = true;
      return { ...src, volumes: ensured.volumes };
    }
    return src;
  });

  const convertLegacyRefs = (
    srcId: string | undefined,
    adaptedVolumeIds: string[] | undefined,
    adaptedVolumes: number[] | undefined
  ): { migrated: boolean; ids: string[] } | null => {
    if (!srcId) return null;
    if (Array.isArray(adaptedVolumeIds)) return null;
    if (!Array.isArray(adaptedVolumes) || adaptedVolumes.length === 0) return null;
    const vols = srcIdVolList.get(srcId);
    if (!vols || vols.length === 0) return null;
    const ids = Array.from(
      new Set(
        adaptedVolumes
          .map((idx) => vols[idx]?.id)
          .filter((id): id is string => Boolean(id))
      )
    );
    return { migrated: true, ids };
  };

  const nextAnimeList = animeList.map((anime) => {
    let animeChanged = false;
    const nextAdaptations = Array.isArray(anime.adaptations)
      ? anime.adaptations.map((ad) => {
          const conv = convertLegacyRefs(ad.sourceId, ad.adaptedVolumeIds, ad.adaptedVolumes);
          if (!conv) return ad;
          animeChanged = true;
          return { ...ad, adaptedVolumeIds: conv.ids, adaptedVolumes: [] };
        })
      : anime.adaptations;

    const nextExtras = Array.isArray(anime.extraEpisodes)
      ? anime.extraEpisodes.map((ex) => {
          const conv = convertLegacyRefs(ex.adaptSourceId, ex.adaptedVolumeIds, ex.adaptedVolumes);
          if (!conv) return ex;
          animeChanged = true;
          return { ...ex, adaptedVolumeIds: conv.ids, adaptedVolumes: [] };
        })
      : anime.extraEpisodes;

    if (!animeChanged) return anime;
    changed = true;
    return {
      ...anime,
      adaptations: nextAdaptations,
      extraEpisodes: nextExtras,
    };
  });

  return { animeList: nextAnimeList, seriesSources: nextSources, changed };
}

