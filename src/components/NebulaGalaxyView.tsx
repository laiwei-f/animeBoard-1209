import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Tag,
  X,
} from 'lucide-react';
import type { EnrichedAnime } from '../types';

type ColorMode = 'status' | 'series' | 'year';
type LabelMode = 'auto' | 'all' | 'off';

interface NebulaGalaxyViewProps {
  open: boolean;
  items: EnrichedAnime[];
  initialSelectedId?: string;
  isAppFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  onSelectAnime: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onEdit: (item: EnrichedAnime) => void;
  onPlusMain: (id: string) => void;
  onPlusLit: (id: string, litKey: 'primary' | 'manga') => void;
  onLocateInBoard: (id: string) => void;
  suspendEscape?: boolean;
}

interface StarNode {
  id: string;
  item: EnrichedAnime;
  x: number;
  y: number;
  baseRadius: number;
  seriesKey: string;
  seriesLabel: string;
  isMultiSeries: boolean;
  isClusterCore: boolean;
  seriesColor: string;
  yearNum: number | null;
  phase: number;
  glowStrength: number;
}

interface StarEdge {
  fromId: string;
  toId: string;
  seriesKey: string;
  kind: 'lineage' | 'spine';
}

interface SeriesClusterMeta {
  key: string;
  label: string;
  cx: number;
  cy: number;
  radius: number;
  count: number;
  color: string;
  nodeIds: string[];
}

interface GalaxyLayout {
  nodes: StarNode[];
  nodeMap: Map<string, StarNode>;
  edges: StarEdge[];
  clusters: SeriesClusterMeta[];
  boundRadius: number;
  minYear: number;
  maxYear: number;
}

interface BgStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
  twinkle: boolean;
  phase: number;
}

const STATUS_META: Record<
  string,
  { color: string; glow: string; label: string; glyph: string }
> = {
  追更中: { color: '#fb7185', glow: 'rgba(251, 113, 133, 0.55)', label: '追更中', glyph: '●' },
  养肥中: { color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.5)', label: '养肥中', glyph: '◆' },
  可开宰: { color: '#34d399', glow: 'rgba(52, 211, 153, 0.58)', label: '可开宰', glyph: '▲' },
  已看完: { color: '#93c5fd', glow: 'rgba(147, 197, 253, 0.48)', label: '已看完', glyph: '✦' },
  搁置: { color: '#94a3b8', glow: 'rgba(148, 163, 184, 0.34)', label: '搁置', glyph: '○' },
};

const SERIES_PALETTE = [
  '#fde68a', // champagne gold
  '#7dd3fc', // starlight sky
  '#fca5a5', // pale rose
  '#a5f3fc', // ice cyan
  '#c4b5fd', // soft nebula violet
  '#6ee7b7', // mint phosphor
  '#fdba74', // warm apricot
  '#93c5fd', // cobalt star
  '#f9a8d4', // blush dust
  '#cbd5e1', // silver ivory
  '#fcd34d', // solar amber
  '#bae6fd', // glacial blue
];

const WORLD_CACHE_SIZE = 1600;
const WORLD_CACHE_RADIUS = 1350;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 6.2;

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getEffectiveStatus(item: EnrichedAnime): string {
  if (item.isReadyToBinge && item.status === '养肥中') return '可开宰';
  if (STATUS_META[item.status]) return item.status;
  return '搁置';
}

function parseYearNum(item: EnrichedAnime): number | null {
  const raw = item.groupYear || item.completedYear || item.litPublishYear || item.startDate || '';
  const m = String(raw).match(/(19|20)\d{2}/);
  if (!m) return null;
  return Number(m[0]);
}

function yearToSpectralColor(year: number | null, minY: number, maxY: number): string {
  if (!year) return '#94a3b8';
  const span = Math.max(1, maxY - minY);
  const t = Math.max(0, Math.min(1, (year - minY) / span));
  // Older = warm amber (#f59e0b), mid = ivory (#fef3c7), recent = crisp ice-blue (#38bdf8)
  if (t < 0.5) {
    const k = t * 2;
    const r = Math.round(245 + (254 - 245) * k);
    const g = Math.round(158 + (243 - 158) * k);
    const b = Math.round(52 + (205 - 52) * k);
    return `rgb(${r},${g},${b})`;
  }
  const k = (t - 0.5) * 2;
  const r = Math.round(254 + (96 - 254) * k);
  const g = Math.round(243 + (210 - 243) * k);
  const b = Math.round(205 + (255 - 205) * k);
  return `rgb(${r},${g},${b})`;
}

function entryKindLabel(kind: string): string {
  if (kind === 'main') return '正传';
  if (kind === 'spinoff') return '外传';
  if (kind === 'sub_spinoff') return '衍生外传';
  if (kind === 'movie') return '剧场版';
  return '作品';
}

