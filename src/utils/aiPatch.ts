import type {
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
import { normalizeVolumes, readKindTotal, VOL_KINDS } from './series';

export interface SourceAiPatchVolume {
  kind: VolKind;
  volNo: number;
  name: string;
  date: string;
  intro: string;
  links: LinkItem[];
}

export interface SourceAiPatch {
  _block: 'series_source_patch';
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

export interface AnimeAiPatch {
  _block: 'anime_patch';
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
  episodes: AnimeAiPatchEpisode[];
  extraEpisodes: AnimeAiPatchExtra[];
}

const VALID_VOL_KINDS = new Set<string>(VOL_KINDS);
const VALID_ENTRY_KINDS = new Set<string>(['main', 'spinoff', 'sub_spinoff', 'movie']);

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

export function buildSourceAiPatch(src: SeriesSource): SourceAiPatch {
  const normalized = normalizeVolumes(src.volumes);
  const byKindCounter: Record<string, number> = {};
  const volumes: SourceAiPatchVolume[] = [];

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
  } else {
    const count = Math.max(1, Number(src.total) || 1);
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

  return {
    _block: 'series_source_patch',
    _guide:
      '请根据作品信息补全此 JSON 中的空缺字段，并【仅返回合法的 JSON】。规则：1) 不要修改 _block、sourceId、kind、volNo；2) note 填写作品简介/备注，startVol 为正卷起始卷号（默认1）；3) date 填写发售日期（支持 YYYY-MM-DD、YYYY-MM 或 YYYY）；4) intro 填写该卷简洁中文简介；5) links 为 [{"label":"名称","url":"网址"}]；6) 如不确定请留空字符串 ""，不要编造。',
    sourceId: src.id,
    seriesName: src.seriesName || '',
    title: src.title || '',
    type: src.type || '轻小说',
    status: src.status || '连载中',
    unit: src.unit || '卷',
    startVol: Math.max(1, Number(src.startVol) || 1),
    total: Math.max(Number(src.total) || 0, volumes.filter((v) => v.kind === '正卷').length),
    note: src.note || '',
    links: normalizeLinkList(src),
    volumes,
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
  const nextType = pickStr(src.type, rawPatch.type);
  const nextStatus = pickStr(src.status, rawPatch.status);
  const nextUnit = pickStr(src.unit, rawPatch.unit);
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

  // Index existing volumes by kind -> 1-based volNo position inside existingVols
  const kindMap = new Map<string, number[]>();
  existingVols.forEach((v, idx) => {
    const k = VALID_VOL_KINDS.has(v.kind) ? v.kind : '正卷';
    if (!kindMap.has(k)) kindMap.set(k, []);
    kindMap.get(k)!.push(idx);
  });

  let addedVols = 0;
  let updatedVols = 0;

  if (Array.isArray(rawPatch.volumes)) {
    rawPatch.volumes.forEach((entry, rowIdx) => {
      if (!entry || typeof entry !== 'object') return;
      const ev = entry as Record<string, unknown>;
      const kind: VolKind = VALID_VOL_KINDS.has(cleanStr(ev.kind))
        ? (cleanStr(ev.kind) as VolKind)
        : '正卷';
      const volNoRaw = Number(ev.volNo);
      const bucket = kindMap.get(kind) || [];
      const targetPos = Number.isFinite(volNoRaw) && volNoRaw >= 1 ? Math.floor(volNoRaw) - 1 : rowIdx;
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
        const newVol: VolumeItem = {
          id: `vol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind,
          name: incName,
          date: incDate,
          intro: incIntro,
          links: incLinks,
          read: false,
          notes: [],
        };
        const newIdx = existingVols.push(newVol) - 1;
        if (!kindMap.has(kind)) kindMap.set(kind, []);
        kindMap.get(kind)!.push(newIdx);
        addedVols += 1;
        changedCount += 1;
      }
    });
  }

  // Recompute totalByKind safely without decreasing existing user totals
  const nextTotalByKind: Record<string, number> = { ...(src.totalByKind || {}) };
  VOL_KINDS.forEach((k) => {
    const volCount = kindMap.get(k)?.length || 0;
    const prevCount = readKindTotal(src, k);
    if (volCount > 0 || prevCount > 0) {
      nextTotalByKind[k] = Math.max(prevCount, volCount);
    }
  });
  const mainCount = nextTotalByKind['正卷'] || 0;
  const nextTotal = Math.max(Number(src.total) || 0, mainCount);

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

  const parts: string[] = [];
  if (updatedVols > 0) parts.push(`补全 ${updatedVols} 卷`);
  if (addedVols > 0) parts.push(`新增 ${addedVols} 卷`);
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
      adaptRange: ex.adaptRange || '',
      links: normalizeLinkList(ex),
      episodeDetails,
    };
  });

  return {
    _block: 'anime_patch',
    _guide:
      '请根据番剧名称补全此 JSON 中的空缺字段，并【仅返回合法的 JSON】。规则：1) 不要修改 _block、animeId、epNo；2) startDate 填写 YYYY-MM-DD，regularAirTime 填写 HH:mm；3) entryKind 仅限 main/spinoff/sub_spinoff/movie；4) voiceActors 为中文声优名数组；5) episodes 填写正篇每集标题和简洁中文简介；6) extraEpisodes 为 OVA/OAD/SP/特别篇，请在 episodeDetails 中按 epNo(1~count) 填写每一集的真实 title 和简洁中文剧情 intro（若已知该作品还有未列出的 OVA/OAD/SP/特别篇也可补充）；7) 不确定或查不到的字段请留空 ""，不要编造，也不要填「OVA第2期第1话」这类无意义占位词。',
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
    episodes,
    extraEpisodes,
  };
}

export interface AnimePatchResult {
  patch: Partial<AnimeFormPatchState>;
  summary: string;
  changedCount: number;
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
  applyStr('completedYear', rawPatch.completedYear);
  applyStr('completedMonth', rawPatch.completedMonth);

  const incKind = cleanStr(rawPatch.entryKind);
  if (VALID_ENTRY_KINDS.has(incKind) && overwrite && incKind !== curr.entryKind) {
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

  if (typeof rawPatch.isCompleted === 'boolean' && overwrite && rawPatch.isCompleted !== curr.isCompleted) {
    out.isCompleted = rawPatch.isCompleted;
    changedCount += 1;
  }

  if (rawPatch.cycle !== undefined) {
    const num = Math.floor(Number(rawPatch.cycle));
    if (Number.isFinite(num) && num >= 1 && overwrite && num !== curr.cycle) {
      out.cycle = num;
      changedCount += 1;
    }
  }

  if (rawPatch.totalEp !== undefined) {
    const num = Math.floor(Number(rawPatch.totalEp));
    if (Number.isFinite(num) && num >= 1 && num <= 500 && overwrite && num !== curr.totalEp) {
      out.totalEp = num;
      changedCount += 1;
    }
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
    }));
    const epIndex = new Map<number, number>();
    nextEps.forEach((ep, i) => epIndex.set(ep.epNo, i));

    rawPatch.episodes.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const epNo = Math.floor(Number(obj.epNo));
      if (!Number.isFinite(epNo) || epNo < 1) return;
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
      nextEps.sort((a, b) => a.epNo - b.epNo);
      out.episodes = nextEps;
    }
  }

  // Merge extraEpisodes by matching (type + epNo) or position without touching watched/notes
  let extraUpdated = 0;
  let extraDetailUpdated = 0;
  if (Array.isArray(rawPatch.extraEpisodes)) {
    const nextExtras = (curr.extraEpisodes || []).map((ex) => {
      const clonedDetails: Record<number, { title: string; intro: string; links: LinkItem[]; notes: string[] }> = {};
      if (ex.episodeDetails && typeof ex.episodeDetails === 'object') {
        Object.entries(ex.episodeDetails).forEach(([k, v]) => {
          const num = Number(k);
          if (!Number.isFinite(num) || !v || typeof v !== 'object') return;
          clonedDetails[num] = {
            title: typeof v.title === 'string' ? v.title : '',
            intro: typeof v.intro === 'string' ? v.intro : '',
            links: normalizeLinkList(v),
            notes: Array.isArray(v.notes) ? [...v.notes] : [],
          };
        });
      }
      return {
        ...ex,
        links: normalizeLinkList(ex),
        notes: Array.isArray(ex.notes) ? [...ex.notes] : [],
        episodeDetails: clonedDetails,
      };
    });

    const mergeExtraDetailsInto = (
      detailsObj: Record<number, { title: string; intro: string; links: LinkItem[]; notes: string[] }>,
      rawDetails: unknown,
      isNewExtra: boolean
    ): boolean => {
      if (!Array.isArray(rawDetails)) return false;
      let anyChanged = false;
      rawDetails.forEach((dEntry) => {
        if (!dEntry || typeof dEntry !== 'object') return;
        const dObj = dEntry as Record<string, unknown>;
        const dNo = Math.floor(Number(dObj.epNo));
        if (!Number.isFinite(dNo) || dNo < 1) return;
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

      // Pass 1: exact match on (type + epNo)
      let matchIdx = incEpNo
        ? nextExtras.findIndex(
            (ex, i) =>
              !matchedIndices.has(i) &&
              Boolean(ex.epNo?.trim()) &&
              normKey(ex.type) === normKey(incType) &&
              ex.epNo.trim() === incEpNo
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
        if (incRange && (!target.adaptRange || (overwrite && target.adaptRange !== incRange))) {
          target.adaptRange = incRange;
          changed = true;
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
          changed = true;
        }
        if (changed) {
          extraUpdated += 1;
          changedCount += 1;
        }
      } else if (
        incEpNo ||
        incTitle ||
        incDate ||
        incLinks.length > 0 ||
        (Array.isArray(obj.episodeDetails) && obj.episodeDetails.length > 0)
      ) {
        const detailsObj: Record<number, { title: string; intro: string; links: LinkItem[]; notes: string[] }> = {};
        mergeExtraDetailsInto(detailsObj, obj.episodeDetails, true);
        const maxDetailIdx = Object.keys(detailsObj).reduce((mx, k) => Math.max(mx, Number(k) + 1), 0);
        const newCount = Math.max(incCount, Math.min(100, maxDetailIdx));
        const newIdx = nextExtras.push({
          type: incType,
          epNo: incEpNo || incType,
          title: incTitle,
          airDate: incDate,
          count: newCount,
          watched: 0,
          adaptRange: incRange,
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
  return {
    patch: out,
    summary:
      bits.length > 0
        ? `已补全 ${changedCount} 项（含 ${bits.join('、')}），请核对后点击底部保存`
        : `已补全 ${changedCount} 项基础信息，请核对后点击底部保存`,
    changedCount,
  };
}
