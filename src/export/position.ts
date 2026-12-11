import type { Frame } from '../model/types';
import type { Box } from './geometry';

/** Coarse position in words relative to the frame: "top, full width", "bottom-center", "middle-left". */
export function describePosition(b: Box, frame: Pick<Frame, 'width' | 'height'>): string {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const v = cy < frame.height / 3 ? 'top' : cy < (frame.height * 2) / 3 ? 'middle' : 'bottom';
  const h = cx < frame.width / 3 ? 'left' : cx < (frame.width * 2) / 3 ? 'center' : 'right';
  const fullW = b.w >= frame.width * 0.9;
  const fullH = b.h >= frame.height * 0.9;
  if (fullW && fullH) return 'fills frame';
  if (fullW) return `${v}, full width`;
  if (fullH) return `${h}, full height`;
  if (v === 'middle' && h === 'center') return 'center';
  return `${v}-${h}`;
}

export function fmtBox(b: Box): string {
  const r = Math.round;
  return `${r(b.w)}×${r(b.h)} @ ${r(b.x)},${r(b.y)}`;
}
