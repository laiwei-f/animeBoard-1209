import type {
  AdaptationItem,
  AnimeItem,
  EntryKind,
  EpisodeInfo,
  ExtraEpisode,
  LinkItem,
  SeriesSource,
  VolKind,
  VolumeItem,
} from '../types';
import { normalizePartialDate } from './date';
import { normalizeLinkList } from './links';
import {
  buildRangeTextFromPicked,
  filterPickedVolEntries,
  findMatchingSeriesSources,
  getVolEntries,
  matchVolEntriesFromRangeText,
  normalizeVolumes,
  parseSeriesLevels,
  readKindTotal,
  resolveBestAdaptSource,
  SOURCE_TYPES,
  SOURCE_UNITS,
  VOL_KINDS,
} from './series';

export interface SourceAiPatchVolume {
  kind: VolKind;
  volNo: number;
  name: string;
  date: string;
  intro: string;
  links: LinkItem[];
}

export interface SourceAiPatchRelatedSource {
  title: string;
  subSeries?: string;
  seriesName?: string;
  type: string;
  status: string;
  unit: string;
  startVol?: number;
  total: number;
  note?: string;
  links?: LinkItem[];
  volumes?: SourceAiPatchVolume[];
}

export interface SourceAiPatch {
  _block: 'series_source_patch';
  _patchToken?: string;
  _guide: string;
  sourceId: string;
  seriesName: string;
  title: string;
  type: string;
  status: string;
  unit: string;
  startVol: number;
  total: number;
  note: string;
  links: LinkItem[];
  volumes: SourceAiPatchVolume[];
  relatedSources?: SourceAiPatchRelatedSource[];
}

export interface AnimeAiPatchEpisode {
  epNo: number;
  title: string;
  intro: string;
  links: LinkItem[];
}

export interface AnimeAiPatchExtraDetail {
  epNo: number;
  title: string;
  intro: string;
  links: LinkItem[];
}

export interface AnimeAiPatchExtra {
  type: string;
  epNo: string;
  title: string;
  airDate: string;
  count: number;
  adaptRange: string;
  links: LinkItem[];
  episodeDetails: AnimeAiPatchExtraDetail[];
}

export interface AnimeAiPatchAdaptation {
  sourceId: string;
  sourceType: string;
  sourceTitle: string;
  rangeText: string;
}

export interface AnimeAiPatch {
  _block: 'anime_patch';
  _patchToken?: string;
  _guide: string;
  animeId: string;
  title: string;
  seriesName: string;
  entryKind: string;
  seriesPartLabel: string;
  storyOrder: number | null;
  storyTimelineDesc: string;
  spinoffAnchorNote: string;
  isCompleted: boolean;
  completedYear: string;
  completedMonth: string;
  startDate: string;
  regularAirTime: string;
  cycle: number;
  startEp: number;
  totalEp: number;
  voiceActors: string[];
  links: LinkItem[];
  adaptations?: AnimeAiPatchAdaptation[];
  episodes: AnimeAiPatchEpisode[];
  extraEpisodes: AnimeAiPatchExtra[];
}

const VALID_VOL_KINDS = new Set<string>(VOL_KINDS);
const VALID_ENTRY_KINDS = new Set<string>(['main', 'spinoff', 'sub_spinoff', 'movie']);

function isMovieLikeNewExtra(type: string, epNo: string, title: string): boolean {
  const t = type.trim();
  const e = epNo.trim();
  const name = title.trim();
  if (/(剧场版|剧场动画|电影版|movie|theatrical)/i.test(t) || /^(电影|剧场|film)$/i.test(t)) {
    return true;
  }
  if (/(剧场版|电影版|theatrical)/i.test(e) || /^movie\b/i.test(e)) {
    return true;
  }
  if (/^(剧场版|剧场动画|电影版|movie\b)/i.test(name)) {
    return true;
  }
  return false;
}

function isBlankAnimePatchState(params: {
  animeId?: string;
  voiceActors?: unknown[];
  episodes?: Array<{ title?: string; intro?: string }>;
  extraEpisodes?: unknown[];
}): boolean {
  if (!String(params.animeId || '').trim()) return true;
  const hasVa = Array.isArray(params.voiceActors) && params.voiceActors.length > 0;
  const hasEpDetail =
    Array.isArray(params.episodes) &&
    params.episodes.some((ep) => Boolean(ep && ((ep.title || '').trim() || (ep.intro || '').trim())));
  const hasExtra = Array.isArray(params.extraEpisodes) && params.extraEpisodes.length > 0;
  return !hasVa && !hasEpDetail && !hasExtra;
}

export function sanitizeFileName(name: string): string {
  return String(name || 'data')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .trim()
    .slice(0, 60) || 'data';
}

export function downloadAiPatchJson(filename: string, data: unknown): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 解析 AI 返回的 JSON 文本（自动去掉 ```json ... ``` 代码块包裹）
 */
export function parseAiPatchJson(raw: string): Record<string, unknown> {
  let text = String(raw || '').trim();
  if (!text) {
    throw new Error('请先选择 JSON 文件或粘贴 AI 返回的内容');
  }
  const fenceMatch = text.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Fallback: extract outermost { ... } when model wraps JSON with prose
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(text.slice(firstBrace, lastBrace + 1));
      } catch {
        throw new Error('JSON 格式不正确，请确认复制完整且没有多余文字');
      }
    } else {
      throw new Error('JSON 格式不正确，请确认复制完整且没有多余文字');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON 顶层必须是对象格式 { ... }');
  }
  return parsed as Record<string, unknown>;
}

function cleanPatchLinks(raw: unknown): LinkItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const url = typeof obj.url === 'string' ? obj.url.trim() : '';
      if (!url) return null;
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      return { label, url };
    })
    .filter((x): x is LinkItem => x !== null);
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function cleanScalarStr(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return '';
}

function cleanOptionalDate(val: unknown): string {
  const s = cleanStr(val);
  if (!s) return '';
  const norm = normalizePartialDate(s);
  return /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(norm) ? norm : '';
}

function cleanFullDate(val: unknown): string {
  const norm = cleanOptionalDate(val);
  return /^\d{4}-\d{2}-\d{2}$/.test(norm) ? norm : '';
}

function cleanTimeStr(val: unknown): string {
  const s = cleanStr(val);
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const VALID_SOURCE_UNITS = new Set<string>(SOURCE_UNITS);

function hasPopulatedSourceVolumes(
  vols: ReadonlyArray<{
    name?: string;
    date?: string;
    intro?: string;
    links?: ReadonlyArray<unknown>;
  }>
): boolean {
  return vols.some(
    (v) =>
      cleanStr(v.name) !== '' ||
      cleanStr(v.date) !== '' ||
      cleanStr(v.intro) !== '' ||
      (Array.isArray(v.links) && v.links.length > 0)
  );
}

function normalizeSourceUnit(raw: unknown): string {
  const s = cleanStr(raw);
  if (!s) return '';
  if (s === '話') return '话';
  if (s === '冊' || s === '册' || s === '本') return '卷';
  if (s === '節' || s === '节') return '章';
  if (s === '回') return '话';
  return VALID_SOURCE_UNITS.has(s) ? s : '';
}

const UNIT_SEP = '(?:$|[\\s:：·\\-—.、,，!！?？「『(（[【])';
const CHAPTER_NAME_RE = new RegExp(
  `^(?:第\\s*[0-9一二三四五六七八九十百千零〇两]+\\s*[话話回]|第\\s*[0-9一二三四五六七八九十百千零〇两]+\\s*[幕课課局]\\s*${UNIT_SEP}|[0-9一二三四五六七八九十百千零〇两]+\\s*(?:匹目|話目|话目|羽目|夜目|日目|撃目|击目|皿目|曲目|通目)|[0-9一二三四五六七八九十百千零〇两]+\\s*[話话回幕]\\s*${UNIT_SEP}|(?:ch(?:apter)?\\.?\\s*\\d+|ep(?:isode)?\\.?\\s*\\d+|#\\s*\\d+)\\b)`,
  'i'
);
const VOLUME_NAME_RE = new RegExp(
  `^(?:第\\s*[0-9一二三四五六七八九十百千零〇两]+\\s*[卷冊册]|[0-9一二三四五六七八九十百千零〇两]+\\s*(?:冊目|册目|巻目|卷目)|vol(?:ume)?\\.?\\s*\\d+\\b|v\\.?\\s*\\d+\\s*${UNIT_SEP}|(?:单行本|文库版|完全版|爱藏版)\\s*[0-9一二三四五六七八九十百千零〇两]+\\s*[卷冊册]?)`,
  'i'
);
const SECTION_NAME_RE = /^第\s*[0-9一二三四五六七八九十百千零〇两]+\s*[章节節]/;

function inferSourceUnitFromPatch(rawPatch: Record<string, unknown>): string {
  const vols = Array.isArray(rawPatch.volumes) ? rawPatch.volumes : [];
  let chapterHits = 0;
  let volumeHits = 0;
  let sectionHits = 0;
  let mainVolCount = 0;

  vols.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const ev = entry as Record<string, unknown>;
    const kind = cleanStr(ev.kind);
    if (!kind || kind === '正卷') mainVolCount += 1;
    const name = cleanStr(ev.name);
    if (!name) return;
    if (CHAPTER_NAME_RE.test(name)) chapterHits += 1;
    else if (VOLUME_NAME_RE.test(name)) volumeHits += 1;
    else if (SECTION_NAME_RE.test(name)) sectionHits += 1;
  });

  if (chapterHits >= 2 && chapterHits > volumeHits * 2 && chapterHits >= sectionHits * 2) {
    return '话';
  }
  if (volumeHits >= 2 && volumeHits > chapterHits * 2 && volumeHits >= sectionHits * 2) {
    return '卷';
  }
  if (sectionHits >= 2 && sectionHits > chapterHits * 2 && sectionHits > volumeHits * 2) {
    return '章';
  }
  if (chapterHits === 1 && volumeHits === 0 && sectionHits === 0) return '话';
  if (volumeHits === 1 && chapterHits === 0 && sectionHits === 0) return '卷';
  if (sectionHits === 1 && chapterHits === 0 && volumeHits === 0) return '章';

  const note = cleanStr(rawPatch.note);
  const parsedTotal = Math.floor(Number(rawPatch.total));
  const targetNum =
    Number.isFinite(parsedTotal) && parsedTotal >= 1
      ? parsedTotal
      : mainVolCount >= 1
      ? mainVolCount
      : 0;
  if (note && targetNum > 0) {
    const matchedUnits = new Set<string>();
    const re = /全\s*(\d+)\s*([卷冊册话話章])/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(note)) !== null) {
      if (Number(m[1]) === targetNum) {
        const u = normalizeSourceUnit(m[2]);
        if (u) matchedUnits.add(u);
      }
    }
    if (matchedUnits.size === 1) {
      return Array.from(matchedUnits)[0];
    }
  }

  return '';
}

export function resolveSourceUnitFromPatch(
  rawPatch: Record<string, unknown>,
  fallbackUnit = '卷'
): string {
  const inferred = inferSourceUnitFromPatch(rawPatch);
  if (inferred) return inferred;
  const incoming = normalizeSourceUnit(rawPatch.unit);
  if (incoming) return incoming;
  return normalizeSourceUnit(fallbackUnit) || '卷';
}

const VALID_SOURCE_TYPES = new Set<string>(SOURCE_TYPES.map((t) => t.value));

function normalizeSourceType(raw: unknown): string {
  const s = cleanStr(raw);
  if (!s) return '';
  if (VALID_SOURCE_TYPES.has(s)) return s;
  if (/轻小说|light\s*novel/i.test(s)) return '轻小说';
  if (/网络小说|小说|novel/i.test(s)) return '小说';
  if (/漫画|条漫|manga|comic/i.test(s)) return '漫画';
  if (/游戏|game|视觉小说/i.test(s)) return '游戏';
  if (/真人|影视|电视剧|日剧|电影/i.test(s)) return '真人影视剧';
  return '';
}

function normalizeSourceMatchKey(title: string): string {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/[\s《》「」『』【】()（）:：\-—·.,，。!?！？'"]/g, '');
}

const SOURCE_CARRIER_TAG_RE =
  /[（(【\[][^）)】\]]*(?:漫画|漫畫|轻小说|輕小說|小说|小說|游戏|遊戲|真人|影视|影視|小说化|小說化|官方漫画|改编漫画|改編漫畫|文库版|文庫版|单行本|單行本|web版|连载版|連載版|manga|light\s*novel|novel|comic|game)[^）)】\]]*[）)】\]]/gi;

const SOURCE_SPACED_CARRIER_SUFFIX_RE =
  /\s+(?:漫画|漫畫|轻小说|輕小說|小说|小說|游戏|遊戲|漫画版|漫畫版|轻小说版|輕小說版|小说版|小說版|官方漫画|改编漫画)$/i;

const SOURCE_TRAILING_CARRIER_RE =
  /(?:官方漫画|官方漫畫|改编漫画|改編漫畫|漫画版|漫畫版|轻小说版|輕小說版|小说版|小說版|小说化|小說化|游戏版|遊戲版|文库版|文庫版|单行本版?|manga|lightnovel|novel|comic)$/i;

function normalizeSourceCoreTitleKey(title: string): string {
  const withoutTags = String(title || '')
    .trim()
    .replace(SOURCE_CARRIER_TAG_RE, '')
    .replace(SOURCE_SPACED_CARRIER_SUFFIX_RE, '');
  let key = normalizeSourceMatchKey(withoutTags);
  if (key.length > 4) {
    const stripped = key.replace(SOURCE_TRAILING_CARRIER_RE, '');
    if (stripped.length >= 2) key = stripped;
  }
  return key || normalizeSourceMatchKey(title);
}

function isSameSourceTitleInSeries(
  candTitle: string,
  existingTitle: string,
  parentKey: string
): boolean {
  const aRaw = normalizeSourceMatchKey(candTitle);
  const bRaw = normalizeSourceMatchKey(existingTitle);
  if (!aRaw || !bRaw) return false;
  if (aRaw === bRaw) return true;

  const a = normalizeSourceCoreTitleKey(candTitle);
  const b = normalizeSourceCoreTitleKey(existingTitle);
  if (a && b && a === b) return true;

  // Match "大系列名 + 外传/番外 + 子标题" against bare "子标题", without collapsing distinct sub-spinoffs
  if (parentKey && a && b) {
    const stripParentPrefix = (k: string) => {
      if (!k.startsWith(parentKey)) return k;
      const rest = k.slice(parentKey.length).replace(/^(?:外传|外傳|番外|衍生)/, '');
      return rest.length >= 3 ? rest : k;
    };
    const aNoParent = stripParentPrefix(a);
    const bNoParent = stripParentPrefix(b);
    if (aNoParent !== a || bNoParent !== b) {
      if (aNoParent === b || bNoParent === a || aNoParent === bNoParent) {
        return true;
      }
    }
  }
  return false;
}

function getSeriesParentKey(seriesName: string): string {
  const raw = cleanStr(seriesName);
  if (!raw) return '';
  const parsed = parseSeriesLevels(raw).parent;
  if (!parsed || parsed === '未指定系列') return '';
  return normalizeSourceMatchKey(parsed);
}

