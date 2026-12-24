export interface AsmrPlaybackSnapshot {
  currentTime: number;
  duration: number;
  sleepRemainingSec: number | null;
}

const ASMR_QUICK_POS_KEY = 'anime_tracker_asmr_pos_v1';

let snapshot: AsmrPlaybackSnapshot = {
  currentTime: 0,
  duration: 0,
  sleepRemainingSec: null,
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

export function subscribeAsmrPlayback(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAsmrPlaybackSnapshot(): AsmrPlaybackSnapshot {
  return snapshot;
}

export function setAsmrPlaybackTime(sec: number): void {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  if (Math.abs(snapshot.currentTime - safe) < 0.05) return;
  snapshot = { ...snapshot, currentTime: safe };
  emit();
}

export function setAsmrPlaybackDuration(sec: number): void {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  if (snapshot.duration === safe) return;
  snapshot = { ...snapshot, duration: safe };
  emit();
}

export function setAsmrSleepRemaining(sec: number | null): void {
  if (snapshot.sleepRemainingSec === sec) return;
  snapshot = { ...snapshot, sleepRemainingSec: sec };
  emit();
}

export function resetAsmrPlaybackSnapshot(): void {
  if (snapshot.currentTime === 0 && snapshot.duration === 0 && snapshot.sleepRemainingSec === null) {
    return;
  }
  snapshot = { currentTime: 0, duration: 0, sleepRemainingSec: null };
  emit();
}

export interface AsmrQuickPositionRecord {
  workId: string;
  trackId: string;
  positionSec: number;
  savedAt: number;
}

export function saveAsmrQuickPosition(workId: string, trackId: string, positionSec: number): void {
  try {
    const safePos = Math.max(0, Number.isFinite(positionSec) ? Math.round(positionSec * 10) / 10 : 0);
    const rec: AsmrQuickPositionRecord = { workId, trackId, positionSec: safePos, savedAt: Date.now() };
    localStorage.setItem(ASMR_QUICK_POS_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
}

export function loadAsmrQuickPosition(): AsmrQuickPositionRecord | null {
  try {
    const raw = localStorage.getItem(ASMR_QUICK_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AsmrQuickPositionRecord>;
    if (
      parsed &&
      typeof parsed.workId === 'string' &&
      typeof parsed.trackId === 'string' &&
      typeof parsed.positionSec === 'number' &&
      Number.isFinite(parsed.positionSec)
    ) {
      return {
        workId: parsed.workId,
        trackId: parsed.trackId,
        positionSec: Math.max(0, parsed.positionSec),
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearAsmrQuickPosition(): void {
  try {
    localStorage.removeItem(ASMR_QUICK_POS_KEY);
  } catch {
    // ignore storage errors
  }
}
