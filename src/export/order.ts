import type { Box } from './geometry';

/**
 * Group items into visual rows, then order rows top→bottom and items left→right.
 *
 * An item joins the current row when its vertical span overlaps the row's band
 * by at least `ratio` × the smaller of (item height, band height). The band grows
 * as items join. Heights are treated as ≥1px so zero-height lines still group.
 */
export function groupRows<T>(items: T[], boxOf: (t: T) => Box, ratio = 0.5): T[][] {
  const sorted = [...items].sort((a, b) => {
    const A = boxOf(a);
    const B = boxOf(b);
    return A.y - B.y || A.x - B.x;
  });
  const rows: { items: T[]; top: number; bottom: number }[] = [];
  for (const it of sorted) {
    const b = boxOf(it);
    const top = b.y;
    const bottom = b.y + Math.max(b.h, 1);
    const row = rows[rows.length - 1];
    if (row) {
      const overlap = Math.min(bottom, row.bottom) - Math.max(top, row.top);
      const smaller = Math.min(bottom - top, row.bottom - row.top);
      if (overlap >= ratio * smaller) {
        row.items.push(it);
        row.top = Math.min(row.top, top);
        row.bottom = Math.max(row.bottom, bottom);
        continue;
      }
    }
    rows.push({ items: [it], top, bottom });
  }
  return rows.map((r) => r.items.sort((a, b) => boxOf(a).x - boxOf(b).x || boxOf(a).y - boxOf(b).y));
}

export function readingOrder<T>(items: T[], boxOf: (t: T) => Box, ratio = 0.5): T[] {
  return groupRows(items, boxOf, ratio).flat();
}
