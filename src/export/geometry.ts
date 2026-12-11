import type { WElement } from '../model/types';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Axis-aligned bounding box of an element after rotation. */
export function aabb(el: Pick<WElement, 'x' | 'y' | 'w' | 'h' | 'rotation'>): Box {
  const w = Math.abs(el.w);
  const h = Math.abs(el.h);
  if (!el.rotation || el.rotation % 360 === 0) return { x: el.x, y: el.y, w, h };
  const r = (el.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(r));
  const sin = Math.abs(Math.sin(r));
  const bw = w * cos + h * sin;
  const bh = w * sin + h * cos;
  const cx = el.x + w / 2;
  const cy = el.y + h / 2;
  return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
}

export function area(b: Box) {
  return b.w * b.h;
}

/** Does `outer` contain `inner`, allowing `tol` px of overhang on each side? */
export function contains(outer: Box, inner: Box, tol = 4) {
  return (
    inner.x >= outer.x - tol &&
    inner.y >= outer.y - tol &&
    inner.x + inner.w <= outer.x + outer.w + tol &&
    inner.y + inner.h <= outer.y + outer.h + tol
  );
}

export function intersects(a: Box, b: Box) {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

export function containsPoint(b: Box, px: number, py: number) {
  return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
}

/** Shortest distance between two boxes (0 if they overlap). */
export function boxDistance(a: Box, b: Box) {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
}

export function center(b: Box) {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function unionBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const b of boxes) {
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w);
    y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
