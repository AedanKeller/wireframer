import type { ReactNode } from 'react';
import type { WElement } from '../../model/types';
import { C, Caption, Chevron, Cross, FONT, Txt, Wrapped, type RenderCtx } from './primitives';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function Magnifier({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g stroke={C.stroke} strokeWidth={1.6} fill="none" strokeLinecap="round">
      <circle cx={x} cy={y} r={r} />
      <line x1={x + r * 0.7} y1={y + r * 0.7} x2={x + r * 1.6} y2={y + r * 1.6} />
    </g>
  );
}

function Star({ cx, cy, r, filled }: { cx: number; cy: number; r: number; filled: boolean }) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return <polygon points={pts.join(' ')} fill={filled ? C.stroke : C.paper} stroke={C.stroke} strokeWidth={1.2} strokeLinejoin="round" />;
}

/** Gray bar standing in for a line of text. */
function Bar({ x, y, w, h = 6 }: { x: number; y: number; w: number; h?: number }) {
  return <rect x={x} y={y} width={Math.max(0, w)} height={h} rx={h / 2} fill={C.fillDark} />;
}

function itemsOf(el: WElement, fallback: string[]): string[] {
  return el.items && el.items.length ? el.items : fallback;
}

function truncate(s: string, maxChars: number) {
  return s.length > maxChars ? s.slice(0, Math.max(1, maxChars - 1)) + '…' : s;
}

