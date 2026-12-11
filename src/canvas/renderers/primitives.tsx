import type { ReactNode } from 'react';
import type { Asset, WElement } from '../../model/types';
import { wrapText } from '../../util/text';

// Grayscale wireframe palette. The theme never affects the canvas.
export const C = {
  stroke: '#5f6368',
  strokeLight: '#9aa0a6',
  fill: '#f1f3f4',
  fillDark: '#dadce0',
  paper: '#ffffff',
  text: '#3c4043',
  textMuted: '#80868b',
  sticky: '#fff4a8',
  stickyStroke: '#d6b800',
  ref: '#d93025',
};
export const FONT = 'Helvetica, Arial, sans-serif';

export interface RenderCtx {
  assetUrl: (assetId: string) => string | undefined;
  assets: Asset[];
}

export function Txt({
  x,
  y,
  children,
  size = 14,
  anchor = 'start',
  weight = 400,
  fill = C.text,
  baseline = 'central',
}: {
  x: number;
  y: number;
  children: ReactNode;
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  weight?: number;
  fill?: string;
  baseline?: 'central' | 'hanging' | 'auto';
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontFamily={FONT}
      fontWeight={weight}
      fill={fill}
      textAnchor={anchor}
      dominantBaseline={baseline}
      style={{ userSelect: 'none' }}
    >
      {children}
    </text>
  );
}

/** Multi-line wrapped text block starting at (x, y) top. */
export function Wrapped({
  text,
  x,
  y,
  w,
  h,
  size,
  weight = 400,
  fill = C.text,
  anchor = 'start',
  lineHeight = 1.3,
}: {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: number;
  weight?: number;
  fill?: string;
  anchor?: 'start' | 'middle';
  lineHeight?: number;
}) {
  const maxLines = Math.max(1, Math.floor(h / (size * lineHeight)));
  const lines = wrapText(text, w, size, maxLines);
  const tx = anchor === 'middle' ? x + w / 2 : x;
  return (
    <text fontSize={size} fontFamily={FONT} fontWeight={weight} fill={fill} textAnchor={anchor} style={{ userSelect: 'none' }}>
      {lines.map((l, i) => (
        <tspan key={i} x={tx} y={y + size * (0.95 + i * lineHeight)}>
          {l || ' '}
        </tspan>
      ))}
    </text>
  );
}

export function Caption({ el }: { el: WElement }) {
  if (!el.label || el.w < 40 || el.h < 18) return null;
  return (
    <Txt x={8} y={8} size={11} fill={C.textMuted} baseline="hanging">
      {el.label.length > 40 ? el.label.slice(0, 39) + '…' : el.label}
    </Txt>
  );
}

export function Chevron({ x, y, dir, size = 6 }: { x: number; y: number; dir: 'down' | 'right' | 'left' | 'up'; size?: number }) {
  const s = size;
  const d =
    dir === 'down'
      ? `M${x - s} ${y - s / 2} L${x} ${y + s / 2} L${x + s} ${y - s / 2}`
      : dir === 'up'
        ? `M${x - s} ${y + s / 2} L${x} ${y - s / 2} L${x + s} ${y + s / 2}`
      : dir === 'right'
        ? `M${x - s / 2} ${y - s} L${x + s / 2} ${y} L${x - s / 2} ${y + s}`
        : `M${x + s / 2} ${y - s} L${x - s / 2} ${y} L${x + s / 2} ${y + s}`;
  return <path d={d} fill="none" stroke={C.stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Placeholder "image" cross used by carousels. */
export function Cross({ w, h }: { w: number; h: number }) {
  return (
    <g stroke={C.strokeLight} strokeWidth={1}>
      <line x1={0} y1={0} x2={w} y2={h} />
      <line x1={w} y1={0} x2={0} y2={h} />
    </g>
  );
}