function getSeriesParentName(seriesName: string): string {
  const raw = cleanStr(seriesName);
  if (!raw) return '';
  const parsed = parseSeriesLevels(raw).parent;
  return parsed && parsed !== '未指定系列' ? parsed : '';
}

interface ParsedRelatedSourceCandidate {
  title: string;
  subSeries: string;
  seriesName: string;
  type: string;
  status: string;
  unit: string;
  startVol?: number;
  total: number;
  note: string;
  links: LinkItem[];
  volumes: VolumeItem[];
  alreadyExists: boolean;
  existingTitle?: string;
  existingSubSeries?: string;
}

const SPINOFF_TITLE_RE = /外传|番外|衍生|外傳|if线|if篇|side\s*story|spin[\s-]*off|偶像|特别篇|前传|后传|小说化/i;

function normalizeSubSeriesLabel(raw: string, parentName: string): string {
  let s = cleanStr(raw).replace(/[\\／]+/g, '/').replace(/^\/+|\/+$/g, '');
  if (!s) return '';
  if (parentName && s.toLowerCase().startsWith(`${parentName.toLowerCase()}/`)) {
    s = s.slice(parentName.length + 1).trim();
  } else if (s.includes('/')) {
    const child = parseSeriesLevels(s).child;
    if (child) s = child;
  }
  return s.replace(/^\/+|\/+$/g, '').trim();
}

function resolveRelatedSubSeries(
  rec: Record<string, unknown>,
  parentName: string,
  seriesHasSubSeries: boolean,
  title: string
): string {
  const explicit = normalizeSubSeriesLabel(cleanStr(rec.subSeries), parentName);
  if (explicit) return explicit;
  const fromSeries = cleanStr(rec.seriesName);
  if (fromSeries && /[\\／/]/.test(fromSeries)) {
    const child = normalizeSubSeriesLabel(fromSeries, parentName);
    if (child) return child;
  }
  if (SPINOFF_TITLE_RE.test(title)) {
    return '外传';
  }
  if (seriesHasSubSeries) {
    return '正篇';
  }
  return '';
}