function hexToRgba(color: string, alpha: number): string {
  if (color.startsWith('rgb(')) {
    return color.replace('rgb(', 'rgba(').replace(')', `,${alpha})`);
  }
  const clean = color.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgba(226,232,240,${alpha})`;
}

function buildGalaxyLayout(items: EnrichedAnime[]): GalaxyLayout {
  const bySeries = new Map<string, EnrichedAnime[]>();
  const years: number[] = [];

  for (const it of items) {
    const y = parseYearNum(it);
    if (y) years.push(y);
    const sName = (it.seriesName || '').trim();
    const key = sName ? `s:${sName}` : `solo:${it.id}`;
    const arr = bySeries.get(key) || [];
    arr.push(it);
    bySeries.set(key, arr);
  }

  const minYear = years.length ? Math.min(...years) : 2015;
  const maxYear = years.length ? Math.max(...years) : new Date().getFullYear();

  const multiGroups: Array<{ key: string; label: string; items: EnrichedAnime[] }> = [];
  const soloItems: EnrichedAnime[] = [];

  for (const [key, list] of bySeries.entries()) {
    if (list.length >= 2) {
      multiGroups.push({
        key,
        label: list[0].seriesName.trim(),
        items: list,
      });
    } else {
      soloItems.push(list[0]);
    }
  }

  // Deterministic ordering so galaxies stay stable across renders
  multiGroups.sort((a, b) => {
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return a.label.localeCompare(b.label, 'zh-CN');
  });

  soloItems.sort((a, b) => a.id.localeCompare(b.id));

  const nodes: StarNode[] = [];
  const nodeMap = new Map<string, StarNode>();
  const edges: StarEdge[] = [];
  const clusters: SeriesClusterMeta[] = [];

  const armCount = 4;
  const totalMulti = multiGroups.length;
  const baseSpread = Math.max(540, Math.min(1180, Math.sqrt(Math.max(12, items.length)) * 88));

  // Place multi-entry series clusters along logarithmic spiral arms
  const clusterCenters = multiGroups.map((g, idx) => {
    const frac = totalMulti <= 1 ? 0 : idx / Math.max(1, totalMulti - 1);
    const arm = idx % armCount;
    const seed = hashStr(g.key);
    const spiralRadius =
      totalMulti === 1 ? 0 : 165 + Math.pow(frac, 0.78) * (baseSpread * 0.76);
    const armBaseAngle = (arm / armCount) * Math.PI * 2;
    const twist = spiralRadius * 0.00295;
    const jitterAngle = (seed - 0.5) * 0.42;
    const angle = armBaseAngle + twist + jitterAngle;

    const clusterRadius = Math.max(38, 28 + Math.sqrt(g.items.length) * 26);
    return {
      group: g,
      cx: Math.cos(angle) * spiralRadius,
      cy: Math.sin(angle) * spiralRadius * 0.84, // slight elliptical galaxy tilt
      radius: clusterRadius,
      color: SERIES_PALETTE[Math.floor(hashStr(g.label) * SERIES_PALETTE.length)],
    };
  });

  // Gentle collision-relaxation pass between series galaxies so constellations breathe nicely
  for (let iter = 0; iter < 18; iter++) {
    for (let i = 0; i < clusterCenters.length; i++) {
      for (let j = i + 1; j < clusterCenters.length; j++) {
        const a = clusterCenters[i];
        const b = clusterCenters[j];
        let dx = b.cx - a.cx;
        let dy = b.cy - a.cy;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minDist = a.radius + b.radius + 54;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.5;
          dx /= dist;
          dy /= dist;
          a.cx -= dx * push;
          a.cy -= dy * push;
          b.cx += dx * push;
          b.cy += dy * push;
        }
      }
    }
  }

  // Place nodes inside each multi-entry series cluster
  for (const c of clusterCenters) {
    const list = [...c.group.items].sort((a, b) => {
      const ka = a.entryKind === 'main' ? 0 : a.entryKind === 'movie' ? 1 : a.entryKind === 'spinoff' ? 2 : 3;
      const kb = b.entryKind === 'main' ? 0 : b.entryKind === 'movie' ? 1 : b.entryKind === 'spinoff' ? 2 : 3;
      if (ka !== kb) return ka - kb;
      const oa = a.seriesOrder ?? a.storyOrder ?? 9999;
      const ob = b.seriesOrder ?? b.storyOrder ?? 9999;
      if (oa !== ob) return oa - ob;
      const ya = parseYearNum(a) ?? 9999;
      const yb = parseYearNum(b) ?? 9999;
      if (ya !== yb) return ya - yb;
      return a.title.localeCompare(b.title, 'zh-CN');
    });

    const idSet = new Set(list.map((x) => x.id));
    const coreItem = list[0];
    const seedAngle = hashStr(c.group.key + ':rot') * Math.PI * 2;
    const nodeIds: string[] = [];

    // Separate direct main spine vs parented descendants
    const mainChain = list.filter((it) => it.entryKind === 'main');
    const placedPos = new Map<string, { x: number; y: number }>();

    // Place core at cluster center
    placedPos.set(coreItem.id, { x: c.cx, y: c.cy });

    const remaining = list.slice(1);
    const orbitStep = 34;
    remaining.forEach((it, idx) => {
      const ring = Math.floor(idx / 6) + 1;
      const idxInRing = idx % 6;
      const ringTotal = Math.min(6, remaining.length - (ring - 1) * 6);
      const r = ring * orbitStep + (it.entryKind === 'sub_spinoff' ? 14 : 0);
      const theta = seedAngle + (idxInRing / Math.max(1, ringTotal)) * Math.PI * 2 + ring * 0.55;

      // If parent exists in this cluster, gently tether closer to parent
      const parentPos =
        it.parentAnimeId && it.parentAnimeId !== it.id && idSet.has(it.parentAnimeId)
          ? placedPos.get(it.parentAnimeId)
          : undefined;

      const ox = c.cx + Math.cos(theta) * r;
      const oy = c.cy + Math.sin(theta) * r;
      const px = parentPos ? parentPos.x * 0.25 + ox * 0.75 : ox;
      const py = parentPos ? parentPos.y * 0.25 + oy * 0.75 : oy;
      placedPos.set(it.id, { x: px, y: py });
    });

    let maxNodeDist = 24;
    for (const it of list) {
      const pos = placedPos.get(it.id) || { x: c.cx, y: c.cy };
      maxNodeDist = Math.max(maxNodeDist, Math.hypot(pos.x - c.cx, pos.y - c.cy) + 18);
      const isCore = it.id === coreItem.id;
      const epWeight = Math.min(2.6, Math.sqrt(Math.max(1, it.totalEp || 12)) * 0.35);
      const kindBonus =
        it.entryKind === 'main' ? 1.8 : it.entryKind === 'movie' ? 1.15 : it.entryKind === 'spinoff' ? 0.55 : 0;
      const baseRadius = (isCore ? 5.8 : 3.2) + kindBonus * 0.8 + epWeight * 0.45;
      const node: StarNode = {
        id: it.id,
        item: it,
        x: pos.x,
        y: pos.y,
        baseRadius,
        seriesKey: c.group.key,
        seriesLabel: c.group.label,
        isMultiSeries: true,
        isClusterCore: isCore,
        seriesColor: c.color,
        yearNum: parseYearNum(it),
        phase: hashStr(it.id) * Math.PI * 2,
        glowStrength: isCore ? 1.15 : it.entryKind === 'main' ? 0.85 : 0.6,
      };
      nodes.push(node);
      nodeMap.set(node.id, node);
      nodeIds.push(node.id);
    }

    // Build constellation edges: explicit parent links first, then main season spine
    const connectedPairs = new Set<string>();
    const addEdge = (aId: string, bId: string, kind: 'lineage' | 'spine') => {
      if (aId === bId) return;
      const pKey = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
      if (connectedPairs.has(pKey)) return;
      connectedPairs.add(pKey);
      edges.push({ fromId: aId, toId: bId, seriesKey: c.group.key, kind });
    };

    for (const it of list) {
      if (it.parentAnimeId && it.parentAnimeId !== it.id && idSet.has(it.parentAnimeId)) {
        addEdge(it.parentAnimeId, it.id, 'lineage');
      } else if (it.id !== coreItem.id && it.entryKind !== 'main') {
        addEdge(coreItem.id, it.id, 'lineage');
      }
    }

    for (let i = 1; i < mainChain.length; i++) {
      addEdge(mainChain[i - 1].id, mainChain[i].id, 'spine');
    }

    clusters.push({
      key: c.group.key,
      label: c.group.label,
      cx: c.cx,
      cy: c.cy,
      radius: maxNodeDist,
      count: list.length,
      color: c.color,
      nodeIds,
    });
  }

  // Place solo stars along the sweeping spiral arms & outer halo
  const maxClusterR = clusters.reduce((m, c) => Math.max(m, Math.hypot(c.cx, c.cy) + c.radius), 240);
  const soloOuter = Math.max(baseSpread * 0.92, maxClusterR + 90);

  soloItems.forEach((it, idx) => {
    const rand = mulberry32(Math.floor(hashStr(it.id) * 0xffffffff));
    const arm = idx % armCount;
    const u = Math.pow((idx + 0.5) / Math.max(1, soloItems.length), 0.72);
    const radius = 120 + u * (soloOuter - 120) + (rand() - 0.5) * 85;
    const armAngle = (arm / armCount) * Math.PI * 2;
    const twist = radius * 0.00295;
    const scatter = (rand() - 0.5) * (0.48 + u * 0.45);
    const angle = armAngle + twist + scatter;

    let x = Math.cos(angle) * radius;
    let y = Math.sin(angle) * radius * 0.84;

    // Soft nudge outside multi-series galaxy cores so solo stars don't bury them
    for (const c of clusters) {
      const dx = x - c.cx;
      const dy = y - c.cy;
      const dist = Math.hypot(dx, dy) || 0.001;
      const safe = c.radius + 26;
      if (dist < safe) {
        x = c.cx + (dx / dist) * safe;
        y = c.cy + (dy / dist) * safe;
      }
    }

    const epWeight = Math.min(2.0, Math.sqrt(Math.max(1, it.totalEp || 12)) * 0.3);
    const sLabel = (it.seriesName || '').trim() || it.title;
    const node: StarNode = {
      id: it.id,
      item: it,
      x,
      y,
      baseRadius: 3.1 + epWeight * 0.45 + (it.entryKind === 'movie' ? 0.8 : 0),
      seriesKey: `solo:${it.id}`,
      seriesLabel: sLabel,
      isMultiSeries: false,
      isClusterCore: false,
      seriesColor: SERIES_PALETTE[Math.floor(hashStr(sLabel) * SERIES_PALETTE.length)],
      yearNum: parseYearNum(it),
      phase: rand() * Math.PI * 2,
      glowStrength: 0.68,
    };
    nodes.push(node);
    nodeMap.set(node.id, node);
  });

  // Compute bounding radius for camera fit & minimap
  let maxExtent = 320;
  for (const n of nodes) {
    maxExtent = Math.max(maxExtent, Math.hypot(n.x, n.y) + 60);
  }

  return {
    nodes,
    nodeMap,
    edges,
    clusters,
    boundRadius: maxExtent,
    minYear,
    maxYear,
  };
}

function createNebulaBackdropCache(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_CACHE_SIZE;
  canvas.height = WORLD_CACHE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = WORLD_CACHE_SIZE / 2;
  const cy = WORLD_CACHE_SIZE / 2;
  const rand = mulberry32(42197);

  ctx.clearRect(0, 0, WORLD_CACHE_SIZE, WORLD_CACHE_SIZE);

  // Soft galactic ambient disc
  const discGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, WORLD_CACHE_SIZE * 0.48);
  discGrad.addColorStop(0, 'rgba(253, 230, 138, 0.14)');
  discGrad.addColorStop(0.14, 'rgba(251, 191, 36, 0.06)');
  discGrad.addColorStop(0.32, 'rgba(56, 189, 248, 0.055)');
  discGrad.addColorStop(0.58, 'rgba(99, 102, 241, 0.04)');
  discGrad.addColorStop(0.84, 'rgba(30, 41, 59, 0.02)');
  discGrad.addColorStop(1, 'rgba(4, 6, 13, 0)');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, WORLD_CACHE_SIZE * 0.48, WORLD_CACHE_SIZE * 0.41, 0, 0, Math.PI * 2);
  ctx.fill();

  // Four sweeping logarithmic spiral nebula arms using layered additive dust puffs
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const armColors = [
    [56, 189, 248], // ice cyan-blue
    [167, 139, 250], // muted nebula lavender
    [96, 165, 250], // steel starlight blue
    [251, 146, 120], // subtle warm rose-amber dust
  ];

  const arms = 4;
  for (let arm = 0; arm < arms; arm++) {
    const baseAngle = (arm / arms) * Math.PI * 2;
    const steps = 42;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const r = 45 + t * (WORLD_CACHE_SIZE * 0.41);
      const twist = (r / WORLD_CACHE_SIZE) * WORLD_CACHE_RADIUS * 2 * 0.00295;
      const angle = baseAngle + twist + (rand() - 0.5) * 0.16;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r * 0.84;

      const puffR = 46 + (1 - Math.abs(t - 0.35)) * 96 + rand() * 38;
      const rgb = armColors[(arm + (rand() > 0.72 ? 3 : 0)) % armColors.length];
      const alpha = (1 - t * 0.72) * (0.024 + rand() * 0.02);

      const g = ctx.createRadialGradient(px, py, 0, px, py, puffR);
      g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
      g.addColorStop(0.5, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha * 0.42})`);
      g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, puffR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Luminous warm galactic core
  const coreG = ctx.createRadialGradient(cx, cy, 0, cx, cy, 130);
  coreG.addColorStop(0, 'rgba(255, 251, 235, 0.36)');
  coreG.addColorStop(0.22, 'rgba(253, 230, 138, 0.14)');
  coreG.addColorStop(0.55, 'rgba(186, 230, 253, 0.05)');
  coreG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(cx, cy, 130, 0, Math.PI * 2);
  ctx.fill();

  // Faint cross diffraction flare at core
  const drawSpike = (ang: number, len: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, 'rgba(254, 243, 199, 0)');
    sg.addColorStop(0.5, `rgba(254, 243, 199, ${alpha})`);
    sg.addColorStop(1, 'rgba(254, 243, 199, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-len, -width / 2, len * 2, width);
    ctx.restore();
  };
  drawSpike(0, 110, 1.4, 0.25);
  drawSpike(Math.PI / 2, 110, 1.4, 0.25);
  ctx.restore();

  // Delicate observatory astrolabe rings
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  [210, 390, 570, 740].forEach((r) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.84, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Faint crosshair axes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.moveTo(cx - 750, cy);
  ctx.lineTo(cx + 750, cy);
  ctx.moveTo(cx, cy - 630);
  ctx.lineTo(cx, cy + 630);
  ctx.stroke();
  ctx.restore();

  return canvas;
}

