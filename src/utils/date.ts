export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export function formatDate(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowFormatted(): string {
  const now = new Date();
  return `${formatDate(now)} ${WEEKDAYS[now.getDay()]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function isFullDateStr(str?: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || '').trim());
}

/**
 * 规范化不完整或不同分隔符的日期输入：
 * - "2024" / "2024年" -> "2024"
 * - "2024-5" / "2024/5" / "2024.5" / "2024年5月" -> "2024-05"
 * - "2024-5-3" / "2024/5/3" / "2024.5.3" / "2024年5月3日" -> "2024-05-03"
 * 其余文本原样 trim 返回，避免误删用户输入。
 */
export function normalizePartialDate(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  const p2 = (n: number) => String(n).padStart(2, '0');

  const fullMatch = s.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/);
  if (fullMatch) {
    const y = Number(fullMatch[1]);
    const m = Number(fullMatch[2]);
    const d = Number(fullMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${p2(m)}-${p2(d)}`;
    }
    return s;
  }

  const ymMatch = s.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*月?$/);
  if (ymMatch) {
    const y = Number(ymMatch[1]);
    const m = Number(ymMatch[2]);
    if (m >= 1 && m <= 12) {
      return `${y}-${p2(m)}`;
    }
    return s;
  }

  const yMatch = s.match(/^(\d{4})\s*年?$/);
  if (yMatch) {
    return yMatch[1];
  }

  return s;
}

export function parsePartialDateForCompare(raw?: string): Date | null {
  const norm = normalizePartialDate(raw);
  if (!norm) return null;

  const full = norm.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (full) {
    const dt = new Date(Number(full[1]), Number(full[2]) - 1, Number(full[3]), 0, 0, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const ym = norm.match(/^(\d{4})-(\d{2})$/);
  if (ym) {
    const dt = new Date(Number(ym[1]), Number(ym[2]) - 1, 1, 0, 0, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const y = norm.match(/^(\d{4})$/);
  if (y) {
    const dt = new Date(Number(y[1]), 0, 1, 0, 0, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  return null;
}

export function partialDateSortKey(raw?: string): string {
  return normalizePartialDate(raw);
}

export function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const norm = normalizePartialDate(dateStr) || formatDate(new Date());
  const [y, m, d] = norm.split('-').map(Number);
  const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
  if (!y || Number.isNaN(y)) return new Date(NaN);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function addDays(baseDate: Date, days: number): Date {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d;
}

export function applyTimeToDate(dateObj: Date, timeStr: string): Date {
  const d = new Date(dateObj);
  const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return d;
}

export function formatHM(dateObj: Date): string {
  return `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
}

export function formatEpRangeLabel(startEpNo: number, count: number): string {
  return count <= 1 ? `第${startEpNo}集` : `第${startEpNo}~${startEpNo + count - 1}集`;
}

export function weekdayOfDateStr(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return '';
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

export function icsEscape(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

export function toIcsDate(dateStr: string, timeStr: string, addMinutes = 0): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!timeStr) return `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh || 0, (mm || 0) + addMinutes);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${p2(dt.getMonth() + 1)}${p2(dt.getDate())}T${p2(dt.getHours())}${p2(dt.getMinutes())}00`;
}