function parseRelatedSourcesFromPatch(
  rawPatch: Record<string, unknown>,
  targetSeriesName: string,
  currentSource: { id?: string; title?: string; type?: string },
  existingSources: ReadonlyArray<SeriesSource>
): ParsedRelatedSourceCandidate[] {
  const list = rawPatch.relatedSources;
  if (!Array.isArray(list) || list.length === 0) return [];
  const cleanTarget = cleanStr(targetSeriesName);
  const targetLevels = cleanTarget ? parseSeriesLevels(cleanTarget) : { full: '', parent: '', child: '', hasChild: false };
  const parentName = getSeriesParentName(cleanTarget);
  const parentKey = getSeriesParentKey(parentName || cleanTarget);
  const existingHasSubSeries =
    Boolean(parentKey) &&
    existingSources.some(
      (s) => getSeriesParentKey(s.seriesName) === parentKey && parseSeriesLevels(s.seriesName).hasChild
    );
  const targetHasSubSeries = Boolean(targetLevels.child) || existingHasSubSeries;
  const results: ParsedRelatedSourceCandidate[] = [];

  list.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const title = cleanStr(rec.title);
    if (!title) return;
    const titleKey = normalizeSourceCoreTitleKey(title);
    if (!titleKey) return;
    const type = normalizeSourceType(rec.type) || normalizeSourceType(title) || '漫画';
    if (results.some((r) => r.type === type && isSameSourceTitleInSeries(title, r.title, parentKey))) {
      return;
    }

    const statusRaw = cleanStr(rec.status);
    const status =
      statusRaw === '已完结' || statusRaw === '连载中' || statusRaw === '休刊中'
        ? statusRaw
        : '连载中';
    const unit = resolveSourceUnitFromPatch(
      rec,
      SOURCE_TYPES.find((t) => t.value === type)?.unit || '卷'
    );
    const startRaw = Math.floor(Number(rec.startVol));
    const startVol = Number.isFinite(startRaw) && startRaw > 1 ? startRaw : undefined;
    const links = cleanPatchLinks(rec.links);
    const note = cleanStr(rec.note);

    const volumes: VolumeItem[] = [];
    if (Array.isArray(rec.volumes)) {
      rec.volumes.forEach((ve) => {
        if (!ve || typeof ve !== 'object') return;
        const ev = ve as Record<string, unknown>;
        const name = cleanStr(ev.name);
        const date = cleanOptionalDate(ev.date);
        const intro = cleanStr(ev.intro);
        const vLinks = cleanPatchLinks(ev.links);
        if (!name && !date && !intro && vLinks.length === 0) return;
        const kind: VolKind = VALID_VOL_KINDS.has(cleanStr(ev.kind))
          ? (cleanStr(ev.kind) as VolKind)
          : '正卷';
        volumes.push({
          id: `vol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind,
          name,
          date,
          intro,
          links: vLinks,
          read: false,
          notes: [],
        });
      });
    }

    const mainVolLen = volumes.filter((v) => v.kind === '正卷').length;
    const nonMainVolLen = volumes.length - mainVolLen;
    const totalRaw = Math.floor(Number(rec.total));
    const parsedMainTotal =
      Number.isFinite(totalRaw) && totalRaw >= 1 && totalRaw <= 500 ? totalRaw : 0;
    const total = Math.max(mainVolLen, parsedMainTotal);
    const resolvedTotal = total > 0 ? total : nonMainVolLen > 0 ? 0 : 1;

    // Check duplicate against current merged source and all existing sources in the same parent series
    let alreadyExists = false;
    let existingTitle: string | undefined;
    let existingSubSeries: string | undefined;
    const currType = normalizeSourceType(currentSource.type) || currentSource.type || '';
    if (
      currentSource.title &&
      (!currType || currType === type) &&
      isSameSourceTitleInSeries(title, currentSource.title, parentKey)
    ) {
      alreadyExists = true;
      existingTitle = currentSource.title;
      existingSubSeries = targetLevels.child || '';
    } else {
      const matched = existingSources.find((s) => {
        if (currentSource.id && s.id === currentSource.id) return false;
        const sParent = getSeriesParentKey(s.seriesName);
        if (!parentKey || !sParent || sParent !== parentKey) return false;
        const sType = normalizeSourceType(s.type) || s.type || '';
        if (sType && sType !== type) return false;
        return isSameSourceTitleInSeries(title, s.title, parentKey);
      });
      if (matched) {
        alreadyExists = true;
        existingTitle = matched.title;
        existingSubSeries = parseSeriesLevels(matched.seriesName).child || '';
      }
    }

    const subSeries = resolveRelatedSubSeries(rec, parentName, targetHasSubSeries, title);
    const resolvedSeriesName = subSeries
      ? parentName
        ? `${parentName}/${subSeries}`
        : subSeries
      : parentName || cleanTarget;

    results.push({
      title,
      subSeries,
      seriesName: resolvedSeriesName,
      type,
      status,
      unit,
      startVol,
      total: resolvedTotal,
      note,
      links,
      volumes,
      alreadyExists,
      existingTitle,
      existingSubSeries,
    });
  });

  return results;
}

export function createRelatedSourcesFromPatch(
  rawPatch: Record<string, unknown>,
  mergedCurrent: SeriesSource,
  existingSources: ReadonlyArray<SeriesSource>,
  selectedIndices?: ReadonlyArray<number>,
  subSeriesOverrides?: Record<number, string>
): SeriesSource[] {
  const baseSeriesName = cleanStr(mergedCurrent.seriesName) || cleanStr(rawPatch.seriesName);
  const parentName = getSeriesParentName(baseSeriesName);
  const candidates = parseRelatedSourcesFromPatch(
    rawPatch,
    baseSeriesName,
    { id: mergedCurrent.id, title: mergedCurrent.title, type: mergedCurrent.type },
    existingSources
  );
  if (candidates.length === 0) return [];
  const selectedSet =
    selectedIndices !== undefined ? new Set(selectedIndices) : null;
  const now = Date.now();
  const created: SeriesSource[] = [];
  candidates.forEach((c, idx) => {
    if (c.alreadyExists) return;
    if (selectedSet !== null && !selectedSet.has(idx)) return;
    const overrideRaw =
      subSeriesOverrides && Object.prototype.hasOwnProperty.call(subSeriesOverrides, idx)
        ? subSeriesOverrides[idx]
        : undefined;
    const finalSubSeries =
      overrideRaw !== undefined
        ? normalizeSubSeriesLabel(overrideRaw, parentName)
        : c.subSeries;
    const finalSeriesName = finalSubSeries
      ? parentName
        ? `${parentName}/${finalSubSeries}`
        : finalSubSeries
      : parentName || c.seriesName;
    const totalByKind: Record<string, number> = {};
    if (c.total > 0) totalByKind['正卷'] = c.total;
    const watchedByKind: Record<string, number> = {};
    if (c.total > 0) watchedByKind['正卷'] = 0;
    VOL_KINDS.forEach((k) => {
      if (k === '正卷') return;
      const cnt = c.volumes.filter((v) => v.kind === k).length;
      if (cnt > 0) {
        totalByKind[k] = cnt;
        watchedByKind[k] = 0;
      }
    });
    created.push({
      id: `src-${now}-${idx}-${Math.floor(Math.random() * 1000)}`,
      seriesName: finalSeriesName,
      type: c.type,
      title: c.title,
      status: c.status,
      unit: c.unit,
      startVol: c.startVol,
      total: c.total,
      watched: 0,
      totalByKind,
      watchedByKind,
      note: c.note,
      links: c.links,
      volumes: c.volumes,
    });
  });
  return created;
}

export function buildSourceAiPatch(
  src: SeriesSource,
  options?: { existingSources?: ReadonlyArray<SeriesSource> }
): SourceAiPatch {
  const normalized = normalizeVolumes(src.volumes);
  const hasPopulatedVolumes = hasPopulatedSourceVolumes(normalized);
  const byKindCounter: Record<string, number> = {};
  const volumes: SourceAiPatchVolume[] = [];

  const knownMainTotal = Math.max(
    Number(src.total) || 0,
    readKindTotal(src, '正卷')
  );
  if (normalized.length > 0) {
    normalized.forEach((v) => {
      const k = VALID_VOL_KINDS.has(v.kind) ? v.kind : '正卷';
      const volNo = (byKindCounter[k] || 0) + 1;
      byKindCounter[k] = volNo;
      volumes.push({
        kind: k,
        volNo,
        name: v.name || '',
        date: v.date || '',
        intro: v.intro || '',
        links: normalizeLinkList(v),
      });
    });
    // Pad missing main volume slots up to known total so template stays complete
    const existingMainCount = byKindCounter['正卷'] || 0;
    const cappedMainTotal = Math.min(300, knownMainTotal);
    for (let i = existingMainCount + 1; i <= cappedMainTotal; i++) {
      volumes.push({
        kind: '正卷',
        volNo: i,
        name: '',
        date: '',
        intro: '',
        links: [],
      });
    }
  } else {
    const count = Math.max(1, Math.min(300, knownMainTotal || 1));
    for (let i = 1; i <= count; i++) {
      volumes.push({
        kind: '正卷',
        volNo: i,
        name: '',
        date: '',
        intro: '',
        links: [],
      });
    }
  }

  const finalTemplateMainTotal = Math.max(
    knownMainTotal,
    volumes.filter((v) => v.kind === '正卷').length
  );

  const templateUnit = (src.unit || '卷').trim() || '卷';
  const siblingInfo = (() => {
    const all = options?.existingSources;
    if (!all || all.length === 0) return '';
    const parentKey = getSeriesParentKey(src.seriesName);
    if (!parentKey) return '';
    const sameParent = all.filter((s) => getSeriesParentKey(s.seriesName) === parentKey);
    const existingSubs = Array.from(
      new Set(
        sameParent
          .map((s) => parseSeriesLevels(s.seriesName).child)
          .filter(Boolean)
      )
    );
    const siblings = sameParent
      .filter((s) => s.id !== src.id && s.title?.trim())
      .slice(0, 80)
      .map((s) => {
        const sub = parseSeriesLevels(s.seriesName).child;
        return `${s.title.trim()}(${s.type || '未知'}${sub ? `·${sub}` : ''})`;
      });
    const parts: string[] = [];
    if (existingSubs.length > 0) {
      parts.push(`已有子系列：${existingSubs.join('、')}（请优先复用）`);
    }
    if (siblings.length > 0) {
      parts.push(`当前书架同系列已有：${siblings.join('、')}（请勿重复返回，也不要给已有标题加「（漫画）」「（轻小说）」「漫画版」等后缀变相重复）`);
    }
    return parts.length > 0 ? `；${parts.join('；')}` : '';
  })();

  const unitGuide = hasPopulatedVolumes
    ? `并保持 unit 与模板 "${templateUnit}" 一致（除非模板明显填错且允许覆盖），不要混用单行本卷数与连载话数`
    : `同时根据该作品最核心的原始载体核实并修正 type（"轻小说" / "小说" / "漫画" / "游戏" / "真人影视剧"），并自动选择最合适的 unit（"卷" / "话" / "章" 等）：轻小说、实体小说或有正式单行本的漫画优先选 "卷"；仅连载、按话更新或无单行本拆分的漫画选 "话"；分章连载的网络小说选 "章"；务必确保 unit、total 与 volumes 列表严格使用同一单位，绝不混用卷数与话数`;

  return {
    _block: 'series_source_patch',
    _guide: `请先联网核实该作品所属系列的全部主要原作载体（例如连载漫画、官方轻小说、外传漫画、独立续作、剧场版小说化等）以及当前条目的【最新已发布总数（total）】与【最新连载状态（status：连载中 / 已完结）】，再补全此 JSON 的空缺字段并【仅返回合法的 JSON】。规则：1) 不要修改 _block、_patchToken（若有）、sourceId，也不要改动已有项的 kind 和 volNo，${unitGuide}；2) 若实际已发布的正篇条目多于模板 volumes 中的正篇数量，必须把 total 更新为最新已发布总数，并在 volumes 末尾按连续 volNo 一次性追加补齐全部后续已发布条目（严禁停在模板原有数量，也严禁回复"如需后续请再发模板"）；3) volumes 中每一条都必须逐项填写 name、date 和 intro，不要只填日期或省略后续（数量超过 15 条时请把每条 intro 精简为 1 句中文以确保全部一次性填完）；4) name 填写官方中文标题/副标题（若无独立副标题，请填写核心篇章名或主标题，如不确定再留空 ""）；5) date 填写发售日期（若 unit 为「话/章」，填写发布/刊载日期，支持 YYYY-MM-DD、YYYY-MM 或 YYYY）；6) intro 填写简洁中文剧情简介；7) note 填写作品简介/备注，startVol 为起始号（默认1）；8) 不要把另一部独立书名或另一载体的作品混入当前 volumes，而是将同系列的其他独立原作（如除当前主载体外的轻小说、外传漫画、续作、小说化等）逐部放入 relatedSources 数组，每项含 title、subSeries（子系列分类名，如 "正篇" / "外传" / "衍生" / "小说化"，请尽量与书架已有子系列命名一致）、type（轻小说/小说/漫画/游戏/真人影视剧）、status（连载中/已完结）、unit（卷/话/章）、total、note、links（全 1~5 条的短篇可一并填 volumes 明细，长篇可留空 volumes: [] 以避免 JSON 截断）${siblingInfo}；若该系列确实只有当前这一部原作，relatedSources 留空 []；links 为 [{"label":"名称","url":"网址"}]；如完全查不到请留空 ""，不要编造。`,
    sourceId: src.id,
    seriesName: src.seriesName || '',
    title: src.title || '',
    type: src.type || '轻小说',
    status: src.status || '连载中',
    unit: templateUnit,
    startVol: Math.max(1, Number(src.startVol) || 1),
    total: finalTemplateMainTotal,
    note: src.note || '',
    links: normalizeLinkList(src),
    volumes,
    relatedSources: [],
  };
}

export function mergeSourceAiPatch(
  src: SeriesSource,
  rawPatch: Record<string, unknown>,
  options: { overwrite: boolean }
): { next: SeriesSource; summary: string; changedCount: number } {
  if (rawPatch._block && rawPatch._block !== 'series_source_patch') {
    throw new Error('这不是「系列原作书架」的补全文件，请确认导入位置是否正确');
  }
  const overwrite = options.overwrite;
  let changedCount = 0;

  const pickStr = (curr: string | undefined, incoming: unknown): string => {
    const inc = cleanStr(incoming);
    const cur = (curr || '').trim();
    if (!inc) return cur;
    if (!cur || (overwrite && inc !== cur)) {
      if (inc !== cur) changedCount += 1;
      return inc;
    }
    return cur;
  };

  const pickLinks = (curr: LinkItem[] | undefined, incoming: unknown): LinkItem[] => {
    const curList = Array.isArray(curr) ? curr : [];
    const incList = cleanPatchLinks(incoming);
    if (incList.length === 0) return curList;
    if (curList.length === 0) {
      changedCount += 1;
      return incList;
    }
    if (overwrite) {
      const changed = JSON.stringify(curList) !== JSON.stringify(incList);
      if (changed) changedCount += 1;
      return incList;
    }
    // Append only unseen URLs when not overwriting
    const existingUrls = new Set(curList.map((l) => l.url.trim()));
    const extras = incList.filter((l) => !existingUrls.has(l.url.trim()));
    if (extras.length > 0) {
      changedCount += 1;
      return [...curList, ...extras];
    }
    return curList;
  };

  const nextTitle = pickStr(src.title, rawPatch.title);
  const nextSeriesName = pickStr(src.seriesName, rawPatch.seriesName);
  const currStatus = (src.status || '').trim();
  const incStatus = cleanStr(rawPatch.status);
  let nextStatus = currStatus;
  if (
    incStatus &&
    (!currStatus ||
      (overwrite && incStatus !== currStatus) ||
      (currStatus === '连载中' && incStatus === '已完结'))
  ) {
    if (incStatus !== currStatus) changedCount += 1;
    nextStatus = incStatus;
  }
  const nextNote = pickStr(src.note, rawPatch.note);
  const nextLinks = pickLinks(normalizeLinkList(src), rawPatch.links);

  let nextStartVol: number | undefined =
    src.startVol && Number(src.startVol) > 1 ? Math.floor(Number(src.startVol)) : undefined;
  if (rawPatch.startVol !== undefined && rawPatch.startVol !== null && rawPatch.startVol !== '') {
    const parsedStart = Math.floor(Number(rawPatch.startVol));
    if (Number.isFinite(parsedStart) && parsedStart >= 1) {
      const currStart = nextStartVol || 1;
      if ((currStart === 1 && parsedStart > 1) || (overwrite && parsedStart !== currStart)) {
        nextStartVol = parsedStart > 1 ? parsedStart : undefined;
        changedCount += 1;
      }
    }
  }

  const existingVols = normalizeVolumes(src.volumes).map((v) => ({
    ...v,
    links: normalizeLinkList(v),
    notes: Array.isArray(v.notes) ? [...v.notes] : [],
  }));
  const hasPopulatedExistingVols = hasPopulatedSourceVolumes(existingVols);
  const currType = (src.type || '').trim();
  const incType = normalizeSourceType(rawPatch.type) || cleanStr(rawPatch.type);
  const allowTypeUpdate = overwrite || !currType || !hasPopulatedExistingVols;
  let nextType = currType;
  if (incType && allowTypeUpdate && incType !== currType) {
    nextType = incType;
    changedCount += 1;
  } else if (!nextType) {
    nextType = incType || '轻小说';
  }
  const currUnit = (src.unit || '').trim();
  const detectedUnit = resolveSourceUnitFromPatch(rawPatch, currUnit || '卷');
  const allowUnitUpdate = overwrite || !currUnit || !hasPopulatedExistingVols;
  let nextUnit = currUnit;
  let unitChanged = false;
  if (detectedUnit && allowUnitUpdate && detectedUnit !== currUnit) {
    nextUnit = detectedUnit;
    unitChanged = true;
    changedCount += 1;
  } else if (!nextUnit) {
    nextUnit = detectedUnit || '卷';
  }

  // Index existing volumes by kind -> 1-based volNo position inside existingVols
  const kindMap = new Map<string, number[]>();
  existingVols.forEach((v, idx) => {
    const k = VALID_VOL_KINDS.has(v.kind) ? v.kind : '正卷';
    if (!kindMap.has(k)) kindMap.set(k, []);
    kindMap.get(k)!.push(idx);
  });

  // Capture counter-only read progress for kinds that currently have zero volume rows
  const prevRowCountByKind = new Map<string, number>();
  const counterReadToSeed = new Map<string, number>();
  VOL_KINDS.forEach((k) => {
    const cnt = kindMap.get(k)?.length || 0;
    prevRowCountByKind.set(k, cnt);
    if (cnt === 0) {
      const storedRead =
        src.watchedByKind && typeof src.watchedByKind === 'object' && k in src.watchedByKind
          ? Math.max(0, Math.floor(Number(src.watchedByKind[k]) || 0))
          : k === '正卷'
          ? Math.max(0, Math.floor(Number(src.watched) || 0))
          : 0;
      if (storedRead > 0) counterReadToSeed.set(k, storedRead);
    }
  });

  let addedVols = 0;
  let updatedVols = 0;
  const makeBlankVol = (kind: VolKind): VolumeItem => ({
    id: `vol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    name: '',
    date: '',
    intro: '',
    links: [],
    read: false,
    notes: [],
  });

  if (Array.isArray(rawPatch.volumes)) {
    const seenByKind = new Map<string, number>();
    rawPatch.volumes.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const ev = entry as Record<string, unknown>;
      const kind: VolKind = VALID_VOL_KINDS.has(cleanStr(ev.kind))
        ? (cleanStr(ev.kind) as VolKind)
        : '正卷';
      const fallbackIdx = seenByKind.get(kind) || 0;
      seenByKind.set(kind, fallbackIdx + 1);
      const volNoRaw = Number(ev.volNo);
      if (!kindMap.has(kind)) kindMap.set(kind, []);
      const bucket = kindMap.get(kind)!;
      const targetPos =
        Number.isFinite(volNoRaw) && volNoRaw >= 1
          ? Math.floor(volNoRaw) - 1
          : fallbackIdx;
      const incName = cleanStr(ev.name);
      const incDate = cleanOptionalDate(ev.date);
      const incIntro = cleanStr(ev.intro);
      const incLinks = cleanPatchLinks(ev.links);

      if (targetPos >= 0 && targetPos < bucket.length) {
        const target = existingVols[bucket[targetPos]];
        let volChanged = false;
        if (incName && (!target.name || (overwrite && target.name !== incName))) {
          target.name = incName;
          volChanged = true;
        }
        if (incDate && (!target.date || (overwrite && target.date !== incDate))) {
          target.date = incDate;
          volChanged = true;
        }
        if (incIntro && (!target.intro || (overwrite && target.intro !== incIntro))) {
          target.intro = incIntro;
          volChanged = true;
        }
        if (incLinks.length > 0) {
          if (target.links.length === 0) {
            target.links = incLinks;
            volChanged = true;
          } else if (overwrite && JSON.stringify(target.links) !== JSON.stringify(incLinks)) {
            target.links = incLinks;
            volChanged = true;
          } else if (!overwrite) {
            const seen = new Set(target.links.map((l) => l.url.trim()));
            const addLinks = incLinks.filter((l) => !seen.has(l.url.trim()));
            if (addLinks.length > 0) {
              target.links = [...target.links, ...addLinks];
              volChanged = true;
            }
          }
        }
        if (volChanged) {
          updatedVols += 1;
          changedCount += 1;
        }
      } else if (incName || incDate || incIntro || incLinks.length > 0) {
        // Pad intermediate blank slots when volNo jumps ahead (capped to prevent huge sparse gaps)
        if (targetPos > bucket.length && targetPos < 300 && targetPos - bucket.length <= 100) {
          while (bucket.length < targetPos) {
            const padIdx = existingVols.push(makeBlankVol(kind)) - 1;
            bucket.push(padIdx);
          }
        }
        const newVol: VolumeItem = {
          ...makeBlankVol(kind),
          name: incName,
          date: incDate,
          intro: incIntro,
          links: incLinks,
        };
        const newIdx = existingVols.push(newVol) - 1;
        bucket.push(newIdx);
        addedVols += 1;
        changedCount += 1;
      }
    });
  }

  // Restore counter-only read progress onto the first N newly created rows so progress is never reset to 0
  counterReadToSeed.forEach((readCnt, kind) => {
    const bucket = kindMap.get(kind);
    if (!bucket || bucket.length === 0) return;
    if ((prevRowCountByKind.get(kind) || 0) > 0) return;
    const limit = Math.min(readCnt, bucket.length);
    for (let i = 0; i < limit; i++) {
      existingVols[bucket[i]].read = true;
    }
  });

  // Recompute totalByKind safely and honor rawPatch.total when newer/higher (or shrinking blank placeholders)
  const prevMainTotal = Math.max(Number(src.total) || 0, readKindTotal(src, '正卷'));
  const mainBucket = kindMap.get('正卷') || [];
  const mainVolCountBeforeTrim = mainBucket.length;
  const parsedMainTotalRaw =
    rawPatch.total !== undefined && rawPatch.total !== null && rawPatch.total !== ''
      ? Math.floor(Number(rawPatch.total))
      : NaN;
  const hasValidIncomingTotal =
    Number.isFinite(parsedMainTotalRaw) && parsedMainTotalRaw >= 1 && parsedMainTotalRaw <= 500;
  const allowTotalShrink = overwrite || (unitChanged && !hasPopulatedExistingVols);

  if (allowTotalShrink && hasValidIncomingTotal && parsedMainTotalRaw < mainVolCountBeforeTrim) {
    const isProtectedMainVol = (v: VolumeItem) =>
      Boolean(
        (v.name || '').trim() ||
          (v.date || '').trim() ||
          (v.intro || '').trim() ||
          (Array.isArray(v.links) && v.links.length > 0) ||
          (Array.isArray(v.notes) && v.notes.length > 0) ||
          v.read
      );
    const removeIdxs = new Set<number>();
    while (mainBucket.length > parsedMainTotalRaw) {
      const tailIdx = mainBucket[mainBucket.length - 1];
      if (isProtectedMainVol(existingVols[tailIdx])) break;
      removeIdxs.add(tailIdx);
      mainBucket.pop();
    }
    if (removeIdxs.size > 0) {
      const keptVols: VolumeItem[] = [];
      const indexRemap = new Map<number, number>();
      existingVols.forEach((v, i) => {
        if (removeIdxs.has(i)) return;
        indexRemap.set(i, keptVols.length);
        keptVols.push(v);
      });
      existingVols.length = 0;
      existingVols.push(...keptVols);
      kindMap.forEach((bucket, k) => {
        kindMap.set(
          k,
          bucket
            .map((oldIdx) => indexRemap.get(oldIdx))
            .filter((n): n is number => n !== undefined)
        );
      });
    }
  }

  const nextTotalByKind: Record<string, number> = { ...(src.totalByKind || {}) };
  VOL_KINDS.forEach((k) => {
    const volCount = kindMap.get(k)?.length || 0;
    const prevCount = readKindTotal(src, k);
    if (volCount > 0 || prevCount > 0) {
      nextTotalByKind[k] = k === '正卷' ? prevCount : Math.max(prevCount, volCount);
    }
  });
  const mainVolCount = kindMap.get('正卷')?.length || 0;
  let nextTotal =
    unitChanged && !hasPopulatedExistingVols
      ? mainVolCount
      : Math.max(prevMainTotal, mainVolCount);
  let totalBumpedOnly = false;
  if (hasValidIncomingTotal) {
    if (parsedMainTotalRaw > nextTotal) {
      nextTotal = parsedMainTotalRaw;
      totalBumpedOnly = addedVols === 0;
      changedCount += 1;
    } else if (
      allowTotalShrink &&
      parsedMainTotalRaw >= mainVolCount &&
      parsedMainTotalRaw !== nextTotal
    ) {
      nextTotal = parsedMainTotalRaw;
      if (unitChanged && !hasPopulatedExistingVols && addedVols === 0) {
        totalBumpedOnly = true;
      }
      changedCount += 1;
    }
  }
  if (nextTotal < mainVolCount) {
    nextTotal = mainVolCount;
  }
  if (nextTotal !== prevMainTotal && totalBumpedOnly === false && addedVols === 0 && updatedVols === 0) {
    changedCount += 1;
  }
  if (nextTotal > 0 || '正卷' in nextTotalByKind) {
    nextTotalByKind['正卷'] = nextTotal;
  }

  const next: SeriesSource = {
    ...src,
    title: nextTitle,
    seriesName: nextSeriesName,
    type: nextType,
    status: nextStatus,
    unit: nextUnit,
    startVol: nextStartVol,
    total: nextTotal,
    totalByKind: nextTotalByKind,
    note: nextNote,
    links: nextLinks,
    volumes: existingVols,
  };

  const summaryUnit = (nextUnit || '卷').trim() || '卷';
  const parts: string[] = [];
  if (updatedVols > 0) parts.push(`补全 ${updatedVols} ${summaryUnit}`);
  if (addedVols > 0) parts.push(`新增 ${addedVols} ${summaryUnit}`);
  if (totalBumpedOnly) parts.push(`最新总${summaryUnit}数更新至 ${nextTotal}`);
  if (changedCount === 0) {
    return { next, summary: '未检测到可补充的新内容（已填字段已保留）', changedCount: 0 };
  }
  return {
    next,
    summary: parts.length > 0 ? `${parts.join('，')}（共更新 ${changedCount} 项）` : `已更新 ${changedCount} 项基础信息`,
    changedCount,
  };
}

export interface AnimeFormPatchState {
  animeId: string;
  title: string;
  seriesName: string;
  entryKind: EntryKind;
  seriesPartLabel: string;
  storyOrder: string;
  storyTimelineDesc: string;
  spinoffAnchorNote: string;
  isCompleted: boolean;
  completedYear: string;
  completedMonth: string;
  startDate: string;
  regularAirTime: string;
  cycle: number;
  startEp: number;
  totalEp: number;
  voiceActors: string[];
  links: LinkItem[];
  episodes: AnimeItem['episodes'];
  extraEpisodes: ExtraEpisode[];
  adaptations?: AdaptationItem[];
  seriesSources?: SeriesSource[];
}