function createBgStars(): BgStar[] {
  const rand = mulberry32(99123);
  const palette = ['#f8fafc', '#e0f2fe', '#fef3c7', '#e2e8f0', '#c7d2fe'];
  const stars: BgStar[] = [];
  for (let i = 0; i < 680; i++) {
    const isSpiral = rand() < 0.65;
    let x = 0;
    let y = 0;
    if (isSpiral) {
      const arm = Math.floor(rand() * 4);
      const u = Math.pow(rand(), 0.68);
      const r = 40 + u * 1450;
      const twist = r * 0.00295;
      const scatter = (rand() - 0.5) * (0.65 + u * 0.6);
      const ang = (arm / 4) * Math.PI * 2 + twist + scatter;
      x = Math.cos(ang) * r;
      y = Math.sin(ang) * r * 0.84;
    } else {
      x = (rand() - 0.5) * 3400;
      y = (rand() - 0.5) * 2800;
    }
    stars.push({
      x,
      y,
      r: rand() < 0.9 ? 0.6 + rand() * 0.9 : 1.5 + rand() * 1.1,
      alpha: 0.16 + rand() * 0.55,
      color: palette[Math.floor(rand() * palette.length)],
      twinkle: rand() < 0.22,
      phase: rand() * Math.PI * 2,
    });
  }
  return stars;
}

