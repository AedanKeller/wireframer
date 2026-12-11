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

function Txt({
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
function Wrapped({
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

function Caption({ el }: { el: WElement }) {
  if (!el.label || el.w < 40 || el.h < 18) return null;
  return (
    <Txt x={8} y={8} size={11} fill={C.textMuted} baseline="hanging">
      {el.label.length > 40 ? el.label.slice(0, 39) + '…' : el.label}
    </Txt>
  );
}

function Chevron({ x, y, dir, size = 6 }: { x: number; y: number; dir: 'down' | 'right' | 'left'; size?: number }) {
  const s = size;
  const d =
    dir === 'down'
      ? `M${x - s} ${y - s / 2} L${x} ${y + s / 2} L${x + s} ${y - s / 2}`
      : dir === 'right'
        ? `M${x - s / 2} ${y - s} L${x + s / 2} ${y} L${x - s / 2} ${y + s}`
        : `M${x + s / 2} ${y - s} L${x - s / 2} ${y} L${x + s / 2} ${y + s}`;
  return <path d={d} fill="none" stroke={C.stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Placeholder "image" cross used by carousels. */
function Cross({ w, h }: { w: number; h: number }) {
  return (
    <g stroke={C.strokeLight} strokeWidth={1}>
      <line x1={0} y1={0} x2={w} y2={h} />
      <line x1={w} y1={0} x2={0} y2={h} />
    </g>
  );
}

function linePts(el: WElement): [number, number, number, number] {
  const p = el.points ?? [0, 0, 1, 0];
  return [p[0] * el.w, p[1] * el.h, p[2] * el.w, p[3] * el.h];
}

/** Renders an element in its local coordinate space (0,0)-(w,h). */
export function ElementShape({ el, ctx }: { el: WElement; ctx: RenderCtx }) {
  const { w, h } = el;
  const hit = <rect x={0} y={0} width={Math.max(w, 1)} height={Math.max(h, 1)} fill="transparent" />;

  switch (el.type) {
    case 'rect':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          <Caption el={el} />
        </>
      );
    case 'ellipse':
      return (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          {el.label && (
            <Txt x={w / 2} y={h / 2} size={11} anchor="middle" fill={C.textMuted}>
              {el.label}
            </Txt>
          )}
        </>
      );
    case 'line':
    case 'arrow': {
      const [x1, y1, x2, y2] = linePts(el);
      const sw = el.strokeWidth ?? 2;
      let head: ReactNode = null;
      if (el.type === 'arrow') {
        const a = Math.atan2(y2 - y1, x2 - x1);
        const L = 12 + sw * 2;
        const s = 0.45;
        head = (
          <path
            d={`M${x2} ${y2} L${x2 - L * Math.cos(a - s)} ${y2 - L * Math.sin(a - s)} L${x2 - L * Math.cos(a + s)} ${y2 - L * Math.sin(a + s)} Z`}
            fill={C.stroke}
          />
        );
      }
      return (
        <>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.stroke} strokeWidth={sw} strokeLinecap="round" />
          {head}
        </>
      );
    }
    case 'freehand': {
      const p = el.points ?? [];
      let d = '';
      for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${(p[i] * w).toFixed(1)} ${(p[i + 1] * h).toFixed(1)} `;
      return (
        <>
          <path d={d} fill="none" stroke="transparent" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke={C.text} strokeWidth={el.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    }
    case 'text': {
      const size = el.fontSize ?? 16;
      return (
        <>
          {hit}
          <Wrapped text={el.text ?? ''} x={0} y={0} w={w} h={Math.max(h, size * 1.3)} size={size} />
        </>
      );
    }
    case 'heading': {
      const size = el.fontSize ?? 28;
      return (
        <>
          {hit}
          <Wrapped text={el.text ?? ''} x={0} y={0} w={w} h={Math.max(h, size * 1.3)} size={size} weight={700} lineHeight={1.2} />
        </>
      );
    }
    case 'paragraph': {
      const size = el.fontSize ?? 14;
      return (
        <>
          {hit}
          <Wrapped text={el.text ?? ''} x={0} y={0} w={w} h={Math.max(h, size * 1.4)} size={size} fill={C.textMuted} lineHeight={1.45} />
        </>
      );
    }
    case 'sticky-note':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.sticky} stroke={C.stickyStroke} strokeWidth={1} />
          <path d={`M${w - 18} ${h} L${w} ${h - 18} L${w} ${h} Z`} fill={C.stickyStroke} opacity={0.35} />
          <Wrapped text={el.text ?? ''} x={10} y={8} w={w - 20} h={h - 16} size={13} />
        </>
      );
    case 'image': {
      const url = el.assetId ? ctx.assetUrl(el.assetId) : undefined;
      const asset = ctx.assets.find((a) => a.id === el.assetId);
      const isRef = asset?.role === 'reference-only';
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fillDark} />
          {url ? (
            <image href={url} x={0} y={0} width={w} height={h} preserveAspectRatio="xMidYMid slice" />
          ) : (
            <>
              <Cross w={w} h={h} />
              <Txt x={w / 2} y={h / 2} anchor="middle" size={12} fill={C.textMuted}>
                image missing
              </Txt>
            </>
          )}
          {isRef && (
            <>
              <rect x={1} y={1} width={w - 2} height={h - 2} fill="none" stroke={C.ref} strokeWidth={2} strokeDasharray="8 5" />
              <rect x={6} y={6} width={92} height={20} rx={3} fill={C.ref} />
              <Txt x={52} y={16} anchor="middle" size={11} weight={700} fill="#fff">
                REFERENCE ONLY
              </Txt>
            </>
          )}
        </>
      );
    }
    case 'button':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={Math.min(10, h / 2)} fill={C.fillDark} stroke={C.stroke} strokeWidth={1.5} />
          <Txt x={w / 2} y={h / 2} anchor="middle" size={Math.min(16, Math.max(10, h * 0.34))} weight={600}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'input':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <Txt x={14} y={h / 2} size={Math.min(15, h * 0.34)} fill={C.textMuted}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'dropdown':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <Txt x={14} y={h / 2} size={Math.min(15, h * 0.34)}>
            {el.text ?? ''}
          </Txt>
          <Chevron x={w - 20} y={h / 2} dir="down" />
        </>
      );
    case 'icon': {
      const r = Math.min(w, h) / 2;
      const hint = (el.iconHint || el.label || '').trim();
      return (
        <>
          {hit}
          <circle cx={w / 2} cy={h / 2} r={r - 1} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          {hint ? (
            <Txt x={w / 2} y={h / 2} anchor="middle" size={Math.max(8, r * 0.6)} fill={C.text} weight={600}>
              {hint.slice(0, 2).toUpperCase()}
            </Txt>
          ) : (
            <g stroke={C.stroke} strokeWidth={1.25}>
              <line x1={w / 2 - r * 0.45} y1={h / 2 - r * 0.45} x2={w / 2 + r * 0.45} y2={h / 2 + r * 0.45} />
              <line x1={w / 2 + r * 0.45} y1={h / 2 - r * 0.45} x2={w / 2 - r * 0.45} y2={h / 2 + r * 0.45} />
            </g>
          )}
        </>
      );
    }
    case 'navbar':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fill} />
          <line x1={0} y1={h} x2={w} y2={h} stroke={C.stroke} strokeWidth={1.5} />
          <Txt x={16} y={h / 2} size={13} fill={C.textMuted} weight={600}>
            {el.label || 'Navbar'}
          </Txt>
        </>
      );
    case 'tabbar': {
      const n = Math.max(1, el.tabCount ?? 4);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fill} />
          <line x1={0} y1={0} x2={w} y2={0} stroke={C.stroke} strokeWidth={1.5} />
          {Array.from({ length: n }, (_, i) => {
            const cx = (w / n) * (i + 0.5);
            return (
              <g key={i}>
                <circle cx={cx} cy={h * 0.4} r={Math.min(10, h * 0.16)} fill="none" stroke={C.stroke} strokeWidth={1.5} />
                <rect x={cx - 14} y={h * 0.68} width={28} height={4} rx={2} fill={C.strokeLight} />
              </g>
            );
          })}
        </>
      );
    }
    case 'card':
      return (
        <>
          <rect x={2} y={3} width={w} height={h} rx={12} fill={C.fillDark} opacity={0.6} />
          <rect x={0} y={0} width={w} height={h} rx={12} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <Caption el={el} />
        </>
      );
    case 'list-item': {
      const avatar = Math.min(40, h - 16);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.paper} />
          <line x1={0} y1={h} x2={w} y2={h} stroke={C.strokeLight} strokeWidth={1} />
          <circle cx={16 + avatar / 2} cy={h / 2} r={avatar / 2} fill={C.fill} stroke={C.stroke} strokeWidth={1.25} />
          <Txt x={28 + avatar} y={h / 2 - 8} size={14} weight={600}>
            {el.text ?? ''}
          </Txt>
          <rect x={28 + avatar} y={h / 2 + 6} width={Math.max(0, Math.min(160, w - avatar - 80))} height={6} rx={3} fill={C.fillDark} />
          <Chevron x={w - 18} y={h / 2} dir="right" />
        </>
      );
    }
    case 'toggle': {
      const on = !!el.checked;
      const r = h / 2;
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={r} fill={on ? C.stroke : C.fillDark} stroke={C.stroke} strokeWidth={1.5} />
          <circle cx={on ? w - r : r} cy={r} r={r - 4} fill={C.paper} />
        </>
      );
    }
    case 'checkbox': {
      const s = Math.min(h, 24);
      return (
        <>
          {hit}
          <rect x={0} y={(h - s) / 2} width={s} height={s} rx={4} fill={el.checked ? C.stroke : C.paper} stroke={C.stroke} strokeWidth={1.5} />
          {el.checked && (
            <path
              d={`M${s * 0.25} ${h / 2} L${s * 0.43} ${h / 2 + s * 0.18} L${s * 0.77} ${h / 2 - s * 0.2}`}
              fill="none"
              stroke="#fff"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <Txt x={s + 10} y={h / 2} size={14}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    }
    case 'carousel': {
      const n = Math.max(1, el.slideCount ?? 3);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          <svg x={0} y={0} width={w} height={h}>
            <Cross w={w} h={h} />
          </svg>
          <circle cx={20} cy={h / 2} r={13} fill={C.paper} stroke={C.stroke} />
          <Chevron x={20} y={h / 2} dir="left" size={5} />
          <circle cx={w - 20} cy={h / 2} r={13} fill={C.paper} stroke={C.stroke} />
          <Chevron x={w - 20} y={h / 2} dir="right" size={5} />
          {Array.from({ length: n }, (_, i) => (
            <circle key={i} cx={w / 2 + (i - (n - 1) / 2) * 14} cy={h - 14} r={4} fill={i === 0 ? C.stroke : C.paper} stroke={C.stroke} />
          ))}
          <Caption el={el} />
        </>
      );
    }
    case 'modal':
      return (
        <>
          <rect x={3} y={5} width={w} height={h} rx={14} fill="#000" opacity={0.12} />
          <rect x={0} y={0} width={w} height={h} rx={14} fill={C.paper} stroke={C.text} strokeWidth={2} />
          <line x1={0} y1={48} x2={w} y2={48} stroke={C.strokeLight} />
          <Txt x={18} y={24} size={15} weight={700}>
            {el.label || 'Modal'}
          </Txt>
          <g stroke={C.stroke} strokeWidth={1.75} strokeLinecap="round">
            <line x1={w - 30} y1={18} x2={w - 18} y2={30} />
            <line x1={w - 18} y1={18} x2={w - 30} y2={30} />
          </g>
        </>
      );
  }
}

export function elementTransform(el: WElement) {
  const t = `translate(${el.x} ${el.y})`;
  return el.rotation ? `${t} rotate(${el.rotation} ${el.w / 2} ${el.h / 2})` : t;
}