function hasPickedAdaptVolumes(
  entry: Pick<AdaptationItem, 'adaptedVolumeIds' | 'adaptedVolumes'>
): boolean {
  return (
    (Array.isArray(entry.adaptedVolumeIds) && entry.adaptedVolumeIds.length > 0) ||
    (Array.isArray(entry.adaptedVolumes) && entry.adaptedVolumes.length > 0)
  );
}

function resolveExtraAdaptRange(ex: ExtraEpisode, sources?: SeriesSource[]): string {
  const manual = (ex.adaptRange || '').trim();
  if (manual) return manual;
  if (!hasPickedAdaptVolumes(ex) || !Array.isArray(sources) || sources.length === 0) return '';
  const src = sources.find((s) => s.id === ex.adaptSourceId);
  if (!src) return '';
  const picked = filterPickedVolEntries(getVolEntries(src), ex.adaptedVolumeIds, ex.adaptedVolumes);
  return buildRangeTextFromPicked(picked);
}

function resolveMainAdaptRange(ad: AdaptationItem, sources?: SeriesSource[]): string {
  const manual = (ad.rangeText || '').trim();
  if (manual) return manual;
  if (!hasPickedAdaptVolumes(ad) || !Array.isArray(sources) || sources.length === 0) return '';
  const src = sources.find((s) => s.id === ad.sourceId);
  if (!src) return '';
  const picked = filterPickedVolEntries(getVolEntries(src), ad.adaptedVolumeIds, ad.adaptedVolumes);
  return buildRangeTextFromPicked(picked);
}

export function buildAnimeAiPatch(state: AnimeFormPatchState): AnimeAiPatch {
  const existingEps = new Map<number, EpisodeInfo>();
  (state.episodes || []).forEach((ep) => {
    if (ep && typeof ep.epNo === 'number') existingEps.set(ep.epNo, ep);
  });
  const startNo = Math.max(1, Number(state.startEp) || 1);
  const totalCount = Math.max(1, Math.min(200, Number(state.totalEp) || 1));
  const episodes: AnimeAiPatchEpisode[] = [];
  for (let i = 0; i < totalCount; i++) {
    const epNo = startNo + i;
    const found = existingEps.get(epNo);
    episodes.push({
      epNo,
      title: found?.title || '',
      intro: found?.intro || '',
      links: found ? normalizeLinkList(found) : [],
    });
  }

  const extraEpisodes: AnimeAiPatchExtra[] = (state.extraEpisodes || []).map((ex) => {
    const cnt = Math.max(1, Math.min(100, Number(ex.count) || 1));
    const detailMap = ex.episodeDetails || {};
    const episodeDetails: AnimeAiPatchExtraDetail[] = [];
    for (let i = 1; i <= cnt; i++) {
      // Internal extraEpisodes.episodeDetails is keyed by 0-based subIdx
      const found = detailMap[i - 1];
      episodeDetails.push({
        epNo: i,
        title: found?.title || '',
        intro: found?.intro || '',
        links: found ? normalizeLinkList(found) : [],
      });
    }
    return {
      type: ex.type || 'OVA',
      epNo: ex.epNo || '',
      title: ex.title || '',
      airDate: ex.airDate || '',
      count: cnt,
      adaptRange: resolveExtraAdaptRange(ex, state.seriesSources),
      links: normalizeLinkList(ex),
      episodeDetails,
    };
  });

  // Include linked adaptations, or matching series sources so AI can fill rangeText and auto-tick volumes
  const patchAdaptations: AnimeAiPatchAdaptation[] = [];
  const seenSrcIds = new Set<string>();
  (state.adaptations || []).forEach((ad) => {
    if (!ad.sourceId && !ad.sourceTitle) return;
    if (ad.sourceId) seenSrcIds.add(ad.sourceId);
    patchAdaptations.push({
      sourceId: ad.sourceId || '',
      sourceType: ad.sourceType || '',
      sourceTitle: ad.sourceTitle || '',
      rangeText: resolveMainAdaptRange(ad, state.seriesSources),
    });
  });
  findMatchingSeriesSources(state.seriesSources, state.seriesName, state.title).forEach((src) => {
    if (seenSrcIds.has(src.id)) return;
    seenSrcIds.add(src.id);
    patchAdaptations.push({
      sourceId: src.id,
      sourceType: src.type || '轻小说',
      sourceTitle: src.title || '',
      rangeText: '',
    });
  });

  return {
    _block: 'anime_patch',
    _guide:
      '请根据番剧名称补全此 JSON 中的空缺字段，并【仅返回合法的 JSON】。规则：1) 不要修改 _block、_patchToken（若有）、animeId、sourceId；常规情况下不要修改已有项的 epNo（仅在更新 startEp 的分割放送续作中同步对齐正篇 episodes 的真实 epNo）；2) startDate 填写 YYYY-MM-DD，regularAirTime 填写 HH:mm；3) entryKind 仅限 main/spinoff/sub_spinoff/movie，请先查询核实后客观填写：确认为剧场版/院线电影时才设为 "movie"，TV 正传/外传/衍生外传按实际归属填写；若该条目是同一季分割放送的下半部分/续播（如 Part 2、第2季度、下半季等，且官方总集数接续前作非第1集开始），请务必将 startEp 更新为真实起始集号（如 13），并把 episodes 的 epNo 对应改为 startEp ~ startEp+totalEp-1（如 13~25）；totalEp 按本条目实际集数/部数填写（例如 Part 2 共 13 集填 13，单部电影填 1），已播完/已上映则将 isCompleted 设为 true 并填写 completedYear/completedMonth；4) voiceActors 为中文声优名数组；5) episodes 填写正篇每集标题和简洁中文简介（按实际集数填写）；6) extraEpisodes 仅用于 OVA/OAD/SP/特别篇，严禁把剧场版/电影/Movie 放进 extraEpisodes（剧场版需单独建条目），请在 episodeDetails 中按 epNo(1~count) 完整逐集填写全部 count 集的真实 title 和简洁中文剧情 intro，严禁偷懒只填第1集就省略或留空后续集数（若某集数较多请把每集简介精简为 1~2 句以确保全部填完；若已知还有未列出的 OVA/OAD/SP/特别篇也可补充）；7) 若包含 adaptations，请根据对应原作（轻小说/小说/漫画/游戏/影视剧）补全其 rangeText（如 "第1~6卷"、"第1~26话"、"第1~10章"、"序章~终章"、"Fate线" 或 "全篇/全章"），导入时会自动勾选对应卷目/章节；8) 不确定或查不到的字段请留空 ""，不要编造，也不要填「OVA第2期第1话」这类无意义占位词。',
    animeId: state.animeId || '',
    title: state.title || '',
    seriesName: state.seriesName || '',
    entryKind: state.entryKind || 'main',
    seriesPartLabel: state.seriesPartLabel || '',
    storyOrder: state.storyOrder.trim() === '' ? null : Number(state.storyOrder),
    storyTimelineDesc: state.storyTimelineDesc || '',
    spinoffAnchorNote: state.spinoffAnchorNote || '',
    isCompleted: state.isCompleted,
    completedYear: state.completedYear || '',
    completedMonth: state.completedMonth || '',
    startDate: state.startDate || '',
    regularAirTime: state.regularAirTime || '',
    cycle: Math.max(1, Number(state.cycle) || 7),
    startEp: startNo,
    totalEp: totalCount,
    voiceActors: [...(state.voiceActors || [])],
    links: [...(state.links || [])],
    ...(patchAdaptations.length > 0 ? { adaptations: patchAdaptations } : {}),
    episodes,
    extraEpisodes,
  };
}

export interface AnimePatchResult {
  patch: Partial<AnimeFormPatchState>;
  summary: string;
  changedCount: number;
}

function inferStartEpFromText(
  rawPatch: Record<string, unknown>,
  expectedTotalEp: number | null
): number | null {
  const titleText = [cleanStr(rawPatch.title), cleanStr(rawPatch.seriesPartLabel)]
    .filter(Boolean)
    .join(' ');
  const looksLikePart2 =
    /part\s*2|cour\s*2|2nd\s*cour|第\s*[2二]\s*(?:部分|季度|期|半)|下半|后半|续播/i.test(
      titleText
    );
  const texts = [
    cleanStr(rawPatch.storyTimelineDesc),
    cleanStr(rawPatch.seriesPartLabel),
    cleanStr(rawPatch.title),
  ].filter(Boolean);
  const rangeRe =
    /(?:总第|对应总?第?|合计第?|续接第?|接续第?|总计第?|第)\s*(\d{1,4})\s*[~～\-–—至到]\s*(?:第\s*)?(\d{1,4})\s*[集话話]/g;
  const fromRe = /(?:从第|自第|起始于第|起始集[：:\s]*第?)\s*(\d{1,4})\s*[集话話]/;

  for (const text of texts) {
    let m: RegExpExecArray | null;
    rangeRe.lastIndex = 0;
    const isDesc = text === cleanStr(rawPatch.storyTimelineDesc);
    if (isDesc && !looksLikePart2 && expectedTotalEp !== null) {
      let hasFromOneMatch = false;
      while ((m = rangeRe.exec(text)) !== null) {
        if (Number(m[1]) === 1 && Number(m[2]) - Number(m[1]) + 1 === expectedTotalEp) {
          hasFromOneMatch = true;
          break;
        }
      }
      if (hasFromOneMatch) continue;
      rangeRe.lastIndex = 0;
    }
    while ((m = rangeRe.exec(text)) !== null) {
      const s = Number(m[1]);
      const e = Number(m[2]);
      if (Number.isFinite(s) && Number.isFinite(e) && s >= 2 && e >= s && e <= 5000) {
        if (expectedTotalEp === null || e - s + 1 === expectedTotalEp) {
          return s;
        }
      }
    }
    const fm = text.match(fromRe);
    if (fm) {
      const s = Number(fm[1]);
      if (Number.isFinite(s) && s >= 2 && s <= 5000) {
        return s;
      }
    }
  }
  return null;
}

function resolveAnimeStartEpAndOffset(
  currStartRaw: unknown,
  currTotalRaw: unknown,
  rawPatch: Record<string, unknown>,
  allowDefaultOverride: boolean
): { nextStartEp: number; startEpChanged: boolean; epShiftOffset: number } {
  const currStartEp = Math.max(1, Math.floor(Number(currStartRaw) || 1));
  const rawTotal = Math.floor(Number(rawPatch.totalEp));
  const fallbackTotal = Math.floor(Number(currTotalRaw));
  const expectedTotal =
    Number.isFinite(rawTotal) && rawTotal >= 1 && rawTotal <= 500
      ? rawTotal
      : Number.isFinite(fallbackTotal) && fallbackTotal >= 1 && fallbackTotal <= 500
        ? fallbackTotal
        : null;

  const rawStartNum =
    rawPatch.startEp !== undefined && rawPatch.startEp !== null && rawPatch.startEp !== ''
      ? Math.floor(Number(rawPatch.startEp))
      : NaN;
  const explicitStart =
    Number.isFinite(rawStartNum) && rawStartNum >= 1 && rawStartNum <= 5000 ? rawStartNum : null;

  let minIncomingEpNo: number | null = null;
  if (Array.isArray(rawPatch.episodes)) {
    rawPatch.episodes.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const n = Math.floor(Number((entry as Record<string, unknown>).epNo));
      if (Number.isFinite(n) && n >= 1) {
        if (minIncomingEpNo === null || n < minIncomingEpNo) minIncomingEpNo = n;
      }
    });
  }

  let candidateStart: number | null = explicitStart;
  if (candidateStart === null || (candidateStart === 1 && currStartEp === 1)) {
    const inferred = inferStartEpFromText(rawPatch, expectedTotal);
    if (inferred !== null && inferred >= 2) {
      candidateStart = inferred;
    } else if (minIncomingEpNo !== null && minIncomingEpNo >= 2) {
      candidateStart = minIncomingEpNo;
    }
  }

  let nextStartEp = currStartEp;
  if (
    candidateStart !== null &&
    candidateStart !== currStartEp &&
    (allowDefaultOverride || (currStartEp === 1 && candidateStart > 1))
  ) {
    nextStartEp = candidateStart;
  }

  const startEpChanged = nextStartEp !== currStartEp;
  const epShiftOffset =
    nextStartEp > 1 && currStartEp === 1 && minIncomingEpNo === 1 ? nextStartEp - 1 : 0;

  return { nextStartEp, startEpChanged, epShiftOffset };
}