export const NebulaGalaxyView: React.FC<NebulaGalaxyViewProps> = ({
  open,
  items,
  initialSelectedId,
  isAppFullscreen,
  onToggleFullscreen,
  onClose,
  onSelectAnime,
  onOpenDetail,
  onEdit,
  onPlusMain,
  onPlusLit,
  onLocateInBoard,
  suspendEscape = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const nebulaCacheRef = useRef<HTMLCanvasElement | null>(null);
  const bgStarsRef = useRef<BgStar[] | null>(null);

  const [colorMode, setColorMode] = useState<ColorMode>('status');
  const [labelMode, setLabelMode] = useState<LabelMode>('auto');
  const [showEdges, setShowEdges] = useState(true);
  const [autoDrift, setAutoDrift] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(initialSelectedId || '');
  const [hoveredNodeId, setHoveredNodeId] = useState<string>('');
  const [zoomDisplay, setZoomDisplay] = useState(1);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [entered, setEntered] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Camera state stored in refs for silky 60fps animation without React re-renders
  const camRef = useRef({
    x: 0,
    y: 0,
    zoom: 0.55,
    tx: 0,
    ty: 0,
    tzoom: 1,
    driftAngle: 0,
  });

  const pulseRef = useRef<{ id: string; startMs: number } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    pinchDist?: number;
    pinchStartZoom?: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
  });
  const screenNodesRef = useRef<Array<{ id: string; sx: number; sy: number; r: number }>>([]);
  const hoveredRef = useRef<string>('');
  const selectedRef = useRef<string>('');
  const statusFilterRef = useRef<string>('all');
  const colorModeRef = useRef<ColorMode>('status');
  const labelModeRef = useRef<LabelMode>('auto');
  const showEdgesRef = useRef<boolean>(true);
  const autoDriftRef = useRef<boolean>(true);
  const reducedMotionRef = useRef<boolean>(false);
  const lastZoomUiRef = useRef<number>(1);
  const hoveredTooltipRef = useRef<HTMLDivElement | null>(null);

  hoveredRef.current = hoveredNodeId;
  selectedRef.current = selectedNodeId;
  statusFilterRef.current = statusFilter;
  colorModeRef.current = colorMode;
  labelModeRef.current = labelMode;
  showEdgesRef.current = showEdges;
  autoDriftRef.current = autoDrift;
  reducedMotionRef.current = prefersReducedMotion;

  // Build galaxy layout deterministically when items change
  const layout = useMemo(() => buildGalaxyLayout(items), [items]);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: items.length,
      追更中: 0,
      养肥中: 0,
      可开宰: 0,
      已看完: 0,
      搁置: 0,
    };
    for (const it of items) {
      const s = getEffectiveStatus(it);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [items]);

  const searchMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    const results: StarNode[] = [];
    for (const n of layout.nodes) {
      const hay = `${n.item.title} ${n.seriesLabel} ${n.item.groupYear || ''} ${(n.item.voiceActors || []).join(' ')}`.toLowerCase();
      if (hay.includes(q)) {
        results.push(n);
        if (results.length >= 8) break;
      }
    }
    return results;
  }, [layout.nodes, searchText]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? layout.nodeMap.get(selectedNodeId) || null : null),
    [layout.nodeMap, selectedNodeId]
  );

  const selectedSiblings = useMemo(() => {
    if (!selectedNode || !selectedNode.isMultiSeries) return [];
    return layout.nodes
      .filter((n) => n.seriesKey === selectedNode.seriesKey && n.id !== selectedNode.id)
      .sort((a, b) => {
        const oa = a.item.seriesOrder ?? a.item.storyOrder ?? 9999;
        const ob = b.item.seriesOrder ?? b.item.storyOrder ?? 9999;
        if (oa !== ob) return oa - ob;
        return a.item.title.localeCompare(b.item.title, 'zh-CN');
      });
  }, [layout.nodes, selectedNode]);

  const computeFitZoom = useCallback(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const minDim = Math.min(w * 0.92, h * 0.84);
    const fit = minDim / Math.max(460, layoutRef.current.boundRadius * 2.02);
    return Math.max(MIN_ZOOM, Math.min(1.6, fit));
  }, []);

  const resetCamera = useCallback(() => {
    const fit = computeFitZoom();
    camRef.current.tx = 0;
    camRef.current.ty = 0;
    camRef.current.tzoom = fit;
  }, [computeFitZoom]);

  const flyToNode = useCallback((node: StarNode, targetZoom?: number) => {
    const a = camRef.current.driftAngle;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    camRef.current.tx = node.x * cosA - node.y * sinA;
    camRef.current.ty = node.x * sinA + node.y * cosA;
    const fit = computeFitZoom();
    camRef.current.tzoom = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, targetZoom ?? Math.max(fit * 2.35, 1.55))
    );
    pulseRef.current = { id: node.id, startMs: performance.now() };
  }, [computeFitZoom]);

  const frameCluster = useCallback(
    (seriesKey: string) => {
      const cluster = layoutRef.current.clusters.find((c) => c.key === seriesKey);
      if (!cluster) return;
      const a = camRef.current.driftAngle;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      camRef.current.tx = cluster.cx * cosA - cluster.cy * sinA;
      camRef.current.ty = cluster.cx * sinA + cluster.cy * cosA;
      const minDim = Math.min(window.innerWidth * 0.72, window.innerHeight * 0.68);
      camRef.current.tzoom = Math.max(
        MIN_ZOOM,
        Math.min(3.4, minDim / Math.max(120, cluster.radius * 2.8))
      );
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setPrefersReducedMotion(mq.matches);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  // Initialize opening animation & cache on open
  useEffect(() => {
    if (!open) {
      setEntered(false);
      return;
    }
    if (!nebulaCacheRef.current) {
      nebulaCacheRef.current = createNebulaBackdropCache();
    }
    if (!bgStarsRef.current) {
      bgStarsRef.current = createBgStars();
    }
    const fit = computeFitZoom();
    if (reducedMotionRef.current) {
      camRef.current = { x: 0, y: 0, zoom: fit, tx: 0, ty: 0, tzoom: fit, driftAngle: 0 };
    } else {
      camRef.current = {
        x: 0,
        y: 0,
        zoom: Math.max(MIN_ZOOM, fit * 0.48),
        tx: 0,
        ty: 0,
        tzoom: fit,
        driftAngle: 0,
      };
    }
    setSelectedNodeId(initialSelectedId || '');
    setHoveredNodeId('');
    setSearchText('');
    setSearchFocused(false);
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, [open, initialSelectedId, computeFitZoom]);

  // Keyboard shortcuts strictly when Nebula is open
  useEffect(() => {
    if (!open || suspendEscape) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape') {
        e.stopPropagation();
        if (searchFocused) {
          setSearchFocused(false);
          (target as HTMLInputElement | null)?.blur?.();
        } else {
          onClose();
        }
        return;
      }

      if (inInput) return;

      if (e.key === 'r' || e.key === 'R' || e.key === '0') {
        e.preventDefault();
        resetCamera();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        camRef.current.tzoom = Math.min(MAX_ZOOM, camRef.current.tzoom * 1.28);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        camRef.current.tzoom = Math.max(MIN_ZOOM, camRef.current.tzoom / 1.28);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoDrift((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, suspendEscape, onClose, resetCamera, searchFocused]);

  // Main 2D Canvas render loop
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const drawNodeColor = (n: StarNode, mode: ColorMode, minY: number, maxY: number): string => {
      if (mode === 'series') return n.seriesColor;
      if (mode === 'year') return yearToSpectralColor(n.yearNum, minY, maxY);
      const st = getEffectiveStatus(n.item);
      return STATUS_META[st]?.color || '#94a3b8';
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;
      const cxScreen = vw / 2;
      const cyScreen = vh / 2;

      const cam = camRef.current;
      const damp = reducedMotionRef.current ? 1 : 1 - Math.exp(-dt * 8.5);
      cam.x += (cam.tx - cam.x) * damp;
      cam.y += (cam.ty - cam.y) * damp;
      cam.zoom += (cam.tzoom - cam.zoom) * damp;

      if (Math.abs(cam.zoom - lastZoomUiRef.current) > 0.02) {
        lastZoomUiRef.current = cam.zoom;
        setZoomDisplay(Number(cam.zoom.toFixed(2)));
      }

      if (
        autoDriftRef.current &&
        !reducedMotionRef.current &&
        !dragRef.current.active &&
        !hoveredRef.current &&
        !(selectedRef.current && cam.zoom > 1.5)
      ) {
        cam.driftAngle += dt * 0.008;
      }

      const cosD = Math.cos(cam.driftAngle);
      const sinD = Math.sin(cam.driftAngle);
      const tSec = now * 0.001;

      const worldToScreen = (wx: number, wy: number): [number, number] => {
        const rx = wx * cosD - wy * sinD;
        const ry = wx * sinD + wy * cosD;
        return [cxScreen + (rx - cam.x) * cam.zoom, cyScreen + (ry - cam.y) * cam.zoom];
      };

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Deep space obsidian base
      const bgGrad = ctx.createRadialGradient(cxScreen, cyScreen, 0, cxScreen, cyScreen, Math.max(vw, vh) * 0.72);
      bgGrad.addColorStop(0, '#091022');
      bgGrad.addColorStop(0.55, '#050812');
      bgGrad.addColorStop(1, '#02040a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, vw, vh);

      // 2. Cached nebula spiral disc (zero per-frame blur!)
      if (nebulaCacheRef.current) {
        ctx.save();
        ctx.translate(cxScreen - cam.x * cam.zoom, cyScreen - cam.y * cam.zoom);
        ctx.rotate(cam.driftAngle);
        const drawRadius = WORLD_CACHE_RADIUS * cam.zoom;
        ctx.drawImage(
          nebulaCacheRef.current,
          -drawRadius,
          -drawRadius,
          drawRadius * 2,
          drawRadius * 2
        );
        ctx.restore();
      }

      // 3. Background field stars (subtle parallax)
      const bgStars = bgStarsRef.current;
      if (bgStars) {
        const parallax = 0.25 + Math.min(0.45, cam.zoom * 0.14);
        const pCos = Math.cos(cam.driftAngle * 0.35);
        const pSin = Math.sin(cam.driftAngle * 0.35);
        for (let i = 0; i < bgStars.length; i++) {
          const s = bgStars[i];
          const rx = s.x * pCos - s.y * pSin;
          const ry = s.x * pSin + s.y * pCos;
          const sx = cxScreen + (rx - cam.x * parallax) * (0.45 + cam.zoom * 0.32);
          const sy = cyScreen + (ry - cam.y * parallax) * (0.45 + cam.zoom * 0.32);
          if (sx < -6 || sx > vw + 6 || sy < -6 || sy > vh + 6) continue;
          const twinkleFactor =
            s.twinkle && !reducedMotionRef.current && autoDriftRef.current
              ? 0.62 + 0.38 * Math.sin(tSec * 1.45 + s.phase)
              : 1;
          ctx.globalAlpha = s.alpha * twinkleFactor;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      const curLayout = layoutRef.current;
      const activeHover = hoveredRef.current;
      const activeSel = selectedRef.current;
      const focusNode = activeHover
        ? curLayout.nodeMap.get(activeHover)
        : activeSel
          ? curLayout.nodeMap.get(activeSel)
          : undefined;
      const focusSeriesKey = focusNode?.isMultiSeries ? focusNode.seriesKey : '';
      const activeFilter = statusFilterRef.current;
      const curColorMode = colorModeRef.current;
      const curLabelMode = labelModeRef.current;

      // 4. Series galaxy halos (delicate nebula pockets around multi-entry clusters)
      for (let i = 0; i < curLayout.clusters.length; i++) {
        const c = curLayout.clusters[i];
        const [sx, sy] = worldToScreen(c.cx, c.cy);
        const sr = c.radius * cam.zoom;
        if (sx + sr < -80 || sx - sr > vw + 80 || sy + sr < -80 || sy - sr > vh + 80) continue;

        const isFocused = focusSeriesKey === c.key;
        const dimFactor = focusSeriesKey && !isFocused ? 0.25 : 1;

        ctx.save();
        const haloR = Math.max(24, sr * 1.45);
        const hg = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
        hg.addColorStop(0, hexToRgba(c.color, (isFocused ? 0.16 : 0.065) * dimFactor));
        hg.addColorStop(0.55, hexToRgba(c.color, (isFocused ? 0.07 : 0.025) * dimFactor));
        hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fill();

        if (isFocused) {
          ctx.strokeStyle = hexToRgba(c.color, 0.36);
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(20, sr * 1.05), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // 5. Constellation edges
      if (showEdgesRef.current) {
        for (let i = 0; i < curLayout.edges.length; i++) {
          const e = curLayout.edges[i];
          const a = curLayout.nodeMap.get(e.fromId);
          const b = curLayout.nodeMap.get(e.toId);
          if (!a || !b) continue;
          const [ax, ay] = worldToScreen(a.x, a.y);
          const [bx, by] = worldToScreen(b.x, b.y);
          if (
            (ax < -60 && bx < -60) ||
            (ax > vw + 60 && bx > vw + 60) ||
            (ay < -60 && by < -60) ||
            (ay > vh + 60 && by > vh + 60)
          ) {
            continue;
          }
          const isFocused = focusSeriesKey === e.seriesKey;
          const matchesFilter =
            activeFilter === 'all' ||
            getEffectiveStatus(a.item) === activeFilter ||
            getEffectiveStatus(b.item) === activeFilter;

          let alpha = e.kind === 'spine' ? 0.34 : 0.2;
          if (focusSeriesKey) alpha = isFocused ? 0.85 : 0.05;
          else if (!matchesFilter) alpha *= 0.25;

          const edgeColor =
            curColorMode === 'status'
              ? isFocused
                ? '#e0f2fe'
                : 'rgba(186, 230, 253, 1)'
              : a.seriesColor;

          ctx.strokeStyle = hexToRgba(edgeColor, alpha);
          ctx.lineWidth = isFocused ? (e.kind === 'spine' ? 1.6 : 1.15) : e.kind === 'spine' ? 1.05 : 0.75;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }

      // 6. Stars & hit-test projection array
      const projected: Array<{ id: string; sx: number; sy: number; r: number }> = [];
      const labelsToDraw: Array<{
        text: string;
        sx: number;
        sy: number;
        r: number;
        color: string;
        priority: number;
        isSeriesTitle?: boolean;
      }> = [];

      for (let i = 0; i < curLayout.nodes.length; i++) {
        const n = curLayout.nodes[i];
        const [sx, sy] = worldToScreen(n.x, n.y);
        const scaledR = Math.max(2.1, Math.min(18, n.baseRadius * Math.pow(cam.zoom, 0.42)));

        if (sx < -40 || sx > vw + 40 || sy < -40 || sy > vh + 40) continue;
        projected.push({ id: n.id, sx, sy, r: Math.max(8, scaledR + 5) });

        const effStatus = getEffectiveStatus(n.item);
        const matchesFilter = activeFilter === 'all' || effStatus === activeFilter;
        const isHovered = activeHover === n.id;
        const isSelected = activeSel === n.id;
        const inFocusSeries = !focusSeriesKey || n.seriesKey === focusSeriesKey;

        let alpha = 1;
        if (!matchesFilter) alpha *= 0.16;
        if (focusSeriesKey && !inFocusSeries) alpha *= 0.24;
        if (isHovered || isSelected) alpha = 1;

        const baseColor = drawNodeColor(n, curColorMode, curLayout.minYear, curLayout.maxYear);
        const shimmer =
          !reducedMotionRef.current && autoDriftRef.current
            ? 0.92 + 0.08 * Math.sin(tSec * 2.1 + n.phase)
            : 1;

        // Soft star glow
        const glowR = scaledR * (isHovered || isSelected ? 4.4 : n.isClusterCore ? 3.5 : 2.9);
        const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
        sg.addColorStop(0, hexToRgba(baseColor, 0.62 * alpha * shimmer * n.glowStrength));
        sg.addColorStop(0.38, hexToRgba(baseColor, 0.2 * alpha * shimmer));
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Today updating breathing halo
        if (n.item.isUpdatingToday && alpha > 0.3) {
          const pulse = reducedMotionRef.current ? 0.5 : (tSec * 0.8 + n.phase) % 1;
          ctx.strokeStyle = hexToRgba('#fb7185', (1 - pulse) * 0.72 * alpha);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR + 2.5 + pulse * 10, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Core star body (diamond for movie, hollow ring for media-only, crisp circle for others)
        ctx.globalAlpha = alpha;
        if (n.item.isMediaOnly) {
          ctx.fillStyle = '#070c18';
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = baseColor;
          ctx.lineWidth = isHovered || isSelected ? 2 : 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR * 0.85, 0, Math.PI * 2);
          ctx.stroke();
        } else if (n.item.entryKind === 'movie') {
          ctx.fillStyle = baseColor;
          ctx.beginPath();
          ctx.moveTo(sx, sy - scaledR * 1.18);
          ctx.lineTo(sx + scaledR * 0.92, sy);
          ctx.lineTo(sx, sy + scaledR * 1.18);
          ctx.lineTo(sx - scaledR * 0.92, sy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = baseColor;
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR, 0, Math.PI * 2);
          ctx.fill();
          // Bright incandescent white core
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.92;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.0, scaledR * 0.44), 0, Math.PI * 2);
          ctx.fill();
        }

        // 4-point diffraction spikes on bright core/hovered/selected stars
        if (n.isClusterCore || isHovered || isSelected) {
          const spikeLen = scaledR * (isHovered || isSelected ? 3.2 : 2.35);
          ctx.strokeStyle = hexToRgba('#ffffff', (isHovered || isSelected ? 0.72 : 0.42) * alpha);
          ctx.lineWidth = isHovered || isSelected ? 1.1 : 0.8;
          ctx.beginPath();
          ctx.moveTo(sx - spikeLen, sy);
          ctx.lineTo(sx + spikeLen, sy);
          ctx.moveTo(sx, sy - spikeLen);
          ctx.lineTo(sx, sy + spikeLen);
          ctx.stroke();
        }

        // Watched progress arc when zoomed in or focused
        if ((isHovered || isSelected || (cam.zoom > 1.35 && n.item.entryKind === 'main')) && !n.item.isMediaOnly) {
          const total = Math.max(1, n.item.totalEp || 1);
          const ratio = Math.max(0, Math.min(1, (n.item.watchedEp || 0) / total));
          if (ratio > 0) {
            ctx.strokeStyle = hexToRgba('#ffffff', isHovered || isSelected ? 0.88 : 0.48);
            ctx.lineWidth = isHovered || isSelected ? 1.8 : 1.15;
            ctx.beginPath();
            ctx.arc(sx, sy, scaledR + 4.2, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
            ctx.stroke();
          }
        }

        // Selection ring
        if (isSelected) {
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, scaledR + 7.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.globalAlpha = 1;

        // Collect labels for crisp anti-clutter pass
        const shouldLabel =
          curLabelMode === 'all' ||
          isHovered ||
          isSelected ||
          (focusSeriesKey && n.seriesKey === focusSeriesKey && curLabelMode !== 'off') ||
          (curLabelMode === 'auto' &&
            ((n.isClusterCore && cam.zoom >= 0.62) ||
              (cam.zoom >= 1.55 && matchesFilter) ||
              (cam.zoom >= 2.2)));

        if (shouldLabel && matchesFilter) {
          const labelText =
            curLabelMode === 'auto' && n.isClusterCore && cam.zoom < 1.25 && !isHovered && !isSelected
              ? n.seriesLabel
              : n.item.title;
          labelsToDraw.push({
            text: labelText.length > 18 ? `${labelText.slice(0, 17)}…` : labelText,
            sx,
            sy,
            r: scaledR,
            color: isHovered || isSelected ? '#ffffff' : n.isClusterCore ? '#f1f5f9' : '#cbd5e1',
            priority: isSelected ? 4 : isHovered ? 3 : inFocusSeries && focusSeriesKey ? 2 : n.isClusterCore ? 1 : 0,
            isSeriesTitle: n.isClusterCore && cam.zoom < 1.25 && !isHovered && !isSelected,
          });
        }
      }

      screenNodesRef.current = projected;

      // 7. Target reticle ping when flying to a searched star
      if (pulseRef.current) {
        const elapsed = (now - pulseRef.current.startMs) / 1000;
        const targetNode = curLayout.nodeMap.get(pulseRef.current.id);
        if (elapsed < 1.9 && targetNode) {
          const [tx, ty] = worldToScreen(targetNode.x, targetNode.y);
          const p = (elapsed * 1.15) % 1;
          const fade = 1 - elapsed / 1.9;
          ctx.strokeStyle = `rgba(125, 211, 252, ${(1 - p) * fade * 0.9})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 12 + p * 44, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          pulseRef.current = null;
        }
      }

      // 8. Crisp collision-avoided star labels
      if (labelsToDraw.length > 0 && curLabelMode !== 'off') {
        labelsToDraw.sort((a, b) => b.priority - a.priority);
        const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        for (let i = 0; i < labelsToDraw.length; i++) {
          const l = labelsToDraw[i];
          const fontSize = l.priority >= 3 ? 12 : l.isSeriesTitle ? 12 : 10.5;
          ctx.font = `${l.priority >= 2 || l.isSeriesTitle ? 600 : 400} ${fontSize}px "DM Sans", "Noto Sans SC", "Microsoft YaHei", sans-serif`;
          const tw = ctx.measureText(l.text).width;
          const bx1 = l.sx - tw / 2 - 4;
          const bx2 = l.sx + tw / 2 + 4;
          const by1 = l.sy + l.r + 5;
          const by2 = by1 + fontSize + 5;

          if (l.priority < 3) {
            let overlaps = false;
            for (let j = 0; j < placedBoxes.length; j++) {
              const p = placedBoxes[j];
              if (bx1 < p.x2 && bx2 > p.x1 && by1 < p.y2 && by2 > p.y1) {
                overlaps = true;
                break;
              }
            }
            if (overlaps) continue;
          }
          placedBoxes.push({ x1: bx1, y1: by1, x2: bx2, y2: by2 });

          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(2, 4, 10, 0.85)';
          ctx.strokeText(l.text, l.sx, by1 + 1);
          ctx.fillStyle = l.color;
          ctx.fillText(l.text, l.sx, by1 + 1);
        }
      }

      // Position hover tooltip DOM smoothly without React re-render
      if (hoveredTooltipRef.current && activeHover) {
        const hn = curLayout.nodeMap.get(activeHover);
        if (hn) {
          const [hx, hy] = worldToScreen(hn.x, hn.y);
          const tipW = 228;
          const left = Math.min(vw - tipW - 18, Math.max(16, hx + 18));
          const top = Math.min(vh - 108, Math.max(66, hy - 28));
          hoveredTooltipRef.current.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        }
      }

      // 9. Observatory Minimap (bottom-right)
      const mm = minimapRef.current;
      if (mm) {
        const mctx = mm.getContext('2d');
        if (mctx) {
          const mw = mm.width;
          const mh = mm.height;
          mctx.clearRect(0, 0, mw, mh);
          mctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
          mctx.fillRect(0, 0, mw, mh);

          const scale = (Math.min(mw, mh) * 0.44) / Math.max(300, curLayout.boundRadius);
          const mcx = mw / 2;
          const mcy = mh / 2;

          for (let i = 0; i < curLayout.nodes.length; i++) {
            const n = curLayout.nodes[i];
            const rx = n.x * cosD - n.y * sinD;
            const ry = n.x * sinD + n.y * cosD;
            const mx = mcx + rx * scale;
            const my = mcy + ry * scale;
            const c = drawNodeColor(n, curColorMode, curLayout.minYear, curLayout.maxYear);
            mctx.fillStyle = activeFilter === 'all' || getEffectiveStatus(n.item) === activeFilter
              ? c
              : 'rgba(148, 163, 184, 0.25)';
            mctx.fillRect(mx - 1, my - 1, n.isClusterCore ? 2.4 : 1.7, n.isClusterCore ? 2.4 : 1.7);
          }

          // Current viewport frame
          const viewHalfW = (vw / 2 / cam.zoom) * scale;
          const viewHalfH = (vh / 2 / cam.zoom) * scale;
          const vx = mcx + cam.x * scale - viewHalfW;
          const vy = mcy + cam.y * scale - viewHalfH;
          mctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
          mctx.lineWidth = 1;
          mctx.strokeRect(vx, vy, viewHalfW * 2, viewHalfH * 2);
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  // Hit testing helper
  const pickNodeAt = useCallback((clientX: number, clientY: number): string => {
    const arr = screenNodesRef.current;
    let bestId = '';
    let bestDist = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const d = Math.hypot(clientX - p.sx, clientY - p.sy);
      if (d <= p.r + 3 && d < bestDist) {
        bestDist = d;
        bestId = p.id;
      }
    }
    return bestId;
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cam = camRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mx = e.clientX - vw / 2;
    const my = e.clientY - vh / 2;

    const factor = Math.exp(-e.deltaY * 0.00145);
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.tzoom * factor));
    const ratio = nextZoom / cam.tzoom;

    // Anchor zoom smoothly at cursor position
    cam.tx = cam.tx + mx / cam.tzoom - mx / nextZoom;
    cam.ty = cam.ty + my / cam.tzoom - my / nextZoom;
    cam.tzoom = nextZoom;
    if (!Number.isFinite(ratio)) cam.tzoom = 1;
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: camRef.current.tx,
      camStartY: camRef.current.ty,
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cam = camRef.current;
      const rx = cam.x + (e.clientX - vw / 2) / cam.zoom;
      const ry = cam.y + (e.clientY - vh / 2) / cam.zoom;
      const cosNeg = Math.cos(-cam.driftAngle);
      const sinNeg = Math.sin(-cam.driftAngle);
      setCursorCoords({
        x: Math.round(rx * cosNeg - ry * sinNeg),
        y: Math.round(rx * sinNeg + ry * cosNeg),
      });

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
        cam.tx = dragRef.current.camStartX - dx / cam.zoom;
        cam.ty = dragRef.current.camStartY - dy / cam.zoom;
        return;
      }

      const hit = pickNodeAt(e.clientX, e.clientY);
      if (hit !== hoveredRef.current) {
        setHoveredNodeId(hit);
      }
    },
    [pickNodeAt]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const wasDrag = dragRef.current.moved;
      dragRef.current.active = false;
      dragRef.current.moved = false;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release error in non-standard WebViews
      }
      if (wasDrag) return;

      const hit = pickNodeAt(e.clientX, e.clientY);
      if (hit) {
        setSelectedNodeId(hit);
        onSelectAnime(hit);
        const node = layoutRef.current.nodeMap.get(hit);
        if (node) {
          const a = camRef.current.driftAngle;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          camRef.current.tx = node.x * cosA - node.y * sinA;
          camRef.current.ty = node.x * sinA + node.y * cosA;
        }
      } else {
        setSelectedNodeId('');
      }
    },
    [pickNodeAt, onSelectAnime]
  );

  const handleMinimapPointer = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const mm = minimapRef.current;
    if (!mm) return;
    const rect = mm.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const scale = (Math.min(mm.width, mm.height) * 0.44) / Math.max(300, layoutRef.current.boundRadius);
    camRef.current.tx = (mx - mm.width / 2) / scale;
    camRef.current.ty = (my - mm.height / 2) / scale;
  }, []);

  if (!open) return null;

  const hoveredNode = hoveredNodeId ? layout.nodeMap.get(hoveredNodeId) || null : null;
  const selItem = selectedNode?.item || null;
  const selStatus = selItem ? getEffectiveStatus(selItem) : '搁置';
  const selStatusMeta = STATUS_META[selStatus] || STATUS_META['搁置'];
  const selTotal = selItem
    ? selItem.isMediaOnly
      ? Math.max(0, selItem.litTotal || 0)
      : Math.max(0, selItem.totalEp || 0)
    : 0;
  const selWatched = selItem
    ? selItem.isMediaOnly
      ? Math.max(0, selItem.litWatched || 0)
      : Math.max(0, selItem.watchedEp || 0)
    : 0;
  const selUnit = selItem ? (selItem.isMediaOnly ? selItem.litUnit || '卷' : '集') : '集';
  const selProgressPct = selTotal > 0 ? Math.min(100, Math.round((selWatched / selTotal) * 100)) : 0;

  return (
    <div
      className={`fixed inset-0 z-[45] bg-[#02040a] text-slate-100 select-none overflow-hidden transition-opacity duration-300 ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="番剧星云图"
    >
      {/* Interactive 2D Galaxy Canvas */}
      <canvas
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoveredNodeId('');
          setCursorCoords(null);
        }}
        className="w-full h-full block touch-none"
        style={{
          cursor: dragRef.current.active ? 'grabbing' : hoveredNodeId ? 'pointer' : 'crosshair',
        }}
      />

      {items.length === 0 && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center px-6">
          <div className="text-center">
            <p className="text-sm font-medium text-slate-200 tracking-wide">星云尚空旷</p>
            <p className="mt-1 text-xs text-slate-400">添加番剧或系列作品后，它们将按星系自动汇聚于此</p>
          </div>
        </div>
      )}

      {/* Top Observatory Ribbon */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-5 py-3.5 bg-gradient-to-b from-[#040711]/90 via-[#040711]/55 to-transparent">
        {/* Zone 1: Title + real counts */}
        <div className="pointer-events-auto flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900/80 border border-sky-400/25 flex items-center justify-center shrink-0">
            <Orbit className="w-4 h-4 text-sky-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-wide text-slate-50 whitespace-nowrap">
              番剧星云图
            </h2>
            <p className="text-[11px] text-slate-400 font-mono-num whitespace-nowrap">
              {items.length} 星 · {layout.clusters.length} 星系 · {layout.edges.length} 连线
            </p>
          </div>
        </div>

        {/* Zone 2: Star Search */}
        <div className="pointer-events-auto relative hidden sm:block w-full max-w-[300px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchMatches.length > 0) {
                const target = searchMatches[0];
                setSelectedNodeId(target.id);
                onSelectAnime(target.id);
                flyToNode(target);
                setSearchFocused(false);
                setSearchText('');
              }
            }}
            placeholder="搜星定位：番名 / 系列 / 声优 / 年份"
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-[#070d1c]/82 border border-white/12 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60 backdrop-blur-md"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              aria-label="清空搜索"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {searchFocused && searchText.trim() && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-lg bg-[#070d1c]/95 border border-white/14 backdrop-blur-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
              {searchMatches.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-400 text-center">未找到匹配的星点</p>
              ) : (
                searchMatches.map((n) => {
                  const st = getEffectiveStatus(n.item);
                  const meta = STATUS_META[st] || STATUS_META['搁置'];
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSelectedNodeId(n.id);
                        onSelectAnime(n.id);
                        flyToNode(n);
                        setSearchFocused(false);
                        setSearchText('');
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-sky-500/15 transition-colors flex items-center justify-between gap-2 border-b border-white/6 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-100 truncate">
                          {n.item.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {n.seriesLabel} · {n.item.groupYear || '未知年份'}
                        </div>
                      </div>
                      <span
                        className="text-[11px] shrink-0 whitespace-nowrap"
                        style={{ color: meta.color }}
                      >
                        {meta.glyph} {meta.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Zone 3: Fullscreen & Close */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 bg-[#070d1c]/78 border border-white/12 hover:border-sky-400/50 hover:text-white transition-colors backdrop-blur-md whitespace-nowrap"
            title="重置全景视角 (R)"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
            <span className="hidden md:inline">全景复位</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 bg-[#070d1c]/78 border border-white/12 hover:border-sky-400/50 hover:text-white transition-colors backdrop-blur-md whitespace-nowrap"
            title={isAppFullscreen ? '退出系统全屏 (F11)' : '开启系统全屏 (F11)'}
          >
            {isAppFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-sky-300" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-sky-300" />
            )}
            <span className="hidden md:inline">{isAppFullscreen ? '窗口' : '全屏'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-100 bg-white/10 border border-white/15 hover:bg-rose-500/25 hover:border-rose-400/45 transition-colors backdrop-blur-md whitespace-nowrap"
            title="退出星云图 (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            <span>退出星云</span>
          </button>
        </div>
      </header>

      {/* Left Bottom Compact Control Deck */}
      <div className="fixed bottom-4 left-4 z-20 flex flex-col gap-2 max-w-[calc(100vw-2rem)]">
        {/* Color mode + visual layer toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#070d1c]/82 border border-white/12 backdrop-blur-md">
            {(
              [
                { id: 'status', label: '状态' },
                { id: 'series', label: '星系' },
                { id: 'year', label: '年份' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setColorMode(m.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  colorMode === m.id
                    ? 'bg-sky-500/25 text-sky-100'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#070d1c]/82 border border-white/12 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setShowEdges((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                showEdges ? 'bg-white/12 text-slate-100' : 'text-slate-400 hover:text-slate-100'
              }`}
              title="切换系列星轨连线"
            >
              <GitBranch className="w-3 h-3" />
              <span>连线</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setLabelMode((m) => (m === 'auto' ? 'all' : m === 'all' ? 'off' : 'auto'))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
              title="切换星名标签显示密度"
            >
              {labelMode === 'off' ? <EyeOff className="w-3 h-3 text-slate-400" /> : <Eye className="w-3 h-3 text-sky-300" />}
              <span>{labelMode === 'auto' ? '智能标签' : labelMode === 'all' ? '全显标签' : '隐藏标签'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoDrift((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                autoDrift ? 'text-sky-200 hover:bg-white/10' : 'text-slate-400 hover:text-slate-100'
              }`}
              title="切换星系缓慢自转 (空格)"
            >
              {autoDrift ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoDrift ? '缓转中' : '已静止'}</span>
            </button>
          </div>
        </div>

        {/* Status filter / Legend bar (text-first, non-hue-only) */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#070d1c]/82 border border-white/12 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap font-mono-num ${
              statusFilter === 'all'
                ? 'bg-white/14 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            全部 {statusCounts.all}
          </button>
          {(['追更中', '养肥中', '可开宰', '已看完', '搁置'] as const).map((st) => {
            const meta = STATUS_META[st];
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter((prev) => (prev === st ? 'all' : st))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors whitespace-nowrap font-mono-num ${
                  active ? 'bg-white/14 text-white font-semibold' : 'text-slate-300/85 hover:bg-white/8'
                }`}
              >
                <span style={{ color: meta.color }}>{meta.glyph}</span>
                <span>{meta.label}</span>
                <span className="text-slate-500">{statusCounts[st] || 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Right Minimap & Coordinates */}
      <div className="hidden md:flex flex-col items-end gap-1.5 fixed bottom-4 right-4 z-20 pointer-events-auto">
        <div className="text-[11px] font-mono-num text-slate-400 flex items-center gap-2 px-1">
          {cursorCoords && (
            <span>
              坐标 {cursorCoords.x}, {cursorCoords.y}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>缩放 {zoomDisplay.toFixed(2)}×</span>
        </div>
        <div className="rounded-lg overflow-hidden border border-white/14 shadow-2xl">
          <canvas
            ref={minimapRef}
            width={156}
            height={110}
            onClick={handleMinimapPointer}
            className="block cursor-crosshair"
            title="点击星图雷达快速跳转视角"
          />
        </div>
      </div>

      {/* Hover Tooltip (positioned via transform ref for zero re-render lag) */}
      {hoveredNode && hoveredNode.id !== selectedNodeId && (
        <div
          ref={hoveredTooltipRef}
          className="pointer-events-none fixed top-0 left-0 z-30 w-[228px] px-3 py-2.5 rounded-lg bg-[#060b18]/92 border border-white/16 backdrop-blur-md shadow-2xl"
        >
          <div className="text-xs font-semibold text-slate-50 leading-snug line-clamp-2">
            {hoveredNode.item.title}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
            <span className="truncate">{hoveredNode.seriesLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num shrink-0">{hoveredNode.item.groupYear || '未知'}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num">
            <span style={{ color: (STATUS_META[getEffectiveStatus(hoveredNode.item)] || STATUS_META['搁置']).color }}>
              {(STATUS_META[getEffectiveStatus(hoveredNode.item)] || STATUS_META['搁置']).glyph}{' '}
              {getEffectiveStatus(hoveredNode.item)}
            </span>
            <span className="text-slate-300">
              {hoveredNode.item.isMediaOnly
                ? `${hoveredNode.item.litWatched || 0}/${hoveredNode.item.litTotal || '?'}${hoveredNode.item.litUnit || '卷'}`
                : `${hoveredNode.item.watchedEp || 0}/${hoveredNode.item.totalEp || '?'}集`}
            </span>
          </div>
        </div>
      )}

      {/* Selected Star Dossier Drawer */}
      {selItem && (
        <aside className="fixed top-16 right-4 z-30 w-[308px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-14.5rem)] flex flex-col rounded-xl bg-[#070d1c]/88 border border-white/14 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div className="px-4 pt-3.5 pb-3 border-b border-white/10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span style={{ color: selStatusMeta.color }}>
                  {selStatusMeta.glyph} {selStatusMeta.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{entryKindLabel(selItem.entryKind)}</span>
                {selItem.groupYear && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{selItem.groupYear}</span>
                  </>
                )}
              </div>
              <h3 className="mt-1 text-sm font-semibold text-white leading-snug">
                {selItem.title}
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                所属星系：{selectedNode?.seriesLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNodeId('')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              aria-label="关闭星点详情"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-3 space-y-3 overflow-y-auto text-xs">
            {/* Progress */}
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-slate-400">{selItem.isMediaOnly ? '阅读进度' : '观看进度'}</span>
                <span className="font-mono-num text-slate-200">
                  {selWatched} / {selTotal || '?'} {selUnit}
                  {selTotal > 0 ? ` · ${selProgressPct}%` : ''}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${selProgressPct}%`,
                    backgroundColor: selStatusMeta.color,
                  }}
                />
              </div>
              {selItem.isUpdatingToday && (
                <p className="mt-1.5 text-[11px] text-rose-300">
                  今日更新 {selItem.todayUpdateLabel} {selItem.todayUpdateTime}
                </p>
              )}
            </div>

            {/* Quick actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  selItem.isMediaOnly
                    ? onPlusLit(selItem.id, selItem.mediaFormat === 'manga_only' ? 'manga' : 'primary')
                    : onPlusMain(selItem.id)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/20 text-sky-100 border border-sky-400/30 hover:bg-sky-500/30 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>进度 +1</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onEdit(selItem);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 text-slate-100 border border-white/12 hover:bg-white/15 transition-colors whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>编辑作品</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDetail(selItem.id);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/6 text-slate-200 border border-white/10 hover:bg-white/12 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>详情面板</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLocateInBoard(selItem.id);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/6 text-slate-200 border border-white/10 hover:bg-white/12 transition-colors whitespace-nowrap"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>主看板定位</span>
              </button>
            </div>

            {/* Sibling constellation list */}
            {selectedSiblings.length > 0 && selectedNode && (
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-slate-400">
                    同星系关联 ({selectedSiblings.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => frameCluster(selectedNode.seriesKey)}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    <Compass className="w-3 h-3" />
                    <span>框选星系</span>
                  </button>
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                  {selectedSiblings.map((sn) => {
                    const sm = STATUS_META[getEffectiveStatus(sn.item)] || STATUS_META['搁置'];
                    return (
                      <button
                        key={sn.id}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(sn.id);
                          onSelectAnime(sn.id);
                          flyToNode(sn);
                        }}
                        className="w-full px-2 py-1.5 rounded-md bg-white/[0.04] hover:bg-sky-500/18 text-left flex items-center justify-between gap-2 transition-colors"
                      >
                        <span className="text-[11px] text-slate-200 truncate">{sn.item.title}</span>
                        <span className="text-[10px] shrink-0" style={{ color: sm.color }}>
                          {sm.glyph}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Voice actors */}
            {selItem.voiceActors && selItem.voiceActors.length > 0 && (
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                  <Tag className="w-3 h-3" />
                  <span>参演声优</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {selItem.voiceActors.slice(0, 10).join(' · ')}
                  {selItem.voiceActors.length > 10 ? ` · 等 ${selItem.voiceActors.length} 位` : ''}
                </p>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