/** Renderers for the extended component set, in local coordinates (0,0)-(w,h). */
export function MoreShape({ el, ctx: _ctx }: { el: WElement; ctx: RenderCtx }): ReactNode {
  const { w, h } = el;
  const hit = <rect x={0} y={0} width={Math.max(w, 1)} height={Math.max(h, 1)} fill="transparent" />;
  const fs = (k: number, lo = 10, hi = 15) => clamp(h * k, lo, hi);

  switch (el.type) {
    // ---------------- inputs & controls ----------------
    case 'search': {
      const r = Math.min(7, h * 0.18);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={h / 2} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          <Magnifier x={h / 2} y={h / 2 - 1} r={r} />
          <Txt x={h / 2 + r * 2 + 6} y={h / 2} size={fs(0.34)} fill={C.textMuted}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    }
    case 'textarea':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <Wrapped text={el.text ?? ''} x={12} y={10} w={w - 24} h={h - 20} size={14} fill={C.textMuted} />
          <path d={`M${w - 12} ${h - 5} L${w - 5} ${h - 12} M${w - 8} ${h - 5} L${w - 5} ${h - 8}`} stroke={C.strokeLight} strokeWidth={1.2} />
        </>
      );
    case 'radio': {
      const s = Math.min(h, 24);
      return (
        <>
          {hit}
          <circle cx={s / 2} cy={h / 2} r={s / 2 - 1} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          {el.checked && <circle cx={s / 2} cy={h / 2} r={s / 4} fill={C.stroke} />}
          <Txt x={s + 10} y={h / 2} size={14}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    }
    case 'slider': {
      const v = clamp(el.value ?? 50, 0, 100) / 100;
      const r = Math.min(10, h / 2 - 1);
      const kx = r + (w - 2 * r) * v;
      return (
        <>
          {hit}
          <rect x={r} y={h / 2 - 2} width={w - 2 * r} height={4} rx={2} fill={C.fillDark} />
          <rect x={r} y={h / 2 - 2} width={kx - r} height={4} rx={2} fill={C.stroke} />
          <circle cx={kx} cy={h / 2} r={r} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
        </>
      );
    }
    case 'stepper': {
      const b = h;
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <line x1={b} y1={0} x2={b} y2={h} stroke={C.strokeLight} />
          <line x1={w - b} y1={0} x2={w - b} y2={h} stroke={C.strokeLight} />
          <Txt x={b / 2} y={h / 2} anchor="middle" size={18}>
            −
          </Txt>
          <Txt x={w - b / 2} y={h / 2} anchor="middle" size={18}>
            +
          </Txt>
          <Txt x={w / 2} y={h / 2} anchor="middle" size={fs(0.38)} weight={600}>
            {String(el.value ?? 1)}
          </Txt>
        </>
      );
    }
    case 'segmented': {
      const items = itemsOf(el, ['One', 'Two']);
      const n = items.length;
      const sw = w / n;
      const sel = clamp(el.selectedIndex ?? 0, 0, n - 1);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={h / 2} fill={C.fill} stroke={C.stroke} strokeWidth={1.25} />
          <rect x={sel * sw + 3} y={3} width={sw - 6} height={h - 6} rx={(h - 6) / 2} fill={C.paper} stroke={C.stroke} strokeWidth={1} />
          {items.map((it, i) => (
            <Txt key={i} x={sw * (i + 0.5)} y={h / 2} anchor="middle" size={fs(0.36, 10, 14)} weight={i === sel ? 600 : 400} fill={i === sel ? C.text : C.textMuted}>
              {truncate(it, Math.floor(sw / 7))}
            </Txt>
          ))}
        </>
      );
    }
    case 'date-picker':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <Txt x={14} y={h / 2} size={fs(0.32)} fill={C.textMuted}>
            {el.text ?? ''}
          </Txt>
          <g transform={`translate(${w - 34} ${h / 2 - 9})`} fill="none" stroke={C.stroke} strokeWidth={1.4}>
            <rect x={0} y={2} width={20} height={17} rx={2} />
            <line x1={0} y1={7} x2={20} y2={7} />
            <line x1={5} y1={0} x2={5} y2={4} />
            <line x1={15} y1={0} x2={15} y2={4} />
          </g>
        </>
      );
    case 'file-upload':
      return (
        <>
          <rect x={1} y={1} width={w - 2} height={h - 2} rx={10} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} strokeDasharray="7 5" />
          <g transform={`translate(${w / 2} ${h / 2 - 14})`} stroke={C.stroke} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <line x1={0} y1={-10} x2={0} y2={8} />
            <path d="M-7 -3 L0 -10 L7 -3" />
            <path d="M-14 6 V12 H14 V6" />
          </g>
          <Txt x={w / 2} y={h / 2 + 18} anchor="middle" size={13} fill={C.textMuted}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'fab': {
      const r = Math.min(w, h) / 2;
      return (
        <>
          <circle cx={w / 2 + 1} cy={h / 2 + 3} r={r} fill="#000" opacity={0.15} />
          <circle cx={w / 2} cy={h / 2} r={r - 1} fill={C.text} />
          <g stroke="#fff" strokeWidth={2.2} strokeLinecap="round">
            <line x1={w / 2 - r * 0.35} y1={h / 2} x2={w / 2 + r * 0.35} y2={h / 2} />
            <line x1={w / 2} y1={h / 2 - r * 0.35} x2={w / 2} y2={h / 2 + r * 0.35} />
          </g>
        </>
      );
    }
    case 'link':
      return (
        <>
          {hit}
          <Txt x={0} y={h / 2} size={fs(0.75, 11, 16)} fill={C.text} weight={600}>
            {el.text ?? ''}
          </Txt>
          <line x1={0} y1={h / 2 + fs(0.75, 11, 16) * 0.6} x2={Math.min(w, (el.text ?? '').length * fs(0.75, 11, 16) * 0.55)} y2={h / 2 + fs(0.75, 11, 16) * 0.6} stroke={C.text} strokeWidth={1.2} />
        </>
      );

    // ---------------- navigation ----------------
    case 'tabs': {
      const items = itemsOf(el, ['Tab']);
      const n = items.length;
      const tw = w / n;
      const sel = clamp(el.selectedIndex ?? 0, 0, n - 1);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.paper} />
          <line x1={0} y1={h} x2={w} y2={h} stroke={C.strokeLight} />
          {items.map((it, i) => (
            <Txt key={i} x={tw * (i + 0.5)} y={h / 2} anchor="middle" size={14} weight={i === sel ? 700 : 400} fill={i === sel ? C.text : C.textMuted}>
              {truncate(it, Math.floor(tw / 7.5))}
            </Txt>
          ))}
          <rect x={sel * tw + 12} y={h - 3} width={tw - 24} height={3} rx={1.5} fill={C.text} />
        </>
      );
    }
    case 'breadcrumb': {
      const items = itemsOf(el, ['Home']);
      let x = 0;
      const size = fs(0.65, 11, 14);
      const nodes: ReactNode[] = [];
      items.forEach((it, i) => {
        const last = i === items.length - 1;
        nodes.push(
          <Txt key={'t' + i} x={x} y={h / 2} size={size} fill={last ? C.text : C.textMuted} weight={last ? 600 : 400}>
            {it}
          </Txt>,
        );
        x += it.length * size * 0.55 + 6;
        if (!last) {
          nodes.push(<Chevron key={'c' + i} x={x + 2} y={h / 2} dir="right" size={3.5} />);
          x += 12;
        }
      });
      return (
        <>
          {hit}
          {nodes}
        </>
      );
    }
    case 'pagination': {
      const count = Math.max(1, el.count ?? 5);
      const cur = clamp(el.value ?? 1, 1, count);
      const shown = Math.min(count, Math.max(1, Math.floor((w - 2 * h) / (h + 4))));
      const s = h;
      return (
        <>
          {hit}
          <Chevron x={s / 2} y={h / 2} dir="left" size={5} />
          {Array.from({ length: shown }, (_, i) => {
            const n = i + 1;
            const x = s + 4 + i * (s + 4);
            return (
              <g key={i}>
                <rect x={x} y={0} width={s} height={s} rx={6} fill={n === cur ? C.text : C.paper} stroke={C.stroke} strokeWidth={1.2} />
                <Txt x={x + s / 2} y={h / 2} anchor="middle" size={13} fill={n === cur ? '#fff' : C.text}>
                  {shown < count && i === shown - 1 ? String(count) : String(n)}
                </Txt>
              </g>
            );
          })}
          <Chevron x={s + 4 + shown * (s + 4) + s / 2} y={h / 2} dir="right" size={5} />
        </>
      );
    }
    case 'menu': {
      const items = itemsOf(el, ['Item']);
      const rh = Math.min(40, (h - 8) / items.length);
      return (
        <>
          <rect x={2} y={4} width={w} height={h} rx={10} fill="#000" opacity={0.12} />
          <rect x={0} y={0} width={w} height={h} rx={10} fill={C.paper} stroke={C.stroke} strokeWidth={1.25} />
          {items.map((it, i) => (
            <Txt key={i} x={16} y={4 + rh * (i + 0.5)} size={14}>
              {truncate(it, Math.floor((w - 24) / 7.5))}
            </Txt>
          ))}
        </>
      );
    }
    case 'sidebar': {
      const items = itemsOf(el, ['Item']);
      const sel = clamp(el.selectedIndex ?? 0, 0, items.length - 1);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fill} />
          <line x1={w} y1={0} x2={w} y2={h} stroke={C.stroke} strokeWidth={1.5} />
          <Caption el={el} />
          {items.map((it, i) => {
            const y = 48 + i * 44;
            if (y + 36 > h) return null;
            return (
              <g key={i}>
                {i === sel && <rect x={8} y={y} width={w - 16} height={36} rx={8} fill={C.fillDark} />}
                <rect x={20} y={y + 11} width={14} height={14} rx={3} fill="none" stroke={C.stroke} strokeWidth={1.3} />
                <Txt x={44} y={y + 18} size={14} weight={i === sel ? 600 : 400}>
                  {truncate(it, Math.floor((w - 56) / 7.5))}
                </Txt>
              </g>
            );
          })}
        </>
      );
    }
    case 'footer': {
      const cols = Math.max(1, Math.min(4, Math.floor(w / 110)));
      const cw = (w - 32) / cols;
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fill} />
          <line x1={0} y1={0} x2={w} y2={0} stroke={C.stroke} strokeWidth={1.5} />
          {Array.from({ length: cols }, (_, c) => (
            <g key={c}>
              <Bar x={16 + c * cw} y={18} w={Math.min(70, cw - 16)} h={7} />
              {[0, 1, 2].map((r) => 36 + r * 16 < h - 28 && <Bar key={r} x={16 + c * cw} y={36 + r * 16} w={Math.min(54, cw - 24)} h={5} />)}
            </g>
          ))}
          {h > 60 && <Bar x={16} y={h - 18} w={Math.min(140, w - 32)} h={5} />}
          <Caption el={el} />
        </>
      );
    }
    case 'bottom-sheet':
      return (
        <>
          <rect x={0} y={-6} width={w} height={h + 6} rx={18} fill="#000" opacity={0.08} />
          <path d={`M0 18 Q0 0 18 0 H${w - 18} Q${w} 0 ${w} 18 V${h} H0 Z`} fill={C.paper} stroke={C.stroke} strokeWidth={1.5} />
          <rect x={w / 2 - 20} y={8} width={40} height={5} rx={2.5} fill={C.strokeLight} />
          <Caption el={{ ...el, label: el.label }} />
        </>
      );

    // ---------------- content & media ----------------
    case 'divider':
      return (
        <>
          {hit}
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={C.strokeLight} strokeWidth={1.5} />
        </>
      );
    case 'accordion': {
      const items = itemsOf(el, ['Section']);
      const open = el.selectedIndex ?? -1;
      const rowH = 48;
      const openH = Math.max(0, h - rowH * items.length);
      let y = 0;
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={C.paper} stroke={C.stroke} strokeWidth={1.25} />
          {items.map((it, i) => {
            const top = y;
            y += rowH + (i === open ? openH : 0);
            return (
              <g key={i}>
                {i > 0 && <line x1={0} y1={top} x2={w} y2={top} stroke={C.strokeLight} />}
                <Txt x={16} y={top + rowH / 2} size={14} weight={600}>
                  {truncate(it, Math.floor((w - 56) / 7.5))}
                </Txt>
                <Chevron x={w - 22} y={top + rowH / 2} dir={i === open ? 'up' : 'down'} size={5} />
                {i === open && openH > 20 && (
                  <>
                    <Bar x={16} y={top + rowH + 2} w={w - 60} />
                    {openH > 34 && <Bar x={16} y={top + rowH + 16} w={w - 110} />}
                  </>
                )}
              </g>
            );
          })}
        </>
      );
    }
    case 'avatar': {
      const r = Math.min(w, h) / 2;
      const cx = w / 2;
      const cy = h / 2;
      return (
        <>
          <circle cx={cx} cy={cy} r={r - 1} fill={C.fill} stroke={C.stroke} strokeWidth={1.5} />
          <svg x={0} y={0} width={w} height={h}>
            <circle cx={cx} cy={cy - r * 0.18} r={r * 0.3} fill={C.strokeLight} />
            <ellipse cx={cx} cy={cy + r * 0.7} rx={r * 0.58} ry={r * 0.42} fill={C.strokeLight} />
          </svg>
          <circle cx={cx} cy={cy} r={r - 1} fill="none" stroke={C.stroke} strokeWidth={1.5} />
        </>
      );
    }
    case 'badge':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={h / 2} fill={C.text} />
          <Txt x={w / 2} y={h / 2} anchor="middle" size={fs(0.55, 9, 13)} weight={700} fill="#fff">
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'chip':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={h / 2} fill={C.fill} stroke={C.stroke} strokeWidth={1.25} />
          <Txt x={w / 2} y={h / 2} anchor="middle" size={fs(0.42, 10, 14)}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'logo':
      return (
        <>
          {hit}
          <rect x={0} y={(h - Math.min(h, 28)) / 2} width={Math.min(h, 28)} height={Math.min(h, 28)} rx={7} fill={C.text} />
          <Txt x={Math.min(h, 28) + 8} y={h / 2} size={fs(0.5, 11, 18)} weight={800}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'image-placeholder':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.fillDark} />
          <svg x={0} y={0} width={w} height={h}>
            <Cross w={w} h={h} />
          </svg>
          <rect x={0} y={0} width={w} height={h} fill="none" stroke={C.stroke} strokeWidth={1.25} />
          {w > 60 && h > 30 && (
            <>
              <rect x={w / 2 - 34} y={h / 2 - 11} width={68} height={22} rx={4} fill={C.paper} />
              <Txt x={w / 2} y={h / 2} anchor="middle" size={12} fill={C.textMuted}>
                {el.label ? truncate(el.label, 10) : 'Image'}
              </Txt>
            </>
          )}
        </>
      );
    case 'video': {
      const r = Math.min(28, Math.min(w, h) / 4);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.text} />
          <circle cx={w / 2} cy={h / 2} r={r} fill="#fff" opacity={0.9} />
          <path d={`M${w / 2 - r * 0.3} ${h / 2 - r * 0.45} L${w / 2 + r * 0.5} ${h / 2} L${w / 2 - r * 0.3} ${h / 2 + r * 0.45} Z`} fill={C.text} />
          {h > 60 && (
            <>
              <rect x={12} y={h - 16} width={w - 24} height={3} rx={1.5} fill="#fff" opacity={0.4} />
              <rect x={12} y={h - 16} width={(w - 24) * 0.3} height={3} rx={1.5} fill="#fff" />
            </>
          )}
          <Caption el={el} />
        </>
      );
    }
    case 'map':
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill="#e8eae6" stroke={C.stroke} strokeWidth={1.25} />
          <svg x={0} y={0} width={w} height={h}>
            <g stroke="#fff" strokeWidth={6} fill="none">
              <path d={`M0 ${h * 0.35} Q${w * 0.4} ${h * 0.25} ${w} ${h * 0.55}`} />
              <path d={`M${w * 0.3} 0 L${w * 0.45} ${h}`} />
              <path d={`M${w * 0.7} 0 Q${w * 0.6} ${h * 0.5} ${w * 0.85} ${h}`} />
            </g>
          </svg>
          <g transform={`translate(${w / 2} ${h / 2})`}>
            <path d="M0 0 C-10 -14 -10 -26 0 -26 C10 -26 10 -14 0 0 Z" fill={C.text} />
            <circle cx={0} cy={-18} r={3.5} fill="#fff" />
          </g>
          <Caption el={el} />
        </>
      );
    case 'chart': {
      const v = el.variant ?? 'bar';
      const pad = 16;
      const iw = w - pad * 2;
      const ih = h - pad * 2;
      let body: ReactNode;
      if (v === 'pie') {
        const r = Math.min(iw, ih) / 2;
        const cx = w / 2;
        const cy = h / 2;
        body = (
          <>
            <circle cx={cx} cy={cy} r={r} fill={C.fillDark} stroke={C.stroke} strokeWidth={1.25} />
            <path d={`M${cx} ${cy} L${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r * 0.95} ${cy + r * 0.31} Z`} fill={C.stroke} />
            <path d={`M${cx} ${cy} L${cx + r * 0.95} ${cy + r * 0.31} A${r} ${r} 0 0 1 ${cx - r * 0.59} ${cy + r * 0.81} Z`} fill={C.strokeLight} />
          </>
        );
      } else if (v === 'line') {
        const ys = [0.7, 0.5, 0.6, 0.3, 0.4, 0.15];
        const d = ys.map((t, i) => `${i ? 'L' : 'M'}${pad + (iw * i) / (ys.length - 1)} ${pad + ih * t}`).join(' ');
        body = <path d={d} fill="none" stroke={C.text} strokeWidth={2} strokeLinejoin="round" />;
      } else {
        const hs = [0.5, 0.8, 0.35, 0.65, 0.9, 0.55];
        const bw = iw / hs.length;
        body = hs.map((t, i) => <rect key={i} x={pad + i * bw + bw * 0.18} y={pad + ih * (1 - t)} width={bw * 0.64} height={ih * t} fill={C.strokeLight} />);
      }
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.paper} stroke={C.stroke} strokeWidth={1.25} />
          {v !== 'pie' && (
            <g stroke={C.fillDark}>
              <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} />
              <line x1={pad} y1={pad} x2={pad} y2={h - pad} />
            </g>
          )}
          {body}
          <Caption el={el} />
        </>
      );
    }
    case 'table': {
      const cols = Math.max(1, el.cols ?? el.items?.length ?? 3);
      const rows = Math.max(1, el.rows ?? 4);
      const headers = itemsOf(el, []);
      const cw = w / cols;
      const rh = h / (rows + 1);
      return (
        <>
          <rect x={0} y={0} width={w} height={h} fill={C.paper} stroke={C.stroke} strokeWidth={1.25} />
          <rect x={0} y={0} width={w} height={rh} fill={C.fill} />
          {Array.from({ length: cols }, (_, c) => (
            <g key={c}>
              {c > 0 && <line x1={c * cw} y1={0} x2={c * cw} y2={h} stroke={C.fillDark} />}
              <Txt x={c * cw + 10} y={rh / 2} size={Math.min(13, rh * 0.45)} weight={700}>
                {truncate(headers[c] ?? `Column ${c + 1}`, Math.floor((cw - 16) / 7))}
              </Txt>
              {Array.from({ length: rows }, (_, r) => (
                <Bar key={r} x={c * cw + 10} y={rh * (r + 1.5) - 3} w={Math.min(cw - 24, 40 + ((r + c) % 3) * 14)} />
              ))}
            </g>
          ))}
          {Array.from({ length: rows }, (_, r) => (
            <line key={r} x1={0} y1={rh * (r + 1)} x2={w} y2={rh * (r + 1)} stroke={C.fillDark} />
          ))}
        </>
      );
    }

    // ---------------- feedback ----------------
    case 'progress': {
      const v = clamp(el.value ?? 60, 0, 100) / 100;
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={h / 2} fill={C.fillDark} />
          <rect x={0} y={0} width={w * v} height={h} rx={h / 2} fill={C.text} />
        </>
      );
    }
    case 'spinner': {
      const r = Math.min(w, h) / 2 - 3;
      return (
        <>
          {hit}
          <circle cx={w / 2} cy={h / 2} r={r} fill="none" stroke={C.fillDark} strokeWidth={3} />
          <path d={`M${w / 2} ${h / 2 - r} A${r} ${r} 0 0 1 ${w / 2 + r} ${h / 2}`} fill="none" stroke={C.text} strokeWidth={3} strokeLinecap="round" />
        </>
      );
    }
    case 'rating': {
      const count = Math.max(1, el.count ?? 5);
      const v = clamp(el.value ?? 0, 0, count);
      const r = Math.min(h / 2, w / count / 2) - 1;
      return (
        <>
          {hit}
          {Array.from({ length: count }, (_, i) => (
            <Star key={i} cx={(w / count) * (i + 0.5)} cy={h / 2} r={r} filled={i < Math.round(v)} />
          ))}
        </>
      );
    }
    case 'alert': {
      const v = el.variant ?? 'info';
      const glyph = v === 'success' ? '✓' : v === 'warning' ? '!' : v === 'error' ? '×' : 'i';
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={8} fill={C.fill} stroke={C.stroke} strokeWidth={1.25} />
          <rect x={0} y={0} width={5} height={h} rx={2} fill={C.text} />
          <circle cx={26} cy={Math.min(h / 2, 24)} r={10} fill={C.text} />
          <Txt x={26} y={Math.min(h / 2, 24)} anchor="middle" size={13} weight={700} fill="#fff">
            {glyph}
          </Txt>
          <Wrapped text={el.text ?? ''} x={46} y={Math.max(8, Math.min(h / 2, 24) - 9)} w={w - 58} h={h - 12} size={13} />
        </>
      );
    }
    case 'toast':
      return (
        <>
          <rect x={1} y={3} width={w} height={h} rx={h / 2} fill="#000" opacity={0.15} />
          <rect x={0} y={0} width={w} height={h} rx={Math.min(h / 2, 12)} fill={C.text} />
          <Txt x={18} y={h / 2} size={14} fill="#fff">
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'tooltip':
      return (
        <>
          <rect x={0} y={0} width={w} height={h - 8} rx={6} fill={C.text} />
          <path d={`M${w / 2 - 7} ${h - 8} L${w / 2} ${h} L${w / 2 + 7} ${h - 8} Z`} fill={C.text} />
          <Txt x={w / 2} y={(h - 8) / 2} anchor="middle" size={13} fill="#fff">
            {el.text ?? ''}
          </Txt>
        </>
      );
    case 'skeleton': {
      const av = Math.min(48, h - 16);
      return (
        <>
          {hit}
          <circle cx={av / 2 + 4} cy={h / 2} r={av / 2} fill={C.fill} />
          <rect x={av + 18} y={h / 2 - 16} width={Math.max(0, w * 0.5)} height={10} rx={5} fill={C.fill} />
          <rect x={av + 18} y={h / 2 + 4} width={Math.max(0, w * 0.35)} height={10} rx={5} fill={C.fill} />
        </>
      );
    }

    // ---------------- documents & slides ----------------
    case 'bullet-list':
    case 'numbered-list': {
      const items = itemsOf(el, ['Item']);
      const size = el.fontSize ?? 16;
      const step = size * 1.6;
      return (
        <>
          {hit}
          {items.map((it, i) => {
            const cy = size * 0.8 + i * step;
            if (cy + size / 2 > h + 2) return null;
            return (
              <g key={i}>
                {el.type === 'bullet-list' ? (
                  <circle cx={size * 0.35} cy={cy} r={Math.max(2, size * 0.17)} fill={C.text} />
                ) : (
                  <Txt x={0} y={cy} size={size} weight={600}>
                    {`${i + 1}.`}
                  </Txt>
                )}
                <Txt x={size * 1.4} y={cy} size={size}>
                  {truncate(it, Math.floor((w - size * 1.4) / (size * 0.52)))}
                </Txt>
              </g>
            );
          })}
        </>
      );
    }
    case 'quote': {
      const size = el.fontSize ?? 20;
      return (
        <>
          {hit}
          <rect x={0} y={0} width={4} height={h} rx={2} fill={C.text} />
          <Wrapped text={el.text ?? ''} x={18} y={2} w={w - 22} h={h - 4} size={size} fill={C.text} lineHeight={1.35} />
        </>
      );
    }
    case 'caption':
      return (
        <>
          {hit}
          <Wrapped text={el.text ?? ''} x={0} y={0} w={w} h={Math.max(h, (el.fontSize ?? 12) * 1.4)} size={el.fontSize ?? 12} fill={C.textMuted} />
        </>
      );
    case 'stat': {
      const [big = '', ...rest] = (el.text ?? '').split('\n');
      const size = Math.min(el.fontSize ?? 48, h * 0.62);
      return (
        <>
          {hit}
          <Txt x={0} y={size * 0.55} size={size} weight={800}>
            {big}
          </Txt>
          {rest.length > 0 && <Wrapped text={rest.join(' ')} x={0} y={size * 1.15} w={w} h={h - size * 1.15} size={Math.max(12, size * 0.3)} fill={C.textMuted} />}
        </>
      );
    }
    case 'code-block': {
      const lines = (el.text ?? '').split('\n');
      return (
        <>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={C.fill} stroke={C.fillDark} />
          <text fontSize={13} fontFamily="Menlo, Consolas, monospace" fill={C.text} style={{ userSelect: 'none' }}>
            {lines.map((l, i) =>
              14 + i * 18 + 6 > h ? null : (
                <tspan key={i} x={14} y={22 + i * 18} xmlSpace="preserve">
                  {truncate(l, Math.floor((w - 28) / 7.8)) || ' '}
                </tspan>
              ),
            )}
          </text>
        </>
      );
    }
    case 'toc': {
      const items = itemsOf(el, ['Section']);
      const step = Math.min(32, (h - 34) / items.length);
      return (
        <>
          {hit}
          <Txt x={0} y={10} size={15} weight={700}>
            Contents
          </Txt>
          {items.map((it, i) => {
            const y = 40 + i * step;
            const label = truncate(it, Math.floor((w - 70) / 7.5));
            return (
              <g key={i}>
                <Txt x={0} y={y} size={14}>
                  {`${i + 1}. ${label}`}
                </Txt>
                <line x1={Math.min(w - 36, (label.length + 4) * 7.3)} y1={y + 4} x2={w - 28} y2={y + 4} stroke={C.strokeLight} strokeDasharray="1 4" strokeLinecap="round" />
                <Txt x={w} y={y} size={14} anchor="end" fill={C.textMuted}>
                  {String(i * 2 + 2)}
                </Txt>
              </g>
            );
          })}
        </>
      );
    }
    case 'page-header':
    case 'page-footer': {
      const top = el.type === 'page-header';
      return (
        <>
          {hit}
          <line x1={0} y1={top ? h : 0} x2={w} y2={top ? h : 0} stroke={C.fillDark} />
          <Txt x={0} y={h / 2} size={12} fill={C.textMuted}>
            {el.text ?? ''}
          </Txt>
        </>
      );
    }
    case 'page-number':
      return (
        <>
          {hit}
          <text x={w} y={h / 2} fontSize={12} fontFamily={FONT} fill={C.textMuted} textAnchor="end" dominantBaseline="central">
            {el.text ?? ''}
          </text>
        </>
      );
    default:
      return hit;
  }
}