export function computeAnimeAiPatchMerge(
  curr: AnimeFormPatchState,
  rawPatch: Record<string, unknown>,
  options: { overwrite: boolean }
): AnimePatchResult {
  if (rawPatch._block && rawPatch._block !== 'anime_patch') {
    throw new Error('这不是「番剧编辑」的补全文件，请确认导入位置是否正确');
  }
  const overwrite = options.overwrite;
  let changedCount = 0;
  const out: Partial<AnimeFormPatchState> = {};

  const applyStr = <K extends keyof AnimeFormPatchState>(
    key: K,
    incoming: unknown,
    normalize?: (s: string) => string
  ) => {
    const raw = cleanStr(incoming);
    const inc = normalize ? normalize(raw) : raw;
    const cur = String(curr[key] || '').trim();
    if (!inc) return;
    if (!cur || (overwrite && inc !== cur)) {
      if (inc !== cur) {
        (out as Record<string, unknown>)[key] = inc;
        changedCount += 1;
      }
    }
  };

  applyStr('title', rawPatch.title);
  applyStr('seriesName', rawPatch.seriesName);
  applyStr('seriesPartLabel', rawPatch.seriesPartLabel);
  applyStr('storyTimelineDesc', rawPatch.storyTimelineDesc);
  applyStr('spinoffAnchorNote', rawPatch.spinoffAnchorNote);
  applyStr('startDate', rawPatch.startDate, cleanFullDate);
  applyStr('regularAirTime', rawPatch.regularAirTime, cleanTimeStr);
  applyStr('completedYear', rawPatch.completedYear, () => cleanScalarStr(rawPatch.completedYear));
  applyStr('completedMonth', rawPatch.completedMonth, () => cleanScalarStr(rawPatch.completedMonth));

  const allowDefaultOverride =
    overwrite ||
    isBlankAnimePatchState({
      animeId: curr.animeId,
      voiceActors: curr.voiceActors,
      episodes: curr.episodes,
      extraEpisodes: curr.extraEpisodes,
    });

  const incKind = cleanStr(rawPatch.entryKind);
  if (
    VALID_ENTRY_KINDS.has(incKind) &&
    incKind !== curr.entryKind &&
    (allowDefaultOverride || (curr.entryKind === 'main' && incKind === 'movie'))
  ) {
    out.entryKind = incKind as EntryKind;
    changedCount += 1;
  }

  if (rawPatch.storyOrder !== undefined && rawPatch.storyOrder !== null && rawPatch.storyOrder !== '') {
    const num = Number(rawPatch.storyOrder);
    if (Number.isFinite(num)) {
      const nextStr = String(num);
      if (!curr.storyOrder.trim() || (overwrite && curr.storyOrder.trim() !== nextStr)) {
        out.storyOrder = nextStr;
        changedCount += 1;
      }
    }
  }

  if (
    typeof rawPatch.isCompleted === 'boolean' &&
    rawPatch.isCompleted !== curr.isCompleted &&
    (allowDefaultOverride || (!curr.isCompleted && rawPatch.isCompleted))
  ) {
    out.isCompleted = rawPatch.isCompleted;
    changedCount += 1;
  }

  if (rawPatch.cycle !== undefined) {
    const num = Math.floor(Number(rawPatch.cycle));
    if (Number.isFinite(num) && num >= 1 && allowDefaultOverride && num !== curr.cycle) {
      out.cycle = num;
      changedCount += 1;
    }
  }

  if (rawPatch.totalEp !== undefined) {
    const num = Math.floor(Number(rawPatch.totalEp));
    if (
      Number.isFinite(num) &&
      num >= 1 &&
      num <= 500 &&
      num !== curr.totalEp &&
      (allowDefaultOverride ||
        ((incKind === 'movie' || (!incKind && curr.entryKind === 'movie')) && curr.totalEp === 12))
    ) {
      out.totalEp = num;
      changedCount += 1;
    }
  }

  const { nextStartEp, startEpChanged, epShiftOffset } = resolveAnimeStartEpAndOffset(
    curr.startEp,
    curr.totalEp,
    rawPatch,
    allowDefaultOverride
  );
  if (startEpChanged) {
    out.startEp = nextStartEp;
    changedCount += 1;
  }

  if (Array.isArray(rawPatch.voiceActors)) {
    const incVas = Array.from(
      new Set(rawPatch.voiceActors.map((x) => cleanStr(x)).filter(Boolean))
    );
    if (incVas.length > 0) {
      if (curr.voiceActors.length === 0) {
        out.voiceActors = incVas;
        changedCount += 1;
      } else if (overwrite) {
        if (JSON.stringify(curr.voiceActors) !== JSON.stringify(incVas)) {
          out.voiceActors = incVas;
          changedCount += 1;
        }
      } else {
        const seen = new Set(curr.voiceActors);
        const add = incVas.filter((v) => !seen.has(v));
        if (add.length > 0) {
          out.voiceActors = [...curr.voiceActors, ...add];
          changedCount += 1;
        }
      }
    }
  }

  if (Array.isArray(rawPatch.links)) {
    const incLinks = cleanPatchLinks(rawPatch.links);
    if (incLinks.length > 0) {
      if (curr.links.length === 0) {
        out.links = incLinks;
        changedCount += 1;
      } else if (overwrite) {
        if (JSON.stringify(curr.links) !== JSON.stringify(incLinks)) {
          out.links = incLinks;
          changedCount += 1;
        }
      } else {
        const seen = new Set(curr.links.map((l) => l.url.trim()));
        const add = incLinks.filter((l) => !seen.has(l.url.trim()));
        if (add.length > 0) {
          out.links = [...curr.links, ...add];
          changedCount += 1;
        }
      }
    }
  }

  // Merge episodes (never touch existing notes!)
  let epUpdated = 0;
  if (Array.isArray(rawPatch.episodes)) {
    const nextEps = (curr.episodes || []).map((ep) => ({
      ...ep,
      links: normalizeLinkList(ep),
      notes: Array.isArray(ep.notes) ? [...ep.notes] : [],
      ...(Array.isArray(ep.marks) && ep.marks.length > 0 ? { marks: [...ep.marks] } : {}),
      ...(Array.isArray(ep.markPoints) && ep.markPoints.length > 0
        ? { markPoints: ep.markPoints.map((p) => ({ ...p })) }
        : {}),
    }));
    const epIndex = new Map<number, number>();
    nextEps.forEach((ep, i) => epIndex.set(ep.epNo, i));

    rawPatch.episodes.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const rawEpNo = Math.floor(Number(obj.epNo));
      if (!Number.isFinite(rawEpNo) || rawEpNo < 1) return;
      const epNo = rawEpNo + epShiftOffset;
      const incTitle = cleanStr(obj.title);
      const incIntro = cleanStr(obj.intro);
      const incLinks = cleanPatchLinks(obj.links);
      if (!incTitle && !incIntro && incLinks.length === 0) return;

      const idx = epIndex.get(epNo);
      if (idx !== undefined) {
        const target = nextEps[idx];
        let changed = false;
        if (incTitle && (!target.title || (overwrite && target.title !== incTitle))) {
          target.title = incTitle;
          changed = true;
        }
        if (incIntro && (!target.intro || (overwrite && target.intro !== incIntro))) {
          target.intro = incIntro;
          changed = true;
        }
        if (incLinks.length > 0) {
          if (target.links.length === 0) {
            target.links = incLinks;
            changed = true;
          } else if (overwrite && JSON.stringify(target.links) !== JSON.stringify(incLinks)) {
            target.links = incLinks;
            changed = true;
          } else if (!overwrite) {
            const seen = new Set(target.links.map((l) => l.url.trim()));
            const add = incLinks.filter((l) => !seen.has(l.url.trim()));
            if (add.length > 0) {
              target.links = [...target.links, ...add];
              changed = true;
            }
          }
        }
        if (changed) {
          epUpdated += 1;
          changedCount += 1;
        }
      } else {
        nextEps.push({
          epNo,
          title: incTitle,
          intro: incIntro,
          links: incLinks,
          notes: [],
        });
        epIndex.set(epNo, nextEps.length - 1);
        epUpdated += 1;
        changedCount += 1;
      }
    });

    if (epUpdated > 0) {
      const prunedEps =
        startEpChanged && Math.max(1, Math.floor(Number(curr.startEp) || 1)) === 1 && nextStartEp > 1
          ? nextEps.filter((ep) => {
              if (ep.epNo >= nextStartEp) return true;
              const hasContent =
                Boolean((ep.title || '').trim()) ||
                Boolean((ep.intro || '').trim()) ||
                (Array.isArray(ep.links) && ep.links.length > 0) ||
                (Array.isArray(ep.notes) && ep.notes.length > 0) ||
                (Array.isArray(ep.marks) && ep.marks.length > 0) ||
                (Array.isArray(ep.markPoints) && ep.markPoints.length > 0) ||
                Boolean((ep.markNote || '').trim());
              return hasContent;
            })
          : nextEps;
      prunedEps.sort((a, b) => a.epNo - b.epNo);
      out.episodes = prunedEps;
    }
  }

  // Merge main adaptations & auto-tick matching volumes from local SeriesSource entries
  let autoPickedVolCount = 0;
  let adaptUpdated = 0;
  const effectiveSeriesName = (typeof out.seriesName === 'string' ? out.seriesName : curr.seriesName) || '';
  const effectiveTitle = (typeof out.title === 'string' ? out.title : curr.title) || '';
  const nextAdaptations: AdaptationItem[] = (curr.adaptations || []).map((ad) => ({
    ...ad,
    ...(Array.isArray(ad.adaptedVolumeIds) ? { adaptedVolumeIds: [...ad.adaptedVolumeIds] } : {}),
    ...(Array.isArray(ad.adaptedVolumes) ? { adaptedVolumes: [...ad.adaptedVolumes] } : {}),
  }));

  if (Array.isArray(rawPatch.adaptations) && Array.isArray(curr.seriesSources) && curr.seriesSources.length > 0) {
    const normTitleKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
    const normBaseTitleKey = (s: string) =>
      normTitleKey(
        s.replace(
          /\s*[（(][^）)]*(?:游戏|轻小说|小说|漫画|原作|视觉小说|galgame|gal|adv|pc|psp|ps\d|ns|switch|steam|动画|剧场版|漫画版|小说版|游戏版|web版|文库版)[^）)]*[）)]\s*$/gi,
          ''
        )
      );
    const sameSeriesSources = findMatchingSeriesSources(
      curr.seriesSources,
      effectiveSeriesName,
      effectiveTitle
    );
    const isMatchedDiscontinuous = (matched: Array<{ kind: VolKind; label: string }>): boolean => {
      const byKind = new Map<VolKind, number[]>();
      matched.forEach((en) => {
        const num = Number(en.label.match(/\d+(?:\.\d+)?/)?.[0] || 0);
        if (!Number.isFinite(num) || num <= 0) return;
        const arr = byKind.get(en.kind) || [];
        arr.push(num);
        byKind.set(en.kind, arr);
      });
      for (const nums of byKind.values()) {
        nums.sort((a, b) => a - b);
        for (let i = 1; i < nums.length; i++) {
          if (Math.floor(nums[i]) - Math.floor(nums[i - 1]) > 1) return true;
        }
      }
      return false;
    };
    const matchSourceObj = (
      incSourceId: string,
      incTitle: string,
      incType: string
    ): SeriesSource | undefined => {
      if (incSourceId) {
        const byId = curr.seriesSources!.find((s) => s.id === incSourceId);
        if (byId) return byId;
      }
      if (incTitle) {
        const key = normTitleKey(incTitle);
        const byTitle = curr.seriesSources!.find((s) => normTitleKey(s.title) === key);
        if (byTitle) return byTitle;
        const baseKey = normBaseTitleKey(incTitle);
        if (baseKey) {
          const pool = [
            ...sameSeriesSources.filter((s) => normBaseTitleKey(s.title) === baseKey),
            ...curr.seriesSources!.filter(
              (s) =>
                !sameSeriesSources.some((ss) => ss.id === s.id) &&
                normBaseTitleKey(s.title) === baseKey
            ),
          ];
          if (incType) {
            const typedMatch = pool.find((s) => s.type === incType);
            if (typedMatch) return typedMatch;
          } else if (pool.length === 1) {
            return pool[0];
          }
          if (!incType && pool.length > 0) return pool[0];
        }
      }
      if (incType && sameSeriesSources.length > 0) {
        const byType = sameSeriesSources.filter((s) => s.type === incType);
        if (byType.length === 1) return byType[0];
      }
      if (!incType && sameSeriesSources.length === 1) {
        return sameSeriesSources[0];
      }
      return undefined;
    };
    rawPatch.adaptations.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const incSourceId = cleanStr(obj.sourceId);
      const incTitle = cleanStr(obj.sourceTitle);
      const incType = cleanStr(obj.sourceType);
      const incRange = cleanStr(obj.rangeText);
      if (!incRange && !incSourceId && !incTitle) return;

      let adIdx = incSourceId
        ? nextAdaptations.findIndex((a) => a.sourceId === incSourceId)
        : -1;
      if (adIdx === -1 && incTitle) {
        adIdx = nextAdaptations.findIndex(
          (a) => normTitleKey(a.sourceTitle) === normTitleKey(incTitle)
        );
      }
      if (adIdx === -1 && incTitle) {
        const baseKey = normBaseTitleKey(incTitle);
        if (baseKey) {
          const baseHits = nextAdaptations
            .map((a, i) => ({ a, i }))
            .filter(({ a }) => normBaseTitleKey(a.sourceTitle) === baseKey);
          if (incType) {
            const typedHit = baseHits.find(({ a }) => a.sourceType === incType);
            if (typedHit) adIdx = typedHit.i;
          } else if (baseHits.length === 1) {
            adIdx = baseHits[0].i;
          }
        }
      }
      if (adIdx === -1 && incType) {
        const matchingByType = nextAdaptations
          .map((a, i) => ({ a, i }))
          .filter(({ a }) => a.sourceType === incType);
        if (matchingByType.length === 1) {
          adIdx = matchingByType[0].i;
        }
      }

      if (adIdx !== -1) {
        const targetAd = nextAdaptations[adIdx];
        const srcObj = curr.seriesSources!.find((s) => s.id === targetAd.sourceId);
        let changed = false;
        const hasExistingPicked = hasPickedAdaptVolumes(targetAd);
        const hasExistingRange = Boolean(targetAd.rangeText?.trim()) || hasExistingPicked;
        if (incRange && (!hasExistingRange || (overwrite && targetAd.rangeText !== incRange))) {
          targetAd.rangeText = incRange;
          changed = true;
        }
        const effectiveRange = targetAd.rangeText?.trim() || incRange;
        if (srcObj && effectiveRange && (!hasExistingPicked || (overwrite && Boolean(incRange)))) {
          const pickRes = matchVolEntriesFromRangeText(getVolEntries(srcObj), effectiveRange);
          if (pickRes.matched.length > 0) {
            targetAd.adaptedVolumeIds = pickRes.adaptedVolumeIds;
            targetAd.adaptedVolumes = pickRes.adaptedVolumes;
            targetAd.isDiscontinuous = isMatchedDiscontinuous(pickRes.matched);
            if (!targetAd.rangeText?.trim()) {
              targetAd.rangeText = buildRangeTextFromPicked(pickRes.matched);
            }
            autoPickedVolCount += pickRes.matched.length;
            changed = true;
          }
        }
        if (changed) {
          adaptUpdated += 1;
          changedCount += 1;
        }
      } else if (incRange) {
        const srcObj = matchSourceObj(incSourceId, incTitle, incType);
        if (!srcObj) return;
        const existingIdx = nextAdaptations.findIndex((a) => a.sourceId === srcObj.id);
        const pickRes = matchVolEntriesFromRangeText(getVolEntries(srcObj), incRange);
        if (existingIdx !== -1) {
          const targetAd = nextAdaptations[existingIdx];
          const hasExistingPicked = hasPickedAdaptVolumes(targetAd);
          const hasExistingRange = Boolean(targetAd.rangeText?.trim()) || hasExistingPicked;
          let updatedExisting = false;
          if (incRange && (!hasExistingRange || (overwrite && targetAd.rangeText !== incRange))) {
            targetAd.rangeText = incRange || buildRangeTextFromPicked(pickRes.matched);
            updatedExisting = true;
          }
          if (pickRes.matched.length > 0 && (!hasExistingPicked || overwrite)) {
            targetAd.adaptedVolumeIds = pickRes.adaptedVolumeIds;
            targetAd.adaptedVolumes = pickRes.adaptedVolumes;
            targetAd.isDiscontinuous = isMatchedDiscontinuous(pickRes.matched);
            autoPickedVolCount += pickRes.matched.length;
            updatedExisting = true;
          }
          if (!updatedExisting) return;
        } else {
          const defaultUnit =
            SOURCE_TYPES.find((x) => x.value === srcObj.type)?.unit || '卷';
          nextAdaptations.push({
            sourceId: srcObj.id,
            sourceType: srcObj.type || '轻小说',
            sourceTitle: srcObj.title || '',
            unit: srcObj.unit || defaultUnit,
            rangeText: incRange || buildRangeTextFromPicked(pickRes.matched),
            isDiscontinuous: isMatchedDiscontinuous(pickRes.matched),
            note: '',
            ...(pickRes.matched.length > 0
              ? {
                  adaptedVolumeIds: pickRes.adaptedVolumeIds,
                  adaptedVolumes: pickRes.adaptedVolumes,
                }
              : { adaptedVolumes: [] }),
          });
          if (pickRes.matched.length > 0) {
            autoPickedVolCount += pickRes.matched.length;
          }
        }
        adaptUpdated += 1;
        changedCount += 1;
      }
    });
    if (adaptUpdated > 0) {
      out.adaptations = nextAdaptations;
    }
  }

  // Merge extraEpisodes by matching (type + epNo) or position without touching watched/notes
  let extraUpdated = 0;
  let extraDetailUpdated = 0;
  if (Array.isArray(rawPatch.extraEpisodes)) {
    const nextExtras = (curr.extraEpisodes || []).map((ex) => {
      const clonedDetails: Record<
        number,
        {
          title: string;
          intro: string;
          links: LinkItem[];
          notes: string[];
          marks?: Array<'key' | 'favorite'>;
          markNote?: string;
          markPoints?: Array<{ id: string; kind: 'key' | 'favorite'; time: string; desc: string }>;
        }
      > = {};
      if (ex.episodeDetails && typeof ex.episodeDetails === 'object') {
        Object.entries(ex.episodeDetails).forEach(([k, v]) => {
          const num = Number(k);
          if (!Number.isFinite(num) || !v || typeof v !== 'object') return;
          clonedDetails[num] = {
            title: typeof v.title === 'string' ? v.title : '',
            intro: typeof v.intro === 'string' ? v.intro : '',
            links: normalizeLinkList(v),
            notes: Array.isArray(v.notes) ? [...v.notes] : [],
            ...(Array.isArray(v.marks) && v.marks.length > 0 ? { marks: [...v.marks] } : {}),
            ...(typeof v.markNote === 'string' && v.markNote.trim() ? { markNote: v.markNote } : {}),
            ...(Array.isArray(v.markPoints) && v.markPoints.length > 0
              ? { markPoints: v.markPoints.map((p) => ({ ...p })) }
              : {}),
          };
        });
      }
      return {
        ...ex,
        links: normalizeLinkList(ex),
        notes: Array.isArray(ex.notes) ? [...ex.notes] : [],
        ...(Array.isArray(ex.adaptedVolumeIds) ? { adaptedVolumeIds: [...ex.adaptedVolumeIds] } : {}),
        ...(Array.isArray(ex.adaptedVolumes) ? { adaptedVolumes: [...ex.adaptedVolumes] } : {}),
        episodeDetails: clonedDetails,
      };
    });

    const mergeExtraDetailsInto = (
      detailsObj: Record<
        number,
        {
          title: string;
          intro: string;
          links: LinkItem[];
          notes: string[];
          marks?: Array<'key' | 'favorite'>;
          markNote?: string;
          markPoints?: Array<{ id: string; kind: 'key' | 'favorite'; time: string; desc: string }>;
        }
      >,
      rawDetails: unknown,
      isNewExtra: boolean
    ): boolean => {
      if (!Array.isArray(rawDetails)) return false;
      let anyChanged = false;
      rawDetails.forEach((dEntry) => {
        if (!dEntry || typeof dEntry !== 'object') return;
        const dObj = dEntry as Record<string, unknown>;
        const dNo = Math.floor(Number(dObj.epNo));
        if (!Number.isFinite(dNo) || dNo < 1 || dNo > 100) return;
        // Internal extraEpisodes.episodeDetails is keyed by 0-based subIdx
        const subIdx = dNo - 1;
        const dTitle = cleanStr(dObj.title);
        const dIntro = cleanStr(dObj.intro);
        const dLinks = cleanPatchLinks(dObj.links);
        if (!dTitle && !dIntro && dLinks.length === 0) return;

        const existing = detailsObj[subIdx];
        if (existing) {
          let rowChanged = false;
          if (dTitle && (!existing.title || (overwrite && existing.title !== dTitle))) {
            existing.title = dTitle;
            rowChanged = true;
          }
          if (dIntro && (!existing.intro || (overwrite && existing.intro !== dIntro))) {
            existing.intro = dIntro;
            rowChanged = true;
          }
          if (dLinks.length > 0) {
            if (existing.links.length === 0) {
              existing.links = dLinks;
              rowChanged = true;
            } else if (overwrite && JSON.stringify(existing.links) !== JSON.stringify(dLinks)) {
              existing.links = dLinks;
              rowChanged = true;
            } else if (!overwrite) {
              const seen = new Set(existing.links.map((l) => l.url.trim()));
              const add = dLinks.filter((l) => !seen.has(l.url.trim()));
              if (add.length > 0) {
                existing.links = [...existing.links, ...add];
                rowChanged = true;
              }
            }
          }
          if (rowChanged) {
            anyChanged = true;
            extraDetailUpdated += 1;
          }
        } else {
          detailsObj[subIdx] = {
            title: dTitle,
            intro: dIntro,
            links: dLinks,
            notes: [],
          };
          anyChanged = true;
          if (!isNewExtra || dTitle || dIntro || dLinks.length > 0) {
            extraDetailUpdated += 1;
          }
        }
      });
      return anyChanged;
    };

    const normKey = (s: string) => s.trim().toLowerCase();
    const normEpNoKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
    const matchedIndices = new Set<number>();

    rawPatch.extraEpisodes.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const incType = cleanStr(obj.type) || 'OVA';
      const incEpNo = cleanStr(obj.epNo);
      const incTitle = cleanStr(obj.title);
      const incDate = cleanOptionalDate(obj.airDate);
      const incRange = cleanStr(obj.adaptRange);
      const incCount = Math.max(1, Math.floor(Number(obj.count) || 1));
      const incLinks = cleanPatchLinks(obj.links);

      // Pass 1: exact match on (type + epNo), ignoring case & spaces
      let matchIdx = incEpNo
        ? nextExtras.findIndex(
            (ex, i) =>
              !matchedIndices.has(i) &&
              Boolean(ex.epNo?.trim()) &&
              normKey(ex.type) === normKey(incType) &&
              normEpNoKey(ex.epNo) === normEpNoKey(incEpNo)
          )
        : -1;
      // Pass 2: positional fallback when incoming or existing epNo is blank
      if (matchIdx === -1 && idx < nextExtras.length && !matchedIndices.has(idx)) {
        const atPos = nextExtras[idx];
        if (!incEpNo || (!atPos.epNo?.trim() && normKey(atPos.type) === normKey(incType))) {
          matchIdx = idx;
        }
      }

      if (matchIdx !== -1) {
        matchedIndices.add(matchIdx);
        const target = nextExtras[matchIdx];
        let changed = false;
        if (incEpNo && !target.epNo?.trim()) {
          target.epNo = incEpNo;
          changed = true;
        }
        if (incTitle && (!target.title || (overwrite && target.title !== incTitle))) {
          target.title = incTitle;
          changed = true;
        }
        if (incDate && (!target.airDate || (overwrite && target.airDate !== incDate))) {
          target.airDate = incDate;
          changed = true;
        }
        const hasExistingPicked = hasPickedAdaptVolumes(target);
        const hasExistingAdapt = Boolean(target.adaptRange?.trim()) || hasExistingPicked;
        if (incRange && (!hasExistingAdapt || (overwrite && target.adaptRange !== incRange))) {
          target.adaptRange = incRange;
          changed = true;
        }
        const effectiveRange = target.adaptRange?.trim() || incRange;
        if (
          effectiveRange &&
          (!hasExistingPicked || (overwrite && Boolean(incRange))) &&
          Array.isArray(curr.seriesSources) &&
          curr.seriesSources.length > 0
        ) {
          const targetSource = resolveBestAdaptSource(curr.seriesSources, {
            explicitSourceId: target.adaptSourceId,
            seriesName: effectiveSeriesName,
            title: effectiveTitle,
            existingAdaptations: nextAdaptations,
            rangeText: effectiveRange,
          });
          if (targetSource) {
            const pickRes = matchVolEntriesFromRangeText(
              getVolEntries(targetSource),
              effectiveRange
            );
            if (pickRes.matched.length > 0) {
              target.adaptSourceId = targetSource.id;
              target.adaptedVolumeIds = pickRes.adaptedVolumeIds;
              target.adaptedVolumes = pickRes.adaptedVolumes;
              autoPickedVolCount += pickRes.matched.length;
              changed = true;
            }
          }
        }
        if (incLinks.length > 0) {
          if ((target.links || []).length === 0) {
            target.links = incLinks;
            changed = true;
          } else if (overwrite && JSON.stringify(target.links) !== JSON.stringify(incLinks)) {
            target.links = incLinks;
            changed = true;
          } else if (!overwrite) {
            const seen = new Set((target.links || []).map((l) => l.url.trim()));
            const add = incLinks.filter((l) => !seen.has(l.url.trim()));
            if (add.length > 0) {
              target.links = [...(target.links || []), ...add];
              changed = true;
            }
          }
        }
        if (mergeExtraDetailsInto(target.episodeDetails, obj.episodeDetails, false)) {
          const maxDetailNo = Math.min(
            100,
            Object.keys(target.episodeDetails).reduce((mx, k) => Math.max(mx, Number(k) + 1), 0)
          );
          if (maxDetailNo > (Number(target.count) || 1)) {
            target.count = maxDetailNo;
          }
          changed = true;
        }
        if (changed) {
          extraUpdated += 1;
          changedCount += 1;
        }
      } else if (
        !isMovieLikeNewExtra(incType, incEpNo, incTitle) &&
        (incEpNo ||
          incTitle ||
          incDate ||
          incLinks.length > 0 ||
          (Array.isArray(obj.episodeDetails) && obj.episodeDetails.length > 0))
      ) {
        const detailsObj: Record<number, { title: string; intro: string; links: LinkItem[]; notes: string[] }> = {};
        mergeExtraDetailsInto(detailsObj, obj.episodeDetails, true);
        const maxDetailIdx = Object.keys(detailsObj).reduce((mx, k) => Math.max(mx, Number(k) + 1), 0);
        const newCount = Math.max(incCount, Math.min(100, maxDetailIdx));
        let newAdaptSourceId: string | undefined;
        let newAdaptedVolumeIds: string[] | undefined;
        let newAdaptedVolumes: number[] | undefined;
        if (
          incRange &&
          Array.isArray(curr.seriesSources) &&
          curr.seriesSources.length > 0
        ) {
          const targetSource = resolveBestAdaptSource(curr.seriesSources, {
            seriesName: effectiveSeriesName,
            title: effectiveTitle,
            existingAdaptations: nextAdaptations,
            rangeText: incRange,
          });
          if (targetSource) {
            const pickRes = matchVolEntriesFromRangeText(
              getVolEntries(targetSource),
              incRange
            );
            if (pickRes.matched.length > 0) {
              newAdaptSourceId = targetSource.id;
              newAdaptedVolumeIds = pickRes.adaptedVolumeIds;
              newAdaptedVolumes = pickRes.adaptedVolumes;
              autoPickedVolCount += pickRes.matched.length;
            }
          }
        }
        const newIdx = nextExtras.push({
          type: incType,
          epNo: incEpNo || incType,
          title: incTitle,
          airDate: incDate,
          count: newCount,
          watched: 0,
          adaptRange: incRange,
          ...(newAdaptSourceId ? { adaptSourceId: newAdaptSourceId } : {}),
          ...(newAdaptedVolumeIds !== undefined ? { adaptedVolumeIds: newAdaptedVolumeIds } : {}),
          ...(newAdaptedVolumes !== undefined ? { adaptedVolumes: newAdaptedVolumes } : {}),
          links: incLinks,
          notes: [],
          episodeDetails: detailsObj,
        }) - 1;
        matchedIndices.add(newIdx);
        extraUpdated += 1;
        changedCount += 1;
      }
    });
    if (extraUpdated > 0) {
      out.extraEpisodes = nextExtras;
    }
  }

  if (changedCount === 0) {
    return { patch: out, summary: '未检测到可补充的新内容（已填字段已保留）', changedCount: 0 };
  }
  const bits: string[] = [];
  if (epUpdated > 0) bits.push(`分集 ${epUpdated} 集`);
  if (extraUpdated > 0) {
    bits.push(
      extraDetailUpdated > 0
        ? `特典 ${extraUpdated} 条（含 ${extraDetailUpdated} 集详情）`
        : `特典 ${extraUpdated} 条`
    );
  }
  if (autoPickedVolCount > 0) {
    bits.push(`自动勾选 ${autoPickedVolCount} 卷`);
  }
  return {
    patch: out,
    summary:
      bits.length > 0
        ? `已补全 ${changedCount} 项（含 ${bits.join('、')}），请核对后点击底部保存`
        : `已补全 ${changedCount} 项基础信息，请核对后点击底部保存`,
    changedCount,
  };
}

