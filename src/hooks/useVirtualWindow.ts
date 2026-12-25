import { useCallback, useEffect, useRef, useState } from 'react';

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

export interface ElementMeasure {
  ref: (node: HTMLDivElement | null) => void;
  element: HTMLDivElement | null;
  width: number;
}

/**
 * Tracks a conditionally-mounted container element and its measured width.
 * Safe to use before calling useVirtualWindow so row packing / column counts
 * never lag a render behind.
 */
export function useContainerMeasure(fallbackWidth = 1024): ElementMeasure {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(fallbackWidth);

  const ref = useCallback((node: HTMLDivElement | null) => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (!element) return;
    const measure = () => {
      const w = Math.floor(element.getBoundingClientRect().width);
      if (w > 0) {
        setWidth((prev) => (prev !== w ? w : prev));
      }
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(element);
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [element]);

  return { ref, element, width };
}

export interface UseVirtualWindowOptions {
  containerEl: HTMLDivElement | null;
  rowCount: number;
  rowHeight: number;
  gap?: number;
  overscan?: number;
}

export interface VirtualWindowState {
  startRow: number;
  endRow: number; // inclusive
  topPadding: number;
  bottomPadding: number;
  totalHeight: number;
  scrollToRow: (rowIndex: number, align?: 'start' | 'center') => void;
}

export function useVirtualWindow({
  containerEl,
  rowCount,
  rowHeight,
  gap = 16,
  overscan = 2,
}: UseVirtualWindowOptions): VirtualWindowState {
  const scrollElRef = useRef<HTMLElement | null>(null);
  const [range, setRange] = useState<{ startRow: number; endRow: number }>(() => ({
    startRow: 0,
    endRow: Math.min(Math.max(0, rowCount - 1), 8),
  }));

  const rowStride = Math.max(1, rowHeight + gap);
  const totalHeight = rowCount > 0 ? rowCount * rowStride - gap : 0;

  useEffect(() => {
    if (!containerEl) {
      scrollElRef.current = null;
      return;
    }
    const scrollEl = findScrollParent(containerEl);
    scrollElRef.current = scrollEl;

    let rafId: number | null = null;

    const compute = () => {
      rafId = null;
      if (rowCount <= 0) {
        setRange((prev) => (prev.startRow === 0 && prev.endRow === 0 ? prev : { startRow: 0, endRow: 0 }));
        return;
      }

      const viewH = scrollEl ? scrollEl.clientHeight : window.innerHeight;
      const scrollTop = scrollEl ? scrollEl.scrollTop : window.scrollY;
      const containerTopRel = scrollEl
        ? containerEl.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollTop
        : containerEl.getBoundingClientRect().top + scrollTop;

      const relTop = Math.max(0, scrollTop - containerTopRel);
      const relBottom = Math.max(0, scrollTop + viewH - containerTopRel);

      const rawStart = Math.floor(relTop / rowStride);
      const rawEnd = Math.floor(relBottom / rowStride);

      const nextStart = Math.max(0, rawStart - overscan);
      const nextEnd = Math.min(rowCount - 1, Math.max(nextStart, rawEnd + overscan));

      setRange((prev) =>
        prev.startRow === nextStart && prev.endRow === nextEnd
          ? prev
          : { startRow: nextStart, endRow: nextEnd }
      );
    };

    const scheduleCompute = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(compute);
    };

    // Initial synchronous measurement so the first visible frame matches viewport
    compute();

    const scrollTarget: EventTarget = scrollEl ?? window;
    scrollTarget.addEventListener('scroll', scheduleCompute, { passive: true });
    window.addEventListener('resize', scheduleCompute, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleCompute);
      ro.observe(containerEl);
      if (scrollEl) ro.observe(scrollEl);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scrollTarget.removeEventListener('scroll', scheduleCompute);
      window.removeEventListener('resize', scheduleCompute);
      ro?.disconnect();
    };
  }, [containerEl, rowCount, rowStride, overscan]);

  const scrollToRow = useCallback(
    (rowIndex: number, align: 'start' | 'center' = 'center') => {
      if (!containerEl || rowCount <= 0) return;
      const clampedRow = Math.max(0, Math.min(rowCount - 1, rowIndex));
      const scrollEl = scrollElRef.current ?? findScrollParent(containerEl);
      const viewH = scrollEl ? scrollEl.clientHeight : window.innerHeight;
      const scrollTop = scrollEl ? scrollEl.scrollTop : window.scrollY;
      const containerTopRel = scrollEl
        ? containerEl.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollTop
        : containerEl.getBoundingClientRect().top + scrollTop;

      const rowTop = containerTopRel + clampedRow * rowStride;
      const targetTop =
        align === 'center' ? Math.max(0, rowTop - (viewH - rowHeight) / 2) : Math.max(0, rowTop);

      if (scrollEl) {
        scrollEl.scrollTo({ top: targetTop, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    },
    [containerEl, rowCount, rowStride, rowHeight]
  );

  const safeStart = Math.max(0, Math.min(range.startRow, Math.max(0, rowCount - 1)));
  const safeEnd = Math.max(safeStart, Math.min(range.endRow, Math.max(0, rowCount - 1)));

  const topPadding = rowCount > 0 ? safeStart * rowStride : 0;
  const renderedRowsBottom = rowCount > 0 ? (safeEnd + 1) * rowStride - gap : 0;
  const bottomPadding = rowCount > 0 ? Math.max(0, totalHeight - renderedRowsBottom) : 0;

  return {
    startRow: safeStart,
    endRow: safeEnd,
    topPadding,
    bottomPadding,
    totalHeight,
    scrollToRow,
  };
}

/**
 * Packs variable-width, uniform-height cards into horizontal rows so virtual scrolling
 * keeps exact row heights while preserving aspect-ratio-driven card widths.
 */
export function packRowsByWidth<T>(
  items: T[],
  containerWidth: number,
  gap: number,
  getItemWidth: (item: T) => number
): T[][] {
  if (items.length === 0) return [];
  const maxRowWidth = Math.max(160, containerWidth);
  const rows: T[][] = [];
  let curRow: T[] = [];
  let curWidth = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const w = Math.max(120, Math.min(maxRowWidth, Math.round(getItemWidth(item))));
    const needed = curRow.length === 0 ? w : curWidth + gap + w;
    if (curRow.length > 0 && needed > maxRowWidth) {
      rows.push(curRow);
      curRow = [item];
      curWidth = w;
    } else {
      curRow.push(item);
      curWidth = needed;
    }
  }
  if (curRow.length > 0) rows.push(curRow);
  return rows;
}