export type AiPatchChangeKind = 'add' | 'replace' | 'append';

export interface AiPatchFieldDiff {
  label: string;
  kind: AiPatchChangeKind;
  oldValue?: string;
  newValue: string;
}

export interface AiPatchEpisodeDiff {
  epNo: number;
  isNew?: boolean;
  fields: AiPatchFieldDiff[];
}

export interface AiPatchExtraDiff {
  type: string;
  epNo: string;
  label: string;
  isNew: boolean;
  newCount?: number;
  fields: AiPatchFieldDiff[];
  details: AiPatchEpisodeDiff[];
  skippedDetailCount?: number;
}

export interface AiPatchVolumeDiff {
  kind: VolKind;
  volNo: number;
  isNew: boolean;
  fields: AiPatchFieldDiff[];
}

export interface AiPatchRelatedSourceDiff {
  index: number;
  title: string;
  subSeries: string;
  seriesName: string;
  type: string;
  status: string;
  unit: string;
  total: number;
  note: string;
  links: LinkItem[];
  volumesCount: number;
  alreadyExists: boolean;
  existingTitle?: string;
  existingSubSeries?: string;
}

export interface AiPatchPreview {
  block: 'anime_patch' | 'series_source_patch' | 'unknown';
  totalChanges: number;
  basicFields: AiPatchFieldDiff[];
  episodes: AiPatchEpisodeDiff[];
  extras: AiPatchExtraDiff[];
  extraDetailCount: number;
  volumes: AiPatchVolumeDiff[];
  relatedSources?: AiPatchRelatedSourceDiff[];
  unit?: string;
  skippedDetailCount?: number;
  skippedEpCount?: number;
  skippedVolCount?: number;
  error?: string;
}

const ENTRY_KIND_LABELS: Record<string, string> = {
  main: '正传',
  spinoff: '外传/衍生',
  sub_spinoff: '二级衍生',
  movie: '剧场版',
};

function formatLinksShort(links: LinkItem[]): string {
  return links.map((l) => (l.label ? `${l.label} (${l.url})` : l.url)).join('、');
}

function diffStrField(
  label: string,
  curRaw: string | undefined,
  incRaw: unknown,
  overwrite: boolean,
  normalize?: (s: string) => string
): AiPatchFieldDiff | null {
  const cur = (curRaw || '').trim();
  const baseInc = cleanStr(incRaw);
  const inc = normalize ? normalize(baseInc) : baseInc;
  if (!inc) return null;
  if (!cur) return { label, kind: 'add', newValue: inc };
  if (overwrite && inc !== cur) return { label, kind: 'replace', oldValue: cur, newValue: inc };
  return null;
}

function diffLinksField(
  label: string,
  curRaw: LinkItem[] | undefined,
  incRaw: unknown,
  overwrite: boolean
): AiPatchFieldDiff | null {
  const cur = Array.isArray(curRaw) ? curRaw : [];
  const inc = cleanPatchLinks(incRaw);
  if (inc.length === 0) return null;
  if (cur.length === 0) {
    return { label, kind: 'add', newValue: formatLinksShort(inc) };
  }
  if (overwrite) {
    if (JSON.stringify(cur) === JSON.stringify(inc)) return null;
    return {
      label,
      kind: 'replace',
      oldValue: formatLinksShort(cur),
      newValue: formatLinksShort(inc),
    };
  }
  const seen = new Set(cur.map((l) => l.url.trim()));
  const extras = inc.filter((l) => !seen.has(l.url.trim()));
  if (extras.length === 0) return null;
  return { label, kind: 'append', newValue: formatLinksShort(extras) };
}

function diffStringArrayField(
  label: string,
  curRaw: string[] | undefined,
  incRaw: unknown,
  overwrite: boolean
): AiPatchFieldDiff | null {
  if (!Array.isArray(incRaw)) return null;
  const cur = Array.isArray(curRaw) ? curRaw : [];
  const inc = Array.from(new Set(incRaw.map((x) => cleanStr(x)).filter(Boolean)));
  if (inc.length === 0) return null;
  if (cur.length === 0) return { label, kind: 'add', newValue: inc.join('、') };
  if (overwrite) {
    if (JSON.stringify(cur) === JSON.stringify(inc)) return null;
    return {
      label,
      kind: 'replace',
      oldValue: cur.join('、'),
      newValue: inc.join('、'),
    };
  }
  const seen = new Set(cur);
  const add = inc.filter((v) => !seen.has(v));
  if (add.length === 0) return null;
  return { label, kind: 'append', newValue: add.join('、') };
}

/**
 * 基于模板与 AI 返回结果生成直观的变更预览，不改动任何数据。
 */
export function buildAiPatchPreview(
  templateData: unknown,
  rawPatch: Record<string, unknown>,
  options: { overwrite: boolean; existingSources?: ReadonlyArray<SeriesSource> }
): AiPatchPreview {
  const tpl = templateData && typeof templateData === 'object' ? (templateData as Record<string, unknown>) : {};
  const tplBlock = tpl._block;
  const patchBlock = rawPatch._block;
  const overwrite = options.overwrite;

  if (tplBlock === 'series_source_patch') {
    if (patchBlock && patchBlock !== 'series_source_patch') {
      return {
        block: 'unknown',
        totalChanges: 0,
        basicFields: [],
        episodes: [],
        extras: [],
        extraDetailCount: 0,
        volumes: [],
        error: '这不是「系列原作书架」的补全文件，请确认导入位置是否正确',
      };
    }
    const basicFields: AiPatchFieldDiff[] = [];
    const pushBasic = (d: AiPatchFieldDiff | null) => {
      if (d) basicFields.push(d);
    };
    const tplVols = Array.isArray(tpl.volumes) ? (tpl.volumes as SourceAiPatchVolume[]) : [];
    const hasPopulatedExistingVols = hasPopulatedSourceVolumes(tplVols);
    const currType = cleanStr(tpl.type);
    const incType = normalizeSourceType(rawPatch.type) || cleanStr(rawPatch.type);
    const allowTypeUpdate = overwrite || !currType || !hasPopulatedExistingVols;

    pushBasic(diffStrField('作品标题', tpl.title as string, rawPatch.title, overwrite));
    pushBasic(diffStrField('所属系列', tpl.seriesName as string, rawPatch.seriesName, overwrite));
    pushBasic(diffStrField('原作类型', currType, incType, allowTypeUpdate));
    const currStatus = cleanStr(tpl.status);
    const allowStatusUpdate = overwrite || (currStatus === '连载中' && cleanStr(rawPatch.status) === '已完结');
    pushBasic(diffStrField('连载状态', tpl.status as string, rawPatch.status, allowStatusUpdate));
    const currUnit = cleanStr(tpl.unit);
    const detectedUnit = resolveSourceUnitFromPatch(rawPatch, currUnit || '卷');
    const allowUnitUpdate = overwrite || !currUnit || !hasPopulatedExistingVols;
    const unitChanged = Boolean(detectedUnit && allowUnitUpdate && detectedUnit !== currUnit);
    const unitLabel = (allowUnitUpdate && detectedUnit ? detectedUnit : currUnit) || detectedUnit || '卷';
    const currUnitLabel = currUnit || unitLabel;
    const isChapterUnit = unitLabel === '话' || unitLabel === '章';
    const volNameLabel = `${unitLabel}名`;
    const volDateLabel = isChapterUnit ? '发布日' : '发售日';
    const startUnitLabel = `起始${unitLabel}号`;

    pushBasic(diffStrField('计量单位', currUnit, allowUnitUpdate ? detectedUnit : rawPatch.unit, allowUnitUpdate));
    if (rawPatch.startVol !== undefined && rawPatch.startVol !== null && rawPatch.startVol !== '') {
      const parsedStart = Math.floor(Number(rawPatch.startVol));
      const currStart = Math.max(1, Math.floor(Number(tpl.startVol) || 1));
      if (Number.isFinite(parsedStart) && parsedStart >= 1) {
        if (currStart === 1 && parsedStart > 1) {
          basicFields.push({ label: startUnitLabel, kind: 'add', newValue: `第 ${parsedStart} ${unitLabel}` });
        } else if (overwrite && parsedStart !== currStart) {
          basicFields.push({
            label: startUnitLabel,
            kind: 'replace',
            oldValue: `第 ${currStart} ${currUnitLabel}`,
            newValue: `第 ${parsedStart} ${unitLabel}`,
          });
        }
      }
    }
    pushBasic(diffStrField('作品简介', tpl.note as string, rawPatch.note, overwrite));
    pushBasic(diffLinksField('相关链接', tpl.links as LinkItem[], rawPatch.links, overwrite));

    const kindBuckets = new Map<string, SourceAiPatchVolume[]>();
    tplVols.forEach((v) => {
      const k = VALID_VOL_KINDS.has(v.kind) ? v.kind : '正卷';
      if (!kindBuckets.has(k)) kindBuckets.set(k, []);
      kindBuckets.get(k)!.push(v);
    });

    const volumes: AiPatchVolumeDiff[] = [];
    let addedMainVolCount = 0;
    let highestTargetMainVolNo = 0;
    let skippedVolCount = 0;
    if (Array.isArray(rawPatch.volumes)) {
      const seenByKind = new Map<string, number>();
      const virtualAdded = new Map<string, number>();
      const addedPreviewMap = new Map<string, AiPatchVolumeDiff>();
      rawPatch.volumes.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const ev = entry as Record<string, unknown>;
        const kind: VolKind = VALID_VOL_KINDS.has(cleanStr(ev.kind))
          ? (cleanStr(ev.kind) as VolKind)
          : '正卷';
        const fallbackIdx = seenByKind.get(kind) || 0;
        seenByKind.set(kind, fallbackIdx + 1);
        const bucket = kindBuckets.get(kind) || [];
        const volNoRaw = Number(ev.volNo);
        const targetPos =
          Number.isFinite(volNoRaw) && volNoRaw >= 1
            ? Math.floor(volNoRaw) - 1
            : fallbackIdx;
        const displayVolNo = targetPos + 1;

        if (targetPos >= 0 && targetPos < bucket.length) {
          const cur = bucket[targetPos];
          const fields: AiPatchFieldDiff[] = [];
          const push = (d: AiPatchFieldDiff | null) => {
            if (d) fields.push(d);
          };
          push(diffStrField(volNameLabel, cur.name, ev.name, overwrite));
          push(diffStrField(volDateLabel, cur.date, ev.date, overwrite, cleanOptionalDate));
          push(diffStrField('简介', cur.intro, ev.intro, overwrite));
          push(diffLinksField('链接', cur.links, ev.links, overwrite));
          if (fields.length > 0) {
            volumes.push({ kind, volNo: displayVolNo, isNew: false, fields });
            if (kind === '正卷') {
              highestTargetMainVolNo = Math.max(highestTargetMainVolNo, displayVolNo);
            }
          } else if (!overwrite) {
            const wouldReplace =
              Boolean(diffStrField(volNameLabel, cur.name, ev.name, true)) ||
              Boolean(diffStrField(volDateLabel, cur.date, ev.date, true, cleanOptionalDate)) ||
              Boolean(diffStrField('简介', cur.intro, ev.intro, true)) ||
              Boolean(diffLinksField('链接', cur.links, ev.links, true));
            if (wouldReplace) skippedVolCount += 1;
          }
        } else {
          const fields: AiPatchFieldDiff[] = [];
          const push = (d: AiPatchFieldDiff | null) => {
            if (d) fields.push(d);
          };
          push(diffStrField(volNameLabel, '', ev.name, true));
          push(diffStrField(volDateLabel, '', ev.date, true, cleanOptionalDate));
          push(diffStrField('简介', '', ev.intro, true));
          push(diffLinksField('链接', [], ev.links, true));
          if (fields.length > 0) {
            const dedupeKey = `${kind}::${displayVolNo}`;
            const existingNew = addedPreviewMap.get(dedupeKey);
            if (existingNew) {
              fields.forEach((f) => {
                const idx = existingNew.fields.findIndex((ef) => ef.label === f.label);
                if (idx >= 0) existingNew.fields[idx] = f;
                else existingNew.fields.push(f);
              });
              return;
            }
            const addedSoFar = (virtualAdded.get(kind) || 0) + 1;
            virtualAdded.set(kind, addedSoFar);
            const shownNo =
              targetPos >= bucket.length && targetPos < 300 && targetPos - bucket.length <= 100
                ? displayVolNo
                : bucket.length + addedSoFar;
            if (kind === '正卷') {
              addedMainVolCount += 1;
              highestTargetMainVolNo = Math.max(highestTargetMainVolNo, shownNo);
            }
            const newItem: AiPatchVolumeDiff = { kind, volNo: shownNo, isNew: true, fields };
            addedPreviewMap.set(dedupeKey, newItem);
            volumes.push(newItem);
          }
        }
      });
    }

    const currMainTotal = Math.max(0, Math.floor(Number(tpl.total) || 0));
    const existingMainBucket = kindBuckets.get('正卷') || [];
    const nonEmptyExistingMain = existingMainBucket.reduce(
      (maxNo, v, i) =>
        v.name?.trim() || v.date?.trim() || v.intro?.trim() || (v.links && v.links.length > 0)
          ? i + 1
          : maxNo,
      0
    );
    const effectiveExistingMainCount =
      unitChanged && !hasPopulatedExistingVols ? nonEmptyExistingMain : existingMainBucket.length;
    const resultingMainVolCount = Math.max(
      effectiveExistingMainCount + addedMainVolCount,
      highestTargetMainVolNo
    );
    const minShrinkMainTotal = Math.max(nonEmptyExistingMain, highestTargetMainVolNo);
    let nextMainTotal =
      unitChanged && !hasPopulatedExistingVols
        ? Math.max(minShrinkMainTotal, addedMainVolCount)
        : Math.max(currMainTotal, resultingMainVolCount);
    if (rawPatch.total !== undefined && rawPatch.total !== null && rawPatch.total !== '') {
      const parsedTotal = Math.floor(Number(rawPatch.total));
      if (Number.isFinite(parsedTotal) && parsedTotal >= 1 && parsedTotal <= 500) {
        if (parsedTotal > nextMainTotal) {
          nextMainTotal = parsedTotal;
        } else if (
          (overwrite || (unitChanged && !hasPopulatedExistingVols)) &&
          parsedTotal >= minShrinkMainTotal &&
          parsedTotal !== nextMainTotal
        ) {
          nextMainTotal = parsedTotal;
        }
      }
    }
    if (nextMainTotal !== currMainTotal) {
      basicFields.push(
        currMainTotal > 0
          ? {
              label: `总${unitLabel}数`,
              kind: 'replace',
              oldValue: `${currMainTotal} ${currUnitLabel}`,
              newValue: `${nextMainTotal} ${unitLabel}`,
            }
          : {
              label: `总${unitLabel}数`,
              kind: 'add',
              newValue: `${nextMainTotal} ${unitLabel}`,
            }
      );
    }

    const nextMergedTitle =
      cleanStr(rawPatch.title) && (!cleanStr(tpl.title) || overwrite)
        ? cleanStr(rawPatch.title)
        : cleanStr(tpl.title);
    const nextMergedSeries =
      cleanStr(rawPatch.seriesName) && (!cleanStr(tpl.seriesName) || overwrite)
        ? cleanStr(rawPatch.seriesName)
        : cleanStr(tpl.seriesName);
    const nextMergedType =
      incType && allowTypeUpdate ? incType : currType || '轻小说';
    const relatedSources: AiPatchRelatedSourceDiff[] = parseRelatedSourcesFromPatch(
      rawPatch,
      nextMergedSeries,
      { id: cleanStr(tpl.sourceId), title: nextMergedTitle, type: nextMergedType },
      options.existingSources || []
    ).map((c, index) => ({
      index,
      title: c.title,
      subSeries: c.subSeries,
      seriesName: c.seriesName,
      type: c.type,
      status: c.status,
      unit: c.unit,
      total: c.total,
      note: c.note,
      links: c.links,
      volumesCount: c.volumes.length,
      alreadyExists: c.alreadyExists,
      existingTitle: c.existingTitle,
      existingSubSeries: c.existingSubSeries,
    }));
    const newRelatedCount = relatedSources.filter((r) => !r.alreadyExists).length;

    return {
      block: 'series_source_patch',
      totalChanges: basicFields.length + volumes.length + newRelatedCount,
      basicFields,
      episodes: [],
      extras: [],
      extraDetailCount: 0,
      volumes,
      relatedSources,
      unit: unitLabel,
      skippedVolCount,
    };
  }

  // Anime patch preview
  if (patchBlock && patchBlock !== 'anime_patch') {
    return {
      block: 'unknown',
      totalChanges: 0,
      basicFields: [],
      episodes: [],
      extras: [],
      extraDetailCount: 0,
      volumes: [],
      error: '这不是「番剧编辑」的补全文件，请确认导入位置是否正确',
    };
  }

  const basicFields: AiPatchFieldDiff[] = [];
  const pushBasic = (d: AiPatchFieldDiff | null) => {
    if (d) basicFields.push(d);
  };
  pushBasic(diffStrField('作品标题', tpl.title as string, rawPatch.title, overwrite));
  pushBasic(diffStrField('所属系列', tpl.seriesName as string, rawPatch.seriesName, overwrite));
  const allowDefaultOverride =
    overwrite ||
    isBlankAnimePatchState({
      animeId: tpl.animeId as string,
      voiceActors: tpl.voiceActors as unknown[],
      episodes: tpl.episodes as Array<{ title?: string; intro?: string }>,
      extraEpisodes: tpl.extraEpisodes as unknown[],
    });

  const incKind = cleanStr(rawPatch.entryKind);
  const curKind = cleanStr(tpl.entryKind);
  if (
    VALID_ENTRY_KINDS.has(incKind) &&
    incKind !== curKind &&
    (allowDefaultOverride || (curKind === 'main' && incKind === 'movie'))
  ) {
    basicFields.push({
      label: '系列定位',
      kind: 'replace',
      oldValue: ENTRY_KIND_LABELS[curKind] || curKind,
      newValue: ENTRY_KIND_LABELS[incKind] || incKind,
    });
  }
  pushBasic(diffStrField('篇章副标题', tpl.seriesPartLabel as string, rawPatch.seriesPartLabel, overwrite));
  if (rawPatch.storyOrder !== undefined && rawPatch.storyOrder !== null && rawPatch.storyOrder !== '') {
    const num = Number(rawPatch.storyOrder);
    const curOrder = tpl.storyOrder === null || tpl.storyOrder === undefined ? '' : String(tpl.storyOrder);
    if (Number.isFinite(num)) {
      const nextStr = String(num);
      if (!curOrder) {
        basicFields.push({ label: '剧情顺序', kind: 'add', newValue: nextStr });
      } else if (overwrite && curOrder !== nextStr) {
        basicFields.push({ label: '剧情顺序', kind: 'replace', oldValue: curOrder, newValue: nextStr });
      }
    }
  }
  pushBasic(diffStrField('时间线/剧情简述', tpl.storyTimelineDesc as string, rawPatch.storyTimelineDesc, overwrite));
  pushBasic(diffStrField('衍生锚点说明', tpl.spinoffAnchorNote as string, rawPatch.spinoffAnchorNote, overwrite));
  if (
    typeof rawPatch.isCompleted === 'boolean' &&
    rawPatch.isCompleted !== Boolean(tpl.isCompleted) &&
    (allowDefaultOverride || (!tpl.isCompleted && rawPatch.isCompleted))
  ) {
    basicFields.push({
      label: '完结状态',
      kind: 'replace',
      oldValue: tpl.isCompleted ? '已完结' : '连载中',
      newValue: rawPatch.isCompleted ? '已完结' : '连载中',
    });
  }
  pushBasic(diffStrField('完结年份', tpl.completedYear as string, cleanScalarStr(rawPatch.completedYear), overwrite));
  pushBasic(diffStrField('完结月份', tpl.completedMonth as string, cleanScalarStr(rawPatch.completedMonth), overwrite));
  pushBasic(diffStrField('首播日期', tpl.startDate as string, rawPatch.startDate, overwrite, cleanFullDate));
  pushBasic(diffStrField('常规更新时刻', tpl.regularAirTime as string, rawPatch.regularAirTime, overwrite, cleanTimeStr));
  if (rawPatch.cycle !== undefined) {
    const num = Math.floor(Number(rawPatch.cycle));
    const curCycle = Math.max(1, Number(tpl.cycle) || 7);
    if (Number.isFinite(num) && num >= 1 && allowDefaultOverride && num !== curCycle) {
      basicFields.push({
        label: '更新周期',
        kind: 'replace',
        oldValue: `${curCycle} 天`,
        newValue: `${num} 天`,
      });
    }
  }
  if (rawPatch.totalEp !== undefined) {
    const num = Math.floor(Number(rawPatch.totalEp));
    const curTotal = Math.max(1, Number(tpl.totalEp) || 1);
    if (
      Number.isFinite(num) &&
      num >= 1 &&
      num <= 500 &&
      num !== curTotal &&
      (allowDefaultOverride ||
        ((incKind === 'movie' || (!incKind && curKind === 'movie')) && curTotal === 12))
    ) {
      basicFields.push({
        label: '正篇总集数',
        kind: 'replace',
        oldValue: `${curTotal} 集`,
        newValue: `${num} 集`,
      });
    }
  }

  const curStartEp = Math.max(1, Math.floor(Number(tpl.startEp) || 1));
  const { nextStartEp, startEpChanged, epShiftOffset } = resolveAnimeStartEpAndOffset(
    curStartEp,
    tpl.totalEp,
    rawPatch,
    allowDefaultOverride
  );
  if (startEpChanged) {
    basicFields.push({
      label: '起始集号',
      kind: 'replace',
      oldValue: `第 ${curStartEp} 集`,
      newValue: `第 ${nextStartEp} 集`,
    });
  }
  pushBasic(diffStringArrayField('声优列表', tpl.voiceActors as string[], rawPatch.voiceActors, overwrite));
  pushBasic(diffLinksField('相关链接', tpl.links as LinkItem[], rawPatch.links, overwrite));

  // Preview main adaptation range updates (auto-ticks matching local volumes on apply)
  if (Array.isArray(rawPatch.adaptations)) {
    const normTitleKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
    const normBaseTitleKey = (s: string) =>
      normTitleKey(
        s.replace(
          /\s*[（(][^）)]*(?:游戏|轻小说|小说|漫画|原作|视觉小说|galgame|gal|adv|pc|psp|ps\d|ns|switch|steam|动画|剧场版|漫画版|小说版|游戏版|web版|文库版)[^）)]*[）)]\s*$/gi,
          ''
        )
      );
    const tplAds = Array.isArray(tpl.adaptations) ? (tpl.adaptations as AnimeAiPatchAdaptation[]) : [];
    rawPatch.adaptations.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const incId = cleanStr(obj.sourceId);
      const incTitle = cleanStr(obj.sourceTitle);
      const incType = cleanStr(obj.sourceType);
      const incRange = cleanStr(obj.rangeText);
      const incBaseKey = incTitle ? normBaseTitleKey(incTitle) : '';
      const curAd =
        (incId ? tplAds.find((a) => a.sourceId === incId) : undefined) ||
        (incTitle ? tplAds.find((a) => normTitleKey(a.sourceTitle) === normTitleKey(incTitle)) : undefined) ||
        (incBaseKey
          ? (() => {
              const hits = tplAds.filter((a) => normBaseTitleKey(a.sourceTitle) === incBaseKey);
              if (incType) {
                const typed = hits.find((a) => a.sourceType === incType);
                if (typed) return typed;
              }
              return !incType && hits.length === 1 ? hits[0] : undefined;
            })()
          : undefined) ||
        (incType
          ? (() => {
              const matched = tplAds.filter((a) => a.sourceType === incType);
              return matched.length === 1 ? matched[0] : undefined;
            })()
          : undefined);
      const labelTitle = incTitle || curAd?.sourceTitle || '系列原作';
      const labelType = incType || curAd?.sourceType || '';
      if (!curAd) {
        if (!incRange) return;
        basicFields.push({
          label: `改编范围（${labelType ? `${labelType}·` : ''}${labelTitle} · 待匹配本地原作）`,
          kind: 'add',
          newValue: incRange,
        });
        return;
      }
      const diff = diffStrField(
        `改编范围（${labelType ? `${labelType}·` : ''}${labelTitle}）`,
        curAd.rangeText,
        obj.rangeText,
        overwrite
      );
      if (diff) basicFields.push(diff);
    });
  }

  // Main episodes
  const tplEps = Array.isArray(tpl.episodes) ? (tpl.episodes as AnimeAiPatchEpisode[]) : [];
  const epMap = new Map<number, AnimeAiPatchEpisode>();
  tplEps.forEach((ep) => {
    if (ep && typeof ep.epNo === 'number') epMap.set(ep.epNo, ep);
  });
  const episodes: AiPatchEpisodeDiff[] = [];
  let skippedEpCount = 0;
  if (Array.isArray(rawPatch.episodes)) {
    rawPatch.episodes.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const rawEpNo = Math.floor(Number(obj.epNo));
      if (!Number.isFinite(rawEpNo) || rawEpNo < 1) return;
      const epNo = rawEpNo + epShiftOffset;
      const cur = epMap.get(epNo);
      const fields: AiPatchFieldDiff[] = [];
      const push = (d: AiPatchFieldDiff | null) => {
        if (d) fields.push(d);
      };
      push(diffStrField('标题', cur?.title, obj.title, overwrite));
      push(diffStrField('简介', cur?.intro, obj.intro, overwrite));
      push(diffLinksField('链接', cur?.links, obj.links, overwrite));
      if (fields.length > 0) {
        episodes.push({ epNo, isNew: !cur, fields });
      } else if (!overwrite && cur) {
        const wouldReplace =
          Boolean(diffStrField('标题', cur.title, obj.title, true)) ||
          Boolean(diffStrField('简介', cur.intro, obj.intro, true)) ||
          Boolean(diffLinksField('链接', cur.links, obj.links, true));
        if (wouldReplace) skippedEpCount += 1;
      }
    });
    episodes.sort((a, b) => a.epNo - b.epNo);
  }

  // Extra tracks (OVA / OAD / SP / special)
  const tplExtras = Array.isArray(tpl.extraEpisodes) ? (tpl.extraEpisodes as AnimeAiPatchExtra[]) : [];
  const normKey = (s: string) => s.trim().toLowerCase();
  const normEpNoKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
  const matchedIndices = new Set<number>();
  const extras: AiPatchExtraDiff[] = [];
  let extraDetailCount = 0;

  if (Array.isArray(rawPatch.extraEpisodes)) {
    rawPatch.extraEpisodes.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const incType = cleanStr(obj.type) || 'OVA';
      const incEpNo = cleanStr(obj.epNo);
      const incCount = Math.max(1, Math.floor(Number(obj.count) || 1));

      let matchIdx = incEpNo
        ? tplExtras.findIndex(
            (ex, i) =>
              !matchedIndices.has(i) &&
              Boolean(ex.epNo?.trim()) &&
              normKey(ex.type) === normKey(incType) &&
              normEpNoKey(ex.epNo) === normEpNoKey(incEpNo)
          )
        : -1;
      if (matchIdx === -1 && idx < tplExtras.length && !matchedIndices.has(idx)) {
        const atPos = tplExtras[idx];
        if (!incEpNo || (!atPos.epNo?.trim() && normKey(atPos.type) === normKey(incType))) {
          matchIdx = idx;
        }
      }

      if (matchIdx !== -1) {
        matchedIndices.add(matchIdx);
        const cur = tplExtras[matchIdx];
        const fields: AiPatchFieldDiff[] = [];
        const push = (d: AiPatchFieldDiff | null) => {
          if (d) fields.push(d);
        };
        if (incEpNo && !cur.epNo?.trim()) {
          fields.push({ label: '编号', kind: 'add', newValue: incEpNo });
        }
        push(diffStrField('标题', cur.title, obj.title, overwrite));
        push(diffStrField('播出日', cur.airDate, obj.airDate, overwrite, cleanOptionalDate));
        push(diffStrField('改编范围', cur.adaptRange, obj.adaptRange, overwrite));
        push(diffLinksField('链接', cur.links, obj.links, overwrite));

        const curDetailMap = new Map<number, AnimeAiPatchExtraDetail>();
        (cur.episodeDetails || []).forEach((d) => curDetailMap.set(d.epNo, d));
        const details: AiPatchEpisodeDiff[] = [];
        let skippedDetailCount = 0;
        if (Array.isArray(obj.episodeDetails)) {
          obj.episodeDetails.forEach((dEntry) => {
            if (!dEntry || typeof dEntry !== 'object') return;
            const dObj = dEntry as Record<string, unknown>;
            const dNo = Math.floor(Number(dObj.epNo));
            if (!Number.isFinite(dNo) || dNo < 1 || dNo > 100) return;
            const curD = curDetailMap.get(dNo);
            const dFields: AiPatchFieldDiff[] = [];
            const dPush = (d: AiPatchFieldDiff | null) => {
              if (d) dFields.push(d);
            };
            dPush(diffStrField('标题', curD?.title, dObj.title, overwrite));
            dPush(diffStrField('简介', curD?.intro, dObj.intro, overwrite));
            dPush(diffLinksField('链接', curD?.links, dObj.links, overwrite));
            if (dFields.length > 0) {
              details.push({ epNo: dNo, fields: dFields });
            } else if (!overwrite && curD) {
              const wouldReplace =
                Boolean(diffStrField('标题', curD.title, dObj.title, true)) ||
                Boolean(diffStrField('简介', curD.intro, dObj.intro, true)) ||
                Boolean(diffLinksField('链接', curD.links, dObj.links, true));
              if (wouldReplace) skippedDetailCount += 1;
            }
          });
          details.sort((a, b) => a.epNo - b.epNo);
        }
        if (fields.length > 0 || details.length > 0 || skippedDetailCount > 0) {
          extraDetailCount += details.length;
          extras.push({
            type: cur.type || incType,
            epNo: cur.epNo || incEpNo || incType,
            label: cleanStr(obj.title) || cur.title || '',
            isNew: false,
            fields,
            details,
            skippedDetailCount,
          });
        }
      } else {
        const incTitle = cleanStr(obj.title);
        if (isMovieLikeNewExtra(incType, incEpNo, incTitle)) return;
        const fields: AiPatchFieldDiff[] = [];
        const push = (d: AiPatchFieldDiff | null) => {
          if (d) fields.push(d);
        };
        push(diffStrField('标题', '', obj.title, true));
        push(diffStrField('播出日', '', obj.airDate, true, cleanOptionalDate));
        push(diffStrField('改编范围', '', obj.adaptRange, true));
        push(diffLinksField('链接', [], obj.links, true));

        const details: AiPatchEpisodeDiff[] = [];
        let maxEpNo = 0;
        if (Array.isArray(obj.episodeDetails)) {
          obj.episodeDetails.forEach((dEntry) => {
            if (!dEntry || typeof dEntry !== 'object') return;
            const dObj = dEntry as Record<string, unknown>;
            const dNo = Math.floor(Number(dObj.epNo));
            if (!Number.isFinite(dNo) || dNo < 1 || dNo > 100) return;
            const dFields: AiPatchFieldDiff[] = [];
            const dPush = (d: AiPatchFieldDiff | null) => {
              if (d) dFields.push(d);
            };
            dPush(diffStrField('标题', '', dObj.title, true));
            dPush(diffStrField('简介', '', dObj.intro, true));
            dPush(diffLinksField('链接', [], dObj.links, true));
            if (dFields.length > 0) {
              details.push({ epNo: dNo, isNew: true, fields: dFields });
              if (dNo > maxEpNo) maxEpNo = dNo;
            }
          });
          details.sort((a, b) => a.epNo - b.epNo);
        }

        const hasAny =
          Boolean(incEpNo) ||
          fields.length > 0 ||
          details.length > 0;
        if (hasAny) {
          extraDetailCount += details.length;
          extras.push({
            type: incType,
            epNo: incEpNo || incType,
            label: cleanStr(obj.title),
            isNew: true,
            newCount: Math.max(incCount, Math.min(100, maxEpNo)),
            fields,
            details,
          });
        }
      }
    });
  }

  const skippedDetailCount = extras.reduce((acc, ex) => acc + (ex.skippedDetailCount || 0), 0);
  const changedExtrasCount = extras.filter(
    (ex) => ex.isNew || ex.fields.length > 0 || ex.details.length > 0
  ).length;
  return {
    block: 'anime_patch',
    totalChanges: basicFields.length + episodes.length + changedExtrasCount,
    basicFields,
    episodes,
    extras,
    extraDetailCount,
    volumes: [],
    skippedDetailCount,
    skippedEpCount,
  };
}

